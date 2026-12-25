// A course that keeps building itself ahead of you. It is made of moves the other courses have proved,
// with the gaps, the roofs and the choice of moves all getting harder the further you are.
import { DT, ENDLESS, SWARM } from './config'
import type { Input } from './player'
import { Run } from './run'
import { World, type V3, type Zip } from './world'

type Section = ReturnType<World['section']>
/** Some 85 metres of it: a small world of its own, so it can be drawn and thrown away by itself. */
export class Part extends World {
  from = 0; to = 0
  /** the parts before and after it */
  kin: Part[] = []
  private known: World['solids'] = []
  constructor(public n: number) { super() }
  get all() { const n = this.kin.reduce((a, k) => a + k.solids.length, this.solids.length); return this.known.length === n ? this.known : (this.known = [...this.solids, ...this.kin.flatMap((k) => k.solids)]) }
  get lines(): V3[][] { return [this, ...this.kin].flatMap((k) => k.ways) }
  get cables(): Zip[] { return [this, ...this.kin].flatMap((k) => k.zips) }
}
interface End { f: number; y: number; long?: number }

export class Endless extends World {
  parts: Part[] = []
  /** distance along the way of each node of the route */
  miles: number[] = []
  length = 0
  private cur = { x: 0, y: 0, z: 0, yaw: 0 }
  private n: number
  private count = 0
  private last: string[] = []

  constructor(public seed: number) {
    super()
    this.n = seed & 0x7fffffff
    for (let i = 0; i < 5; i++) this.rnd()
    this.start = { x: 0, y: 0, z: 5, yaw: 0 }
    this.grow(ENDLESS.ahead)
  }

  private rnd() { return (this.n = (this.n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff }
  private span(a: number, b: number) { return a + (b - a) * this.rnd() }

  /** Make sure there is this much of it. Returns true if anything was built: at most one part a call. */
  grow(to: number) {
    let any = false
    while (this.length < to) { this.build(); any = true; if (this.parts.length > 1 && this.length > ENDLESS.ahead) break }
    return any
  }

  /** Forget what is far behind. */
  drop(before: number) {
    while (this.parts.length > 2 && this.parts[0].to < before) {
      const p = this.parts.shift()!, gone = new Set(p.solids)
      this.parts[0].kin = this.parts[0].kin.filter((k) => k !== p)
      this.solids = this.solids.filter((s) => !gone.has(s)); this.zips = this.zips.filter((z) => !p.zips.includes(z)); this.pads = this.pads.filter((k) => !p.pads.includes(k))
    }
  }

  private build() {
    const p = new Part(this.count++), from = this.length
    p.from = from
    if (!p.n) {
      this.gates.push({ x: 0, y: 0, z: 4, yaw: 0, w: 14, low: -Infinity, name: 'Endless' })
      const s = p.section(0, 0, 0, 0)
      s.roof(-7, 7, -9, 34, 0); s.box(-7, 7, 17, 17.8, 0, 1, 'red')
      s.go(0, 14.9, 'hop')
      this.move(s, { f: 34, y: 0 })
    }
    let made = 0
    while (made < ENDLESS.part) {
      const at = this.cur, hard = Math.min(1, (from + made) / ENDLESS.hard)
      const s = p.section(at.x, at.y, at.z, (at.yaw * 180) / Math.PI), end = this.piece(s, hard)
      made += end.f
      this.move(s, end)
      // on a short roof the corners of a turned one would stick out into the last gap
      if (end.long! > 24 && this.rnd() < 0.7) made += this.turn(p)
    }
    dressing(p, () => this.rnd())
    const old = this.parts[this.parts.length - 1]
    if (old) { old.kin.push(p); p.kin.push(old) }
    for (const s of p.solids) { s.id = this.made++; this.solids.push(s) }
    this.zips.push(...p.zips); this.pads.push(...p.pads)
    for (const k of p.route) {
      const b = this.route[this.route.length - 1] ?? this.start
      this.length += Math.hypot(k.x - b.x, k.z - b.z); this.route.push(k); this.miles.push(this.length)
    }
    if (old) p.route.unshift(old.route[old.route.length - 1])
    p.start = { ...p.route[0], yaw: 0 }; p.short = []
    p.to = this.length; this.parts.push(p)
  }

  private move(s: Section, e: End) { this.cur = { ...s.at(0, e.f), y: this.cur.y + e.y, yaw: s.yaw } }

  /** Swing the way round on a wide patch of roof. It never doubles back, so it can never cross itself. */
  private turn(p: Part) {
    const c = this.cur, most = (50 * Math.PI) / 180, side = c.yaw > 0.5 ? -1 : c.yaw < -0.5 ? 1 : this.rnd() < 0.5 ? -1 : 1
    const yaw = Math.max(-most, Math.min(most, c.yaw + side * this.span(0.3, 0.75))), back = 6
    const x = c.x + Math.sin(c.yaw) * back, z = c.z + Math.cos(c.yaw) * back
    const s = p.section(x, c.y, z, (yaw * 180) / Math.PI)
    s.roof(-7, 7, -6, 20, -0.08) // a hair lower, so the two roofs meet at a small lip
    s.go(0, 1); s.go(0, 9)
    this.cur = { ...s.at(0, 20), y: c.y - 0.08, yaw }
    return 14
  }

  private piece(s: Section, hard: number): End {
    const high = this.cur.y, r = () => this.rnd()
    // what may come next, and how likely: up when low, down when high, and nothing twice running
    const up = high < -8 ? 3 : high > 12 ? 0 : 1, down = high > 12 ? 3 : high < -8 ? 0 : 1
    const bag: [string, number][] = [['leap', 2.2], ['ledge', 1.1 * up], ['spring', 1 * up], ['climb', 0.9 * up], ['drop', 0.9 * down], ['wall', 1.3], ['cable', 0.8 * down], ['glass', 0.7 * down], ['walls', hard > 0.25 ? 1.1 : 0]]
    const open = bag.filter(([k]) => !this.last.includes(k))
    let t = r() * open.reduce((a, b) => a + b[1], 0), kind = open[0][0]
    for (const [k, w] of open) { if ((t -= w) <= 0) { kind = k; break } }
    this.last = kind === 'leap' ? ['leap'] : [this.last[this.last.length - 1] === 'leap' ? '' : this.last[this.last.length - 1] ?? '', kind]
    const side = r() < 0.5 ? -1 : 1

    switch (kind) {
      case 'ledge': { const g = this.span(3.8, 4.4 + 0.5 * hard), y = this.span(1.8, 2.6); s.go(0, -0.7, 'jump'); s.box(-1.6, 1.6, g - 0.06, g + 0.1, y - 3, y - 0.1, 'red'); return this.roof(s, g, y, 13, hard) }
      case 'spring': { const g = this.span(2.6, 4), y = this.span(3.4, 4.6); s.pad(0, -3.2, 0, 4); s.go(0, -3.7, 'jump'); return this.roof(s, g, y, 17, hard) }
      case 'climb': { s.box(-1.4, 1.4, -0.06, 0.1, 0, 4.3, 'red'); s.go(0, -1.4, 'jump'); return this.roof(s, 0, 4.4, 11, hard) }
      case 'drop': { const g = this.span(4, 5.5), y = -this.span(5, 7.5); s.go(0, -0.7, 'jump'); s.go(0, g + 5.5, 'roll', y); return this.roof(s, g, y, 21, hard, 9) }
      case 'wall': {
        const g = this.span(12.5, 14.5), a = side > 0 ? 2.6 : -3.4
        s.box(a, a + 0.8, -2, g + 1, -7, 7.1, 'red')
        s.go(1 * side, -1, 'jump'); s.go(2.3 * side, 5, 'run', 0.6); s.go(2 * side, g - 1.6, 'jump', 0.6)
        return this.roof(s, g, -0.4, 19, hard)
      }
      case 'walls': {
        const b = (k: number, f0: number, f1: number) => s.box(k > 0 ? 2.4 : -3.2, k > 0 ? 3.2 : -2.4, f0, f1, -11, 7, 'red')
        b(-side, -0.5, 14); b(side, 11, 26)
        s.go(-0.8 * side, -0.8, 'jump'); s.go(-2.1 * side, 5, 'run', 1); s.go(-2 * side, 11.2, 'jump', 1); s.go(2.1 * side, 18.5, 'run', 1); s.go(1.8 * side, 23.6, 'jump', 1)
        return this.roof(s, 25, 0, 22, hard)
      }
      case 'cable': {
        const l = this.span(34, 54), end = 3.3 - 0.156 * (l + 6), y = end - 3.4
        const post = (f: number, y0: number, y1: number) => { for (const k of [-1, 1]) s.box(k * 2.35 - 0.15, k * 2.35 + 0.15, f, f + 0.3, y0, y1, 'duct'); s.box(-2.5, 2.5, f, f + 0.3, y1 - 0.3, y1, 'duct') }
        s.zip(0, -6, 3.3, 0, l, end); post(-6.2, 0, 3.6); post(l + 0.3, y, end + 0.3)
        s.go(0, -2.4, 'jump'); s.go(0, l - 1, 'run', y)
        return this.roof(s, l - 7, y, 26, hard, 12)
      }
      case 'glass': {
        s.box(-5, 5, 0, 26, -46, -5, 'slope', -10)
        s.go(0, -1, 'slide'); s.go(0, 25, 'jump', -10)
        return this.roof(s, 34.2, -13, 20, hard)
      }
      default: { const g = this.span(4, 5 + hard), y = this.span(-2.4, g > 5.3 ? 0 : 0.8); s.go(0, -0.7, 'jump'); return this.roof(s, g, y, 17, hard) }
    }
  }

  /** The roof you land on. `clear`: how much of it is left free, for the fastest landing. */
  private roof(s: Section, f0: number, y: number, clear: number, hard: number, land = 4): End {
    const wide = 7.5 - 2.6 * hard, a = this.span(wide - 1.5, wide), b = this.span(wide - 1.5, wide)
    s.go(0, f0 + land, 'run', y)
    let f = f0 + clear
    const n = Math.floor(this.rnd() * (1.5 + 1.4 * hard))
    for (let i = 0; i < n; i++) {
      if (this.rnd() < 0.55) {
        const h = this.span(0.8, 1.2), d = this.span(0.6, 1.8)
        s.go(0, f - 2.1, 'hop', y); s.box(-a, b, f, f + d, y, y + h, 'red'); f += d + 11
      } else {
        s.go(0, f - 2.4, 'slide', y); s.box(-a, b, f, f + 1.5, y + 1.15, y + 2.6, 'red')
        for (const [x0, x1] of [[-a + 0.1, -a + 1.6], [b - 1.6, b - 0.1]]) s.box(x0, x1, f - 0.2, f + 1.7, y, y + 2.7)
        s.go(0, f + 4, 'run', y); f += 13.5
      }
    }
    if (!n) f += this.span(0, 5)
    s.roof(-a, b, f0, f, y)
    return { f, y, long: f - f0 }
  }
}

/** Plant along the sides of the roofs, well clear of the way. */
function dressing(p: Part, rnd: () => number) {
  for (const s of p.solids.filter((o) => o.look === 'tower')) for (let i = 0; i < 5; i++) {
    const k = rnd(), [a, b, h] = k < 0.4 ? [1.2, 1.3, 1.1] : k < 0.65 ? [0.7, 0.7, 1.9] : k < 0.85 ? [1.2, 2.2, 0.7] : [1.5, 2.4, 2.3], r = Math.hypot(a, b) / 2
    const lx = (rnd() < 0.5 ? -1 : 1) * (s.hx - a / 2 - 0.2), lz = (rnd() * 2 - 1) * (s.hz - 1.6), x = s.x + lx * s.c + lz * s.s, z = s.z - lx * s.s + lz * s.c, top = s.y + s.h
    let d = Infinity
    for (let j = 1; j < p.route.length; j++) {
      const m = p.route[j - 1], n = p.route[j], dx = n.x - m.x, dz = n.z - m.z, t = Math.max(0, Math.min(1, ((x - m.x) * dx + (z - m.z) * dz) / (dx * dx + dz * dz || 1)))
      d = Math.min(d, Math.hypot(x - m.x - dx * t, z - m.z - dz * t))
    }
    if (d > 2.3 + a / 2 && p.clear(x, z, top + 0.12, top + 3, r + 0.6)) p.add(x, top, z, a, b, h, s.yaw, k > 0.65 && k < 0.85 ? 'glass' : 'prop')
  }
}

/** A run that ends when you do. */
export class Chase extends Run {
  dist = 0
  /** metres between you and the swarm */
  lead: number = SWARM.lead
  private i = 0
  private low = 0
  declare world: Endless

  constructor(seed: number) { super(new Endless(seed), false); this.begin() }
  restart() { super.restart(); this.begin() }
  private begin() { this.dist = 0; this.i = 0; this.lead = SWARM.lead; this.over = ''; this.low = -12 }

  /** The most room there can be, here. */
  get room() { return SWARM.lead + (SWARM.tight - SWARM.lead) * Math.min(1, this.dist / ENDLESS.hard) }

  step(i: Input) {
    if (this.over) { const t = this.time; super.step(i); this.time = t; return } // the score stands; the fall goes on
    super.step(i)
    const p = this.player, was = this.dist
    this.dist = Math.max(this.dist, this.along(p.pos.x, p.pos.z))
    if (this.time > SWARM.start) this.lead -= (SWARM.slow + (SWARM.fast - SWARM.slow) * Math.min(1, this.dist / ENDLESS.hard)) * DT
    this.lead = Math.min(this.room, this.lead + this.dist - was)
    if (p.pos.y < this.low) this.over = 'fall'
    else if (this.lead <= 0) this.over = 'swarm'
  }

  /** How far along the way a spot is. Looks only near where they were. */
  private along(x: number, z: number) {
    const { route, miles, start } = this.world
    let best = Infinity, at = this.dist, k = this.i
    for (let i = Math.max(0, this.i - 1); i < Math.min(route.length, this.i + 5); i++) {
      const a = i ? route[i - 1] : start, b = route[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 1
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t)
      if (d < best - 1e-6) { best = d; k = i; at = miles[i] - Math.sqrt(l) * (1 - t) }
    }
    this.i = k
    this.low = Math.min(...route.slice(Math.max(0, k - 1), k + 3).map((n) => n.y), k ? Infinity : 0) - 11
    return at
  }

  /** Build on ahead and forget what is behind. True if the way got longer. */
  tend() { this.world.drop(this.dist - ENDLESS.behind); return this.world.grow(this.dist + ENDLESS.ahead) }

  /** The spot this far along the way: where the swarm flies. */
  spotAt(d: number, to = { x: 0, y: 0, z: 0 }) {
    const { route, miles, start } = this.world
    let i = this.i
    while (i > 0 && miles[i - 1] > d) i--
    while (i < route.length - 1 && miles[i] < d) i++
    const a = i ? route[i - 1] : start, b = route[i], l = miles[i] - (i ? miles[i - 1] : 0), t = l ? (d - (i ? miles[i - 1] : 0)) / l : 0
    to.x = a.x + (b.x - a.x) * t; to.y = a.y + (b.y - a.y) * Math.max(0, t); to.z = a.z + (b.z - a.z) * t
    return to
  }
}
