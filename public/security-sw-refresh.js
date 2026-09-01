/*
 * Security-critical PWA refresh bridge.
 *
 * This script executes inside the replacement service worker itself, so it can
 * refresh tabs that are still running an older application bundle. It only
 * navigates existing clients when this service worker is replacing an already
 * active worker; the first installation does not force a reload.
 *
 * Identity linking is the one bounded exception: forcing navigation between an
 * OTP completion and Privy custom-auth/canonical persistence destroys the
 * in-memory handoff and can restart verification. The page marks that ceremony
 * with a privacy-safe expiry timestamp in its URL. No identity or wallet data is
 * disclosed, and a forged far-future value cannot suppress refresh indefinitely.
 */
const ctgHadActiveWorkerAtInstall = Boolean(self.registration && self.registration.active)
const CTG_IDENTITY_REFRESH_HOLD_QUERY_PARAM = 'ctg_identity_hold_until'
const CTG_IDENTITY_REFRESH_HOLD_MAX_MS = 10 * 60 * 1000

function ctgIdentityRefreshHoldActive(clientUrl, now = Date.now()) {
  const raw = clientUrl.searchParams.get(CTG_IDENTITY_REFRESH_HOLD_QUERY_PARAM)
  if (!raw) return false

  const holdUntil = Number(raw)
  if (!Number.isFinite(holdUntil)) return false
  const remaining = holdUntil - now
  return remaining > 0 && remaining <= CTG_IDENTITY_REFRESH_HOLD_MAX_MS
}

self.addEventListener('activate', (event) => {
  if (!ctgHadActiveWorkerAtInstall) return

  event.waitUntil((async () => {
    await self.clients.claim()
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })

    await Promise.all(windowClients.map(async (client) => {
      try {
        const clientUrl = new URL(client.url)
        if (clientUrl.origin !== self.location.origin) return
        if (ctgIdentityRefreshHoldActive(clientUrl)) return
        await client.navigate(client.url)
      } catch {
        // A window can disappear while the replacement worker activates.
      }
    }))
  })())
})
