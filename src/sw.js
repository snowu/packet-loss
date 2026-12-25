// Keeps the game playable offline. The build puts RELEASE and FILES above this.
// It takes over from the 2D game's worker, which lived at this same address.
const CACHE = `pl3d-${RELEASE}`
const scope = new URL(self.registration.scope)

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(FILES.map((f) => new URL(f, scope).href))
  await self.skipWaiting()
})()))

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) {
    const old2d = k.startsWith('packet-loss-') && !k.startsWith('packet-loss-2d-') // from before it moved to legacy/
    if (old2d || (k.startsWith('pl3d-') && k !== CACHE)) await caches.delete(k)
  }
  await self.clients.claim()
})()))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  const path = url.pathname.slice(scope.pathname.length)
  if (path === 'version.json' || path.startsWith('legacy/')) return
  const home = new URL('./', scope).href
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (path === '' || path === 'index.html') { // the page: newest first
      try { const r = await fetch(e.request); if (r.ok) await cache.put(home, r.clone()); return r } catch { return (await cache.match(home)) ?? Response.error() }
    }
    return (await cache.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)
  })())
})
