/* Security-critical PWA update bridge.
 *
 * This file is imported by the generated Workbox service worker. Running the
 * refresh from the worker itself is intentional: an already-open client may
 * still be executing a pre-fix application bundle and therefore cannot be
 * trusted to contain a controllerchange handler.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim()
    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })

    await Promise.all(clients.map(async (client) => {
      if (typeof client.navigate !== 'function' || !client.url) return
      try {
        await client.navigate(client.url)
      } catch {
        // A client may close or navigate while activation is in progress.
      }
    }))
  })())
})
