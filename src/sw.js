// Keeps the game playable offline. The build puts RELEASE and FILES above this.
const CACHE = `pl3d-${RELEASE}`
const scope = new URL(self.registration.scope)

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(FILES.map((f) => new Request(new URL(f, scope).href, { cache: 'no-cache' })))
  await self.skipWaiting()
})()))

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) {
    if (k.startsWith('packet-loss-') || (k.startsWith('pl3d-') && k !== CACHE)) await caches.delete(k) // 'packet-loss-' is from the first game, long gone
  }
  await self.clients.claim()
})()))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  const path = url.pathname.slice(scope.pathname.length)
  if (path === 'version.json') return
  const home = new URL('./', scope).href
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (path === '' || path === 'index.html') { // the page: newest first, whatever the browser kept (GitHub lets it keep pages for ten minutes)
      try { const r = await fetch(home, { cache: 'no-cache' }); if (r.ok) await cache.put(home, r.clone()); return r } catch { return (await cache.match(home)) ?? Response.error() }
    }
    return (await cache.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(e.request)
  })())
})
