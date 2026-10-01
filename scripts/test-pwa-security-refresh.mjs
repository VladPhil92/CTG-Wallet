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
  "type: 'CTG_WALLET_UPDATE_READY'",
  "strategy: 'natural-reload'",
]) {
  assert.ok(refreshWorker.includes(fragment), `Activated worker update contract missing: ${fragment}`)
}

assert.ok(
  !refreshWorker.includes('client.navigate('),
  'A replacement service worker must never force-navigate an active wallet session.',
)
assert.ok(
  refreshWorker.indexOf('ctgIdentityRefreshHoldActive(clientUrl)') <
    refreshWorker.indexOf("type: 'CTG_WALLET_UPDATE_READY'"),
  'An active identity ceremony must be checked before announcing a replacement bundle.',
)
assert.ok(
  refreshWorker.includes('remaining > 0 && remaining <= CTG_IDENTITY_REFRESH_HOLD_MAX_MS'),
  'A forged far-future URL value must not suppress security update notice indefinitely.',
)
assert.ok(
  continuity.includes("LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM = 'ctg_identity_hold_until'"),
  'Page and service worker must share the same privacy-safe identity update-hold marker.',
)
assert.ok(
  continuity.includes('setBrowserRefreshHold(now)'),
  'The identity checkpoint must arm the update hold before the Privy login ceremony.',
)
assert.ok(
  continuity.includes('clearBrowserRefreshHold()'),
  'Completing or abandoning identity continuity must clear the update hold.',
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
  'Wallet continuity must not depend on controllerchange-triggered page reloads.',
)

const deployment = JSON.parse(vercel)
const refreshHeader = deployment.headers?.find(entry => entry.source === '/security-sw-refresh.js')
assert.ok(refreshHeader, 'Vercel must define a cache policy for the security refresh worker import.')
assert.ok(
  refreshHeader.headers?.some(header =>
    header.key === 'Cache-Control' && header.value.includes('no-store')),
  'The security refresh worker import must never be served from a stale HTTP cache.',
)

console.log('CTG Wallet non-disruptive PWA update + identity transaction deferral contract: PASS')
