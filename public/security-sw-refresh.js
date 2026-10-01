/*
 * Security-critical PWA update bridge.
 *
 * Replacement workers claim open CTG Wallet tabs so the newest worker controls
 * them immediately, but they never force-navigate a live wallet session. A
 * service-worker activation can happen while the user is on Swap, Portfolio or
 * in the middle of an identity/security ceremony; reloading that tab destroys
 * in-memory navigation and makes a normal security update look like an app
 * restart. The replacement worker therefore announces that an update is ready
 * and lets the current session continue until the user's next natural reload.
 *
 * Identity linking keeps its bounded privacy-safe hold marker so update notices
 * are also deferred during the OTP/custom-auth persistence window. No identity
 * or wallet data is disclosed, and a forged far-future value cannot suppress
 * the notice indefinitely.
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
        client.postMessage({
          type: 'CTG_WALLET_UPDATE_READY',
          strategy: 'natural-reload',
        })
      } catch {
        // A window can disappear while the replacement worker activates.
      }
    }))
  })())
})
