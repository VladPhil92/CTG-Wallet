import fs from 'node:fs'

function fail(message) {
  console.error(`runtime-screen-recovery gate failed: ${message}`)
  process.exit(1)
}

const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const boundary = fs.readFileSync(new URL('../src/components/ErrorBoundary.tsx', import.meta.url), 'utf8')
const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

const rewrites = Array.isArray(vercel.rewrites) ? vercel.rewrites : []
if (rewrites.some(rule => rule?.source === '/(.*)')) {
  fail('catch-all SPA rewrite must not turn missing immutable chunks into index.html')
}

const requiredRoutes = [
  '/portfolio', '/swap', '/withdraw', '/profile', '/send', '/receive',
  '/notifications', '/history', '/ecosystem', '/buy', '/security',
  '/price-alerts', '/bank-accounts', '/offramp', '/alerts', '/fiataccounts',
]
for (const route of requiredRoutes) {
  if (!rewrites.some(rule => rule?.source === route && rule?.destination === '/index.html')) {
    fail(`semantic deep link ${route} is not explicitly rewritten to index.html`)
  }
}

const boundaryRequirements = [
  'isChunkLoadError',
  'failed to fetch dynamically imported module',
  'mime type of text/html',
  'ctg.wallet.chunk-recovery.v1',
  'window.location.reload()',
  'Sentry.captureException',
  'componentDidUpdate',
  'resetKey',
]
for (const requirement of boundaryRequirements) {
  if (!boundary.includes(requirement)) fail(`ErrorBoundary missing ${requirement}`)
}

if (!app.includes('<ErrorBoundary context={screen} resetKey={screen}>')) {
  fail('screen ErrorBoundary must reset when the semantic route changes')
}

console.log('runtime-screen-recovery gate passed')
