// A security drone. It knows only what its searchlight shows it: step out of the beam, or put something in the way, and it has to look for you.
import { BODY, DRONE as D, DT } from './config'
import type { Player } from './player'
import type { V3, World } from './world'

export type Mind = 'patrol' | 'alert' | 'chase' | 'search'
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const norm = (v: V3): V3 => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l } }

export class Drone {
  pos: V3
  prev: V3
  vel: V3 = { x: 0, y: 0, z: 0 }
  /** which way the light points, and how far it gets before it hits something */
  aim: V3 = { x: 0, y: -1, z: 0 }
  reach = D.range
  mind: Mind = 'patrol'
  /** the runner is in the light, this step */
  lit = false
  events: ('spot' | 'chase' | 'lost')[] = []
  /** how long it goes on looking, as a share of the usual */
  patience = 1
  private leg = 1
  private at = 1 // the stop it has just reached, once it is choosing the next
  private clock = 0
  private been: number[]
  private t = 0
  private seen = 0 // how long it has had them in the light
  private unseen = 0
  private blind = D.blind
  private tip: V3 | null = null // where it has been told to look
  private tipT = 0
  private known: V3 = { x: 0, y: 0, z: 0 }
  private going: V3 = { x: 0, y: 0, z: 0 }

  get cone() { return this.mind === 'patrol' ? D.wide : D.cone }

  constructor(private world: World, private path: V3[]) { this.pos = { ...path[0] }; this.prev = { ...path[0] }; this.been = path.map(() => 0) }

  /** Is any of the runner in the light, with nothing in between? */
  sees(p: Player) {
    const o = this.pos
    for (const up of [p.height - 0.2, p.height * 0.55]) {
      const at = { x: p.pos.x, y: p.pos.y + up, z: p.pos.z }, d = { x: at.x - o.x, y: at.y - o.y, z: at.z - o.z }, l = Math.hypot(d.x, d.y, d.z)
      if (l > D.range || d.x * this.aim.x + d.y * this.aim.y + d.z * this.aim.z < l * Math.cos(this.cone)) continue
      if (this.world.sight(o, at) >= 1) return true
    }
    return false
  }

  step(p: Player) {
    this.prev = { ...this.pos }
    this.t += DT; this.clock += DT; this.blind -= DT
    this.lit = this.blind <= 0 && this.sees(p)
    if (this.lit) {
      this.seen += DT; this.unseen = 0
      this.known = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; this.going = { ...p.vel }
    } else { this.unseen += DT; this.seen = Math.max(0, this.seen - DT * 2) }

    // where it guesses they are by now
    const on = Math.min(this.unseen, D.guess), guess = { x: this.known.x + this.going.x * on, y: this.known.y, z: this.known.z + this.going.z * on }
    let to: V3, look: V3, top: number, turn = D.turn
    if (this.mind === 'patrol') {
      to = this.path[this.leg]; top = D.stroll
      if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 1.5) { // on to somewhere near the noise that it has not looked at lately
        this.been[this.leg] = this.clock
        const dull = (i: number) => Math.hypot(this.path[i].x - p.pos.x, this.path[i].z - p.pos.z) - (this.clock - this.been[i]) * D.bored
        this.path.forEach((_, i) => { if (i !== this.leg && (this.leg === this.at || dull(i) < dull(this.leg))) this.leg = i })
        this.at = this.leg
      }
      const l = Math.hypot(to.x - this.pos.x, to.z - this.pos.z) || 1, fx = (to.x - this.pos.x) / l, fz = (to.z - this.pos.z) / l, side = Math.sin(this.t * D.sweep) * 4.5
      // the light swings to and fro ahead, leaning a little towards the noise
      const nx = p.pos.x - this.pos.x, nz = p.pos.z - this.pos.z, nl = Math.max(D.lean, Math.hypot(nx, nz))
      look = { x: this.pos.x + fx * D.ahead - fz * side + (nx / nl) * D.lean, y: 0, z: this.pos.z + fz * D.ahead + fx * side + (nz / nl) * D.lean }; turn = D.idle
      if (this.tip) { // go straight there, and look about
        this.tipT -= DT
        const t = this.tip, gone = Math.hypot(t.x - this.pos.x, t.z - this.pos.z), a = this.t * 2.2, r = gone < 9 ? 5 : 2.5
        to = { x: t.x, y: t.y + D.above, z: t.z }; top = D.speed
        if (gone < 16) { look = { x: t.x + Math.cos(a) * r, y: t.y, z: t.z + Math.sin(a) * r }; turn = D.turn }
        if (gone < 4) this.tipT = Math.min(this.tipT, D.look)
        if (this.tipT <= 0) this.tip = null
      }
      const f = this.world.floor(look.x, look.z, this.pos.y, 0.1); look.y = f && f.y > this.pos.y - 14 ? f.y : this.pos.y - 7
      if (this.seen > D.notice) this.be('alert', 'spot')
    } else {
      const dx = this.pos.x - guess.x, dz = this.pos.z - guess.z, l = Math.hypot(dx, dz) || 1
      to = { x: guess.x + (dx / l) * D.stand, y: guess.y + D.above, z: guess.z + (dz / l) * D.stand }; top = D.speed
      look = { x: guess.x, y: guess.y + BODY.height * 0.6, z: guess.z }
      if (this.mind === 'alert') { top = 0; if (this.t > D.pause) this.be('chase', 'chase') }
      if (this.mind === 'chase' && this.unseen > D.slip) this.be('search')
      if (this.mind === 'search') {
        const r = Math.min(6, this.t * 3); look.x += Math.cos(this.t * 3.4) * r; look.z += Math.sin(this.t * 3.4) * r
        if (this.lit) this.be('chase')
        else if (this.unseen > D.giveUp * this.patience) this.quit()
      }
    }
    this.fly(to, top)
    this.turnLight(look, turn)
    const far = { x: this.pos.x + this.aim.x * D.range, y: this.pos.y + this.aim.y * D.range, z: this.pos.z + this.aim.z * D.range }
    this.reach = this.world.sight(this.pos, far) * D.range
  }

  /** Told where to look. It still has to find them for itself. */
  call(at: V3) { this.tip = { x: at.x, y: at.y, z: at.z }; this.tipT = 12 }

  /** Someone has just come back to their feet: give them a moment. */
  dazzle() { this.blind = D.blind }

  private be(m: Mind, say?: 'spot' | 'chase') { this.mind = m; this.t = 0; this.tip = null; if (say) this.events.push(say) }

  private quit() {
    this.be('patrol'); this.events.push('lost'); this.blind = D.blind; this.seen = 0
    let d = Infinity
    this.path.forEach((q, i) => { const e = Math.hypot(q.x - this.pos.x, q.z - this.pos.z); if (e < d) { d = e; this.leg = i } })
    this.at = this.leg
  }

  private turnLight(at: V3, most: number) {
    const w = norm({ x: at.x - this.pos.x, y: at.y - this.pos.y, z: at.z - this.pos.z }), a = this.aim, off = Math.acos(clamp(w.x * a.x + w.y * a.y + w.z * a.z, -1, 1))
    if (off < 1e-4) return
    const k = Math.min(1, (Math.min(most, off * 7) * DT) / off)
    this.aim = norm({ x: a.x + (w.x - a.x) * k, y: a.y + (w.y - a.y) * k, z: a.z + (w.z - a.z) * k })
  }

  private fly(to: V3, top: number) {
    const p = this.pos, v = this.vel, w = this.world
    // anything in the way, here or a moment ahead, is flown over
    let low = -Infinity
    for (const k of [0, 0.35, 0.7]) {
      const x = p.x + v.x * k, z = p.z + v.z * k
      for (const s of w.close(x, z)) if (w.near(s, x, z, 1.2) && s.y < p.y + 0.6 && w.outside(s, x, z) < 1.1) low = Math.max(low, w.topAt(s, x, z) + 1.2)
    }
    const y = Math.max(to.y, low), climb = clamp((y - p.y) * 3, -D.climb, D.climb), held = low > p.y + 0.4 ? 0.2 : 1
    const dx = to.x - p.x, dz = to.z - p.z, l = Math.hypot(dx, dz) || 1, s = Math.min(top, l * 1.6) * held
    const ax = (dx / l) * s - v.x, az = (dz / l) * s - v.z, a = Math.hypot(ax, az), k = a ? Math.min(1, (D.push * (held < 1 ? 2.5 : 1) * DT) / a) : 0
    v.x += ax * k; v.z += az * k; v.y += clamp(climb - v.y, -D.push * 2 * DT, D.push * 2 * DT)
    p.x += v.x * DT; p.y += v.y * DT; p.z += v.z * DT
    w.resolve(p, p.y - 0.35, p.y + 0.35, 0.6, null, (nx, nz) => { const into = -(v.x * nx + v.z * nz); if (into > 0) { v.x += nx * into; v.z += nz * into } })
  }
}
