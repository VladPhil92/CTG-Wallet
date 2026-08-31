import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [vite, refreshWorker, main, vercel] = await Promise.all([
  read('vite.config.ts'),
  read('public/security-sw-refresh.js'),
  read('src/main.tsx'),
  read('vercel.json'),
])

for (const fragment of [
  "clientsClaim: true",
  "skipWaiting: true",
  "importScripts: ['security-sw-refresh.js']",
]) {
  assert.ok(vite.includes(fragment), `PWA security update contract missing: ${fragment}`)
}

for (const fragment of [
  "self.addEventListener('activate'",
  'await self.clients.claim()',
  'self.clients.matchAll({',
  "type: 'window'",
  'includeUncontrolled: true',
  'await client.navigate(client.url)',
]) {
  assert.ok(refreshWorker.includes(fragment), `Activated worker must refresh stale open clients: ${fragment}`)
}

assert.ok(
  main.includes('registration.update()'),
  'Foreground clients must request service-worker update checks.',
)
assert.ok(
  !main.includes("addEventListener('controllerchange'"),
  'Stale-client recovery must not depend on controllerchange code in the page bundle.',
)

const deployment = JSON.parse(vercel)
const refreshHeader = deployment.headers?.find(entry => entry.source === '/security-sw-refresh.js')
assert.ok(refreshHeader, 'Vercel must define a cache policy for the security refresh worker import.')
assert.ok(
  refreshHeader.headers?.some(header =>
    header.key === 'Cache-Control' && header.value.includes('no-store')),
  'The security refresh worker import must never be served from a stale HTTP cache.',
)

console.log('CTG Wallet PWA stale-client security refresh contract: PASS')
