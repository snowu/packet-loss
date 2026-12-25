// Keyboard and mouse, touch, and gamepad, all turned into the same few numbers.
import { SWIPE } from './sim/config'
import { steady } from './sim/guide'
import { idle, type Input } from './sim/player'
import { Swipe } from './sim/swipe'

export class Controls {
  dx = 0; dy = 0 // look, in radians, since last taken
  playing = false
  touch = matchMedia('(pointer: coarse)').matches
  sens = 1
  invert = false
  onPause = () => {}
  onRestart = () => {}
  onBack = () => {}
  private keys = new Set<string>()
  private hits = { jump: false, down: false, turn: false }
  private stick = { id: -1, x0: 0, y0: 0, x: 0, y: 0 }
  private look = new Map<number, Swipe>()
  private held = { jump: new Set<number>(), down: new Set<number>() }
  private pad: boolean[] = []
  private padMove = { x: 0, y: 0, jump: false, down: false }
  locked = false
  private lockedAt = 0
  noLock = false

  constructor(private view: HTMLElement, private zone: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.playing) return
      const c = e.code
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault()
      if (e.repeat) return
      this.keys.add(c)
      if (c === 'Space') this.hits.jump = true
      if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyC') this.hits.down = true
      if (c === 'KeyQ') this.hits.turn = true
      if (c === 'KeyR') this.onRestart()
      if (c === 'KeyF' || c === 'Backspace') this.onBack()
      if (c === 'KeyP' || (c === 'Escape' && !this.locked)) this.onPause()
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => { this.release(); if (this.playing) this.onPause() })
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked
      this.locked = document.pointerLockElement === view
      this.lockedAt = performance.now()
      if (was && !this.locked && this.playing) this.onPause()
    })
    addEventListener('mousemove', (e) => {
      if (!this.playing || this.touch || !(this.locked || this.noLock)) return
      if (this.locked && performance.now() - this.lockedAt < 80) return // locking itself sends a false jump
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return // a browser glitch, not a hand
      this.turn(e.movementX, e.movementY, 0.0021)
    })
    addEventListener('mousedown', (e) => {
      if (!this.playing || this.touch) return
      if (!this.locked && !this.noLock) this.lock()
      if (e.button === 2) this.hits.turn = true
    })
    addEventListener('contextmenu', (e) => e.preventDefault())
    this.touchEvents()
  }

  private turn(x: number, y: number, k: number) {
    this.dx -= x * k * this.sens
    this.dy -= y * k * this.sens * (this.invert ? -1 : 1)
  }

  lock() {
    if (this.touch || this.locked) return
    const fail = () => { this.noLock = true }
    try {
      const v = this.view as HTMLElement & { requestPointerLock(o?: { unadjustedMovement: boolean }): Promise<void> | undefined }
      const p = v.requestPointerLock({ unadjustedMovement: true })
      if (p) p.catch((e: Error) => { if (e.name === 'NotSupportedError') { const q = v.requestPointerLock() as Promise<void> | undefined; q?.catch(fail) } else if (e.name === 'SecurityError' || e.name === 'NotAllowedError') fail() })
    } catch { fail() }
  }
  unlock() { if (this.locked) document.exitPointerLock(); this.release() }
  release() { this.keys.clear(); this.held.jump.clear(); this.held.down.clear(); this.look.clear(); this.stick.id = -1; this.stick.x = this.stick.y = 0; this.hits = { jump: false, down: false, turn: false }; this.knob() }

  private knob() {
    const k = this.zone.querySelector<HTMLElement>('.stick'); if (!k) return
    const s = this.stick
    k.classList.toggle('on', s.id >= 0)
    if (s.id >= 0) { k.style.left = s.x0 + 'px'; k.style.top = s.y0 + 'px'; (k.firstElementChild as HTMLElement).style.transform = `translate(${s.x * 42}px, ${s.y * -42}px)` }
  }

  private touchEvents() {
    const z = this.zone
    z.addEventListener('pointerdown', (e) => {
      if (!this.playing) return
      e.preventDefault()
      try { z.setPointerCapture(e.pointerId) } catch { /* gone already */ }
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act
      if (act === 'pause') return this.onPause()
      if (act === 'jump') { this.hits.jump = true; this.held.jump.add(e.pointerId) }
      if (act === 'down') { this.hits.down = true; this.held.down.add(e.pointerId) }
      if (act === 'turn') this.hits.turn = true
      if (!act && e.clientX < innerWidth * 0.45 && this.stick.id < 0) {
        this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }
        this.knob()
      } else this.look.set(e.pointerId, new Swipe(e.clientX, e.clientY, e.timeStamp / 1000, act ? SWIPE.button : 0)) // buttons look round too
    })
    z.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) {
        const s = this.stick, dx = e.clientX - s.x0, dy = e.clientY - s.y0, l = Math.hypot(dx, dy)
        if (l > 60) { s.x0 += (dx / l) * (l - 60); s.y0 += (dy / l) * (l - 60) } // the stick follows the thumb
        const k = Math.max(l, 44)
        s.x = dx / k; s.y = -dy / k
        return this.knob()
      }
      const o = this.look.get(e.pointerId)
      if (!o) return
      const by = o.to(e.clientX, e.clientY, e.timeStamp / 1000)
      this.turn(by.x, by.y, 1)
    })
    const up = (e: PointerEvent) => {
      this.held.jump.delete(e.pointerId); this.held.down.delete(e.pointerId); this.look.delete(e.pointerId)
      if (e.pointerId === this.stick.id) { this.stick.id = -1; this.stick.x = this.stick.y = 0; this.knob() }
    }
    z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up)
  }

  /** Once a frame: gamepad, arrow-key look, and the steering help thumbs get. */
  frame(dt: number) {
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected && p.mapping === 'standard')
    this.padMove = { x: 0, y: 0, jump: false, down: false }
    if (g) {
      const dead = (x: number, y: number) => { const l = Math.hypot(x, y); return l < 0.16 ? { x: 0, y: 0 } : { x: x / l * Math.min(1, (l - 0.16) / 0.78), y: y / l * Math.min(1, (l - 0.16) / 0.78) } }
      const m = dead(g.axes[0], g.axes[1]), l = dead(g.axes[2], g.axes[3]), b = g.buttons.map((x) => x.pressed), hit = (n: number) => b[n] && !this.pad[n]
      const jump = b[0] || b[4] || b[5], down = b[1] || b[6] || b[7]
      this.padMove = { x: m.x, y: -m.y, jump, down }
      if (this.playing) {
        if (hit(0) || hit(4) || hit(5)) this.hits.jump = true
        if (hit(1) || hit(6) || hit(7)) this.hits.down = true
        if (hit(3) || hit(2)) this.hits.turn = true
        if (hit(8)) this.onBack()
        if (hit(9)) this.onPause()
        const cur = (a: number) => a * (0.45 + 0.55 * Math.abs(a))
        this.dx -= cur(l.x) * 3.7 * dt * this.sens; this.dy -= cur(l.y) * 2.4 * dt * this.sens * (this.invert ? -1 : 1)
      }
      this.pad = b
    }
    if (!this.playing) return
    const k = this.keys
    this.dx += ((k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)) * 2.6 * dt
    this.dy += ((k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0)) * 1.6 * dt
    if (this.stick.id >= 0) this.dx -= steady(this.stick.x) * 1.3 * dt
  }

  /** Which way the runner is being pushed, without using anything up. */
  get steer() {
    const k = this.keys, s = this.stick, p = this.padMove, on = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0)
    return { x: on('KeyD', 'KeyA') + s.x + p.x, y: on('KeyW', 'KeyS') + s.y + p.y }
  }

  /** Read what is held, and use up what was pressed. */
  take(): Input {
    const i = idle(), k = this.keys, s = this.stick, p = this.padMove
    i.x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + s.x + p.x
    i.y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) + s.y + p.y
    if (s.id >= 0 && s.y > 0.35) { i.x = steady(s.x) * 0.7; i.y = 1 } // a thumb pushed forward means run
    i.jump = k.has('Space') || this.held.jump.size > 0 || p.jump
    i.tuck = k.has('KeyE')
    i.down = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyC') || this.held.down.size > 0 || p.down
    i.jumpHit = this.hits.jump; i.downHit = this.hits.down; i.turnHit = this.hits.turn
    this.hits = { jump: false, down: false, turn: false }
    return i
  }
}
