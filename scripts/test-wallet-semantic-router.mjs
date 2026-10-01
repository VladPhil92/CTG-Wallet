import fs from 'node:fs'
import path from 'node:path'

const hookPath = path.resolve('src/hooks/usePersistentWalletNavigation.ts')
const vercelPath = path.resolve('vercel.json')
const pkgPath = path.resolve('package.json')

const hook = fs.readFileSync(hookPath, 'utf8')
const vercel = JSON.parse(fs.readFileSync(vercelPath, 'utf8'))
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))

const expectedRoutes = new Map([
  ['home', '/'],
  ['portfolio', '/portfolio'],
  ['swap', '/swap'],
  ['offramp', '/withdraw'],
  ['profile', '/profile'],
  ['send', '/send'],
  ['receive', '/receive'],
  ['notifications', '/notifications'],
  ['history', '/history'],
  ['ecosystem', '/ecosystem'],
  ['buy', '/buy'],
  ['security', '/security'],
  ['alerts', '/price-alerts'],
  ['fiataccounts', '/bank-accounts'],
])

for (const [screen, route] of expectedRoutes) {
  const needle = `${screen}: '${route}'`
  if (!hook.includes(needle)) {
    throw new Error(`Semantic router invariant failed: missing ${screen} -> ${route}`)
  }
}

const requiredInvariants = [
  ['navigation v2 record', 'ctg-wallet-navigation-v2'],
  ['legacy v1 migration', 'ctg.wallet.navigation.v1'],
  ['path parser', 'walletScreenFromPathname'],
  ['path serializer', 'walletPathForScreen'],
  ['pathname source of truth', 'window.location.pathname'],
  ['semantic pushState', "window.history.pushState(nextState, '', url)"],
  ['semantic replaceState', "window.history.replaceState(nextState, '', url)"],
  ['query/hash preservation', 'window.location.search'],
  ['history back-forward listener', "window.addEventListener('popstate'"],
  ['canonical owner mismatch reset', 'persistedOwner && persistedOwner !== ownerId'],
  ['real logout route reset', "replaceAnonymousPath('home')"],
  ['bounded route state', 'RECORD_MAX_AGE_MS'],
]

for (const [label, needle] of requiredInvariants) {
  if (!hook.includes(needle)) {
    throw new Error(`Semantic router invariant failed: missing ${label}`)
  }
}

if (hook.includes("pushState(nextState, '', window.location.href)")) {
  throw new Error('Semantic router invariant failed: navigation still pushes the current URL instead of a route URL')
}

const rewrites = Array.isArray(vercel.rewrites) ? vercel.rewrites : []
if (rewrites.some(rule => rule?.source === '/(.*)' && rule?.destination === '/index.html')) {
  throw new Error('Semantic router invariant failed: catch-all SPA rewrite would turn missing asset chunks into index.html')
}

for (const route of [...expectedRoutes.values()].filter(route => route !== '/')) {
  const hasExplicitDeepLink = rewrites.some(rule => rule?.source === route && rule?.destination === '/index.html')
  if (!hasExplicitDeepLink) {
    throw new Error(`Semantic router invariant failed: explicit Vercel deep-link rewrite missing for ${route}`)
  }
}

const buildVercel = String(pkg.scripts?.['build:vercel'] ?? '')
if (!buildVercel.includes('test-wallet-semantic-router.mjs')) {
  throw new Error('Semantic router invariant failed: production build does not execute router regression gate')
}

console.log('Wallet semantic router contract: PASS')
