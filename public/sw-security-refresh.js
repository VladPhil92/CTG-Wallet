/*
 * Security-critical PWA activation hook.
 *
 * This script runs inside the newly installed service worker, not inside the
 * potentially stale page bundle. When a replacement worker activates it claims
 * existing windows and navigates them to their current URL so an already-open
 * PWA cannot continue executing an older security-sensitive JavaScript bundle.
 */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim()
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })

    await Promise.all(windowClients.map(async client => {
      try {
        const clientUrl = new URL(client.url)
        if (clientUrl.origin !== self.location.origin) return
        await client.navigate(client.url)
      } catch {
        // A client can disappear between matchAll() and navigate(). The next
        // foreground/open will still load the activated worker and current app.
      }
    }))
  })())
})
