import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const [vite, refreshWorker, main, continuity, vercel] = await Promise.all([
  read('vite.config.ts'),
  read('public/security-sw-refresh.js'),
  read('src/main.tsx'),
  read('src/services/legacyIdentityContinuity.ts'),
  read('vercel.json'),
])

for (const fragment of [
  'clientsClaim: true',
  'skipWaiting: true',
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
  "CTG_IDENTITY_REFRESH_HOLD_QUERY_PARAM = 'ctg_identity_hold_until'",
  'ctgIdentityRefreshHoldActive(clientUrl)',
  'await client.navigate(client.url)',
]) {
  assert.ok(refreshWorker.includes(fragment), `Activated worker refresh contract missing: ${fragment}`)
}

assert.ok(
  refreshWorker.indexOf('ctgIdentityRefreshHoldActive(clientUrl)') <
    refreshWorker.indexOf('await client.navigate(client.url)'),
  'An active identity ceremony must be checked before a stale client is force-navigated.',
)
assert.ok(
  refreshWorker.includes('remaining > 0 && remaining <= CTG_IDENTITY_REFRESH_HOLD_MAX_MS'),
  'A forged far-future URL value must not suppress security refresh indefinitely.',
)
assert.ok(
  continuity.includes("LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM = 'ctg_identity_hold_until'"),
  'Page and service worker must share the same privacy-safe identity reload-hold marker.',
)
assert.ok(
  continuity.includes('setBrowserRefreshHold(now)'),
  'The identity checkpoint must arm the reload hold before the Privy login ceremony.',
)
assert.ok(
  continuity.includes('clearBrowserRefreshHold()'),
  'Completing or abandoning identity continuity must clear the reload hold.',
)

assert.ok(
  main.includes('registration.update()'),
  'Foreground clients must request service-worker update checks.',
)
assert.ok(
  main.includes('if (isLegacyIdentityRefreshHoldActive()) return'),
  'Foreground update checks must pause during a bounded identity-link ceremony.',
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

console.log('CTG Wallet PWA stale-client security refresh + identity transaction deferral contract: PASS')
