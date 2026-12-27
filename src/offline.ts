declare const __BUILD__: string

/** Offline play, and word of a new release. It never reloads by itself: it says so on the menus, and the player presses Update. */
export class Releases {
  private bar = document.querySelector<HTMLElement>('#fresh')!
  private menu = false
  private fresh = false
  private later = false
  private last = Date.now()
  private on = import.meta.env.PROD && location.protocol.startsWith('http') && !!document.querySelector('link[rel=manifest]')
  constructor() {
    if (!this.on) return
    navigator.serviceWorker?.register('./sw.js').catch(() => {})
    this.bar.addEventListener('keydown', (e) => e.stopPropagation())
    this.bar.querySelector('[data-yes]')!.addEventListener('click', () => location.reload())
    this.bar.querySelector('[data-no]')!.addEventListener('click', () => { this.later = true; this.draw() })
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.check(20_000) })
    setInterval(() => { if (!document.hidden) void this.check(0) }, 5 * 60_000)
  }
  /** Which screen is up. "Later" lasts until the next run is over. */
  at(menu: boolean) {
    this.menu = menu
    if (menu) void this.check(60_000); else this.later = false
    this.draw()
  }
  private async check(gap: number) {
    if (!this.on || this.fresh || Date.now() - this.last < gap) return
    this.last = Date.now()
    try {
      const { id } = await (await fetch('./version.json', { cache: 'no-store' })).json()
      if (!id || id === __BUILD__) return
      this.fresh = true; this.draw()
      await (await navigator.serviceWorker?.getRegistration())?.update() // fetch it now, so that the press is quick
    } catch { /* offline: try next time */ }
  }
  private draw() {
    const up = this.menu && this.fresh && !this.later
    this.bar.hidden = !up; document.body.classList.toggle('fresh', up)
  }
}
