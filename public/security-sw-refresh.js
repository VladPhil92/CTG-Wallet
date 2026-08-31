/*
 * Security-critical PWA refresh bridge.
 *
 * This script executes inside the replacement service worker itself, so it can
 * refresh tabs that are still running an older application bundle. It only
 * navigates existing clients when this service worker is replacing an already
 * active worker; the first installation does not force a reload.
 */
const ctgHadActiveWorkerAtInstall = Boolean(self.registration && self.registration.active)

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
        await client.navigate(client.url)
      } catch {
        // A window can disappear while the replacement worker activates.
      }
    }))
  })())
})
