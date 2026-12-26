// Turns the view towards where the way goes next, for hands that have no thumb to spare.
// It only ever helps someone who is running forward, and lets go the moment they look for themselves.
import { GUIDE } from './config'
import { wrap, type Player } from './player'
import type { Node, V3, World } from './world'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** `wall`: out over a drop beside a wall to run along, and which way that wall faces */
interface Point extends V3 { plain: boolean; wall: { nx: number; nz: number } | null }
interface Line { pts: Point[]; i: number }
/** `up`: how many floors apart you are, near enough: 0 until the height is more than a jump could explain */
interface Sight { yaw: number; pitch: number; off: number; up: number }

/** A thumb pushed forward is never pushed quite straight: a little to the side means nothing. */
export const steady = (x: number) => Math.sign(x) * Math.max(0, Math.abs(x) - 0.3) / 0.7

export class Guide {
  /** 0 when the player has the view, up to 1 when it is ours to turn */
  hold = 0
  private lines: Line[]
  private on = 0
  private rest = 0
  private moved = 0
  private far = 0
  private vy = 0
  private vp = 0

  constructor(private world: World) {
    this.lines = [world.route, world.short].filter((r) => r.length > 1).map((nodes) => ({ i: 0, pts: this.points([world.start, ...nodes]) }))
  }

  /** The way has got longer. */
  more() { const l = this.lines[0]; l.pts.push(...this.points(this.world.route.slice(l.pts.length - 1))) }

  private points(nodes: (V3 | Node)[]): Point[] {
    const world = this.world
    return nodes.map((n) => {
      const f = world.floor(n.x, n.z, n.y + 1.2, 0.2) // nodes are only roughly at roof height
      const roof = !!f && f.y > n.y - 4
      let wall: Point['wall'] = null, near = 0.95
      if (!roof) for (let a = 0; a < 16; a++) {
        const h = world.cast(n.x, n.z, Math.sin(a * Math.PI / 8), Math.cos(a * Math.PI / 8), near, n.y + 0.5, n.y + 1.2)[0]
        if (h) { near = h.t; wall = { nx: h.nx, nz: h.nz } }
      }
      return { x: n.x, y: roof ? f!.y : n.y, z: n.z, plain: !('act' in n) || n.act === 'run', wall }
    })
  }

  /** `dx`, `dy`: what the player's own look did this frame. `steer`: the stick, x to the right and y ahead. */
  update(p: Player, dt: number, dx: number, dy: number, steer: { x: number; y: number }) {
    if (dt <= 0) return
    this.moved = this.moved * Math.exp(-8 * dt) + Math.abs(dx) + Math.abs(dy)
    this.far = this.rest > 0 || this.moved > GUIDE.touch ? this.far + Math.abs(dx) + Math.abs(dy) : 0
    if (this.moved > GUIDE.touch) { this.rest = Math.min(GUIDE.rest, 0.15 + this.far); this.hold = 0 } // a small correction is soon over
    else if ((this.rest -= dt) <= 0) this.hold = Math.min(1, this.hold + dt / GUIDE.back)

    let wy = 0, wp = 0
    const see = this.lines.map((l) => this.sight(l, p))
    if (see.length) {
      // two ways on: help along the one they are facing, and do not dither between them
      const cost = (s: Sight) => s.off * 0.6 + s.up * 2 + Math.abs(wrap(s.yaw - p.yaw)) * 4
      see.forEach((s, i) => { if (cost(s) < cost(see[this.on]) - 0.8) this.on = i })
      const s = see[this.on], dyaw = wrap(s.yaw - p.yaw), dp = s.pitch - p.pitch
      const k = this.busy(p) ? 0 : ease(0, 1, this.hold) * ease(0.3, 0.6, steer.y) * (1 - ease(0.35, 0.7, Math.abs(steer.x)))
        * (1 - ease(GUIDE.near, GUIDE.far, s.off)) * (1 - ease(1.5, 2.2, Math.abs(dyaw))) * ease(1.5, 4, p.mode === 'climb' || p.mode === 'grab' ? 4 : p.speed)
      const soft = (d: number, dead: number) => Math.sign(d) * Math.max(0, Math.abs(d) - dead)
      wy = clamp(soft(dyaw, 0.02) * GUIDE.pull, -GUIDE.turn, GUIDE.turn) * k
      wp = clamp(soft(dp, 0.03) * GUIDE.nod, -0.9, 0.9) * k
    }
    // the turn itself starts and stops softly; letting go is quicker
    const r = 1 - Math.exp(-(this.hold ? 9 : 26) * dt)
    const most = this.hold ? GUIDE.start * dt : Infinity
    this.vy += clamp((wy - this.vy) * r, -most, most); this.vp += (wp - this.vp) * r
    p.yaw = wrap(p.yaw + this.vy * dt); p.pitch = clamp(p.pitch + this.vp * dt, -1.45, 1.45)
  }

  private busy(p: Player) { return p.spinning || (p.mode === 'ground' && p.stunT > 0) }

  /** Where someone at `p` should be looking to follow this line. */
  private sight(l: Line, p: Player): Sight {
    const P = l.pts, a = this.find(l, p, Math.max(0, l.i - 2), Math.min(P.length - 2, l.i + 5))
    const at = a.d < 8 ? a : this.find(l, p, 0, P.length - 2)
    l.i = at.i
    const reach = GUIDE.min + p.speed * GUIDE.ahead
    let left = reach + at.t * Math.hypot(P[at.i + 1].x - P[at.i].x, P[at.i + 1].z - P[at.i].z), i = at.i, len = 0
    for (let gone = -at.t * Math.hypot(P[at.i + 1].x - P[at.i].x, P[at.i + 1].z - P[at.i].z); ; i++) {
      len = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z)
      if (left <= len || i >= P.length - 2) break
      left -= len; gone += len
      // see round a sharp corner later than a gentle one, or we would cut it
      const q = 1 - GUIDE.corner * ease(0.4, 1.4, Math.abs(wrap(Math.atan2(P[i + 2].x - P[i + 1].x, P[i + 2].z - P[i + 1].z) - Math.atan2(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z))))
      left = Math.min(left, Math.max(0, reach * q - gone) / q)
    }
    const k = len ? left / len : 1 // the last stretch simply carries on
    const x = P[i].x + (P[i + 1].x - P[i].x) * k, z = P[i].z + (P[i + 1].z - P[i].z) * k, y = P[i].y + (P[i + 1].y - P[i].y) * Math.min(1, k)
    // on a roof, anywhere near the line is fine: only pull in what lies outside that. In the air, or coming up to a jump, line up
    const s = Math.min(1, (p.grounded ? P[at.i + 1].plain ? GUIDE.lane : 0.2 : 0) / Math.max(at.d, 1e-6)), ox = (p.pos.x - at.x) * s, oz = (p.pos.z - at.z) * s
    let vx = x + ox - p.pos.x, vz = z + oz - p.pos.z
    const next = P[at.i + 1], w = next.wall
    if (w && p.mode === 'air') { // lean in a little: running dead level with a wall never takes hold of it
      const gap = Math.max(0, (p.pos.x - next.x) * w.nx + (p.pos.z - next.z) * w.nz), lean = Math.min(0.6, GUIDE.lean + gap * 0.25)
      const l = Math.hypot(vx, vz) || 1, into = -(vx * w.nx + vz * w.nz) / l, more = Math.max(0, lean - into) * l
      vx -= w.nx * more; vz -= w.nz * more
    }
    return { yaw: Math.atan2(-vx, -vz), pitch: clamp(Math.atan2(y - p.pos.y - 0.6, reach) * 0.8, GUIDE.down, GUIDE.up), off: at.d, up: Math.max(0, Math.abs(p.pos.y - P[at.i].y - (P[at.i + 1].y - P[at.i].y) * at.t) - 5) }
  }

  private find(l: Line, p: Player, from: number, to: number) {
    let best = { i: from, t: 0, x: 0, z: 0, d: Infinity, c: Infinity }
    for (let i = from; i <= to; i++) {
      const a = l.pts[i], b = l.pts[i + 1], bx = b.x - a.x, bz = b.z - a.z
      const t = clamp(((p.pos.x - a.x) * bx + (p.pos.z - a.z) * bz) / (bx * bx + bz * bz || 1), 0, 1)
      const x = a.x + bx * t, z = a.z + bz * t, d = Math.hypot(p.pos.x - x, p.pos.z - z), c = d + Math.abs(p.pos.y - a.y - (b.y - a.y) * t) * 0.5
      if (c < best.c - 1e-6 || (c < best.c + 0.05 && i > best.i)) best = { i, t, x, z, d, c }
    }
    return best
  }
}
