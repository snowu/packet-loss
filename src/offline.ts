declare const __BUILD__: string

/** Offline play, and picking up a new release when an installed copy is opened again. */
export function offline(idle: () => boolean) {
  if (import.meta.env.DEV || !location.protocol.startsWith('http') || !document.querySelector('link[rel=manifest]')) return
  navigator.serviceWorker?.register('./sw.js').catch(() => {})
  let last = Date.now()
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || Date.now() - last < 60_000) return
    last = Date.now()
    try {
      const { id } = await (await fetch('./version.json', { cache: 'no-store' })).json()
      if (id && id !== __BUILD__ && sessionStorage.getItem('pl3d.tried') !== id && idle()) { sessionStorage.setItem('pl3d.tried', id); location.reload() }
    } catch { /* offline: try next time */ }
  })
}
