/* global URL, self, caches, Request, Response, fetch */
const scope = new URL(self.registration.scope)
const shell = new URL('index.html', scope)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(self.PET_CACHE)
    await cache.addAll(self.PET_FILES.map(file => new Request(new URL(file, scope), { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('virtual-pet-offline-') && key !== self.PET_CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== scope.origin) return
  const navigation = request.mode === 'navigate' && /^\/(|customize|memories|settings|help|doodle-park|park-date)\/?$/.test(url.pathname)
  const localAsset = /^\/(assets|thumbs)\//.test(url.pathname) ||
    (url.pathname.startsWith('/models/') && !url.pathname.startsWith('/models/world/'))
  if (!navigation && !localAsset) return
  event.respondWith((async () => {
    const cache = await caches.open(self.PET_CACHE)
    if (navigation) {
      try {
        return await fetch(request, { cache: 'no-cache' })
      } catch {
        return (await cache.match(shell)) ?? Response.error()
      }
    }
    const saved = await cache.match(request)
    if (saved) return saved
    const response = await fetch(request)
    if (response.ok && response.status === 200) await cache.put(request, response.clone()).catch(() => {})
    return response
  })())
})
