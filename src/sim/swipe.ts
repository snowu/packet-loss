// A thumb on glass, turned into a turn of the head: slow is fine, quick goes far.
import { SWIPE } from './config'

export class Swipe {
  private v = 0 // how fast the thumb is going, smoothed over a few hundredths of a second
  private free: boolean

  /** `slop`: how far it must move before it counts, so that pressing a button is not a look. */
  constructor(private x: number, private y: number, private t: number, private slop: number) { this.free = slop <= 0 }

  /** Where the thumb is now, in screen pixels and seconds. Gives the turn since last time, in radians. */
  to(x: number, y: number, t: number): { x: number; y: number } {
    const dx = x - this.x, dy = y - this.y, l = Math.hypot(dx, dy)
    if (!this.free) {
      if (l <= this.slop) { this.t = t; return { x: 0, y: 0 } }
      this.free = true // start from the edge of the slop, so there is no jump
      const k = this.slop / l
      this.x += dx * k; this.y += dy * k
      return this.to(x, y, t)
    }
    // a thumb at rest sends nothing, so a long gap was a rest and then a move
    const dt = Math.min(0.034, Math.max(0.004, t - this.t))
    this.x = x; this.y = y; this.t = t
    this.v += (l / dt - this.v) * (1 - Math.exp(-dt / SWIPE.smooth))
    const at = Math.min(1, Math.max(0, (this.v - SWIPE.slow) / (SWIPE.quick - SWIPE.slow))), k = SWIPE.fine + (SWIPE.far - SWIPE.fine) * at
    // thumbs swing in an arc: a sideways swipe should not also nod the head
    const level = l ? Math.abs(dy) / l : 0, nod = SWIPE.nod * (SWIPE.arc + (1 - SWIPE.arc) * Math.min(1, level / 0.6))
    return { x: dx * k, y: dy * k * nod }
  }
}
