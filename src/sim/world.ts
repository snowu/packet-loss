// The solid world: boxes that may be turned about the vertical, and may have a sloping top.
export type Look = 'tower' | 'roof' | 'prop' | 'duct' | 'wall' | 'red' | 'slope' | 'glass' | 'fence' | 'tiles'

export interface Solid {
  id: number
  x: number; z: number // centre
  y: number // underside
  h: number // height at the centre
  hx: number; hz: number
  slope: number // rise of the top per metre of local z
  c: number; s: number; yaw: number
  r: number // bounding radius
  look: Look
}
export interface Zip { a: V3; b: V3; dir: V3; len: number }
/** A fan in a roof, blowing up: `top` is as high as your feet get */
export interface Fan { x: number; y: number; z: number; r: number; top: number; yaw: number }
export interface Pad { x: number; y: number; z: number; yaw: number; w: number; d: number }
export interface Gate { x: number; y: number; z: number; yaw: number; w: number; low: number; name: string; round?: boolean }
export interface V3 { x: number; y: number; z: number }
export interface Hit { t: number; nx: number; nz: number; solid: Solid }

/** `kick`: jump at a wall, climb it, turn, and jump off to whatever is behind. `let`: let go of a cable, with a jump.
 * `again`: caught another wall mid-kick, so climb, turn and kick once more. `turn`: from a wall run, turn and kick straight out. */
export type Do = 'run' | 'jump' | 'hop' | 'slide' | 'roll' | 'kick' | 'let' | 'again' | 'turn'
/** A jump that needs speed: how much, and where to start watching for it. */
export interface Fast extends V3 { r: number; speed: number }
export interface Tip { x: number; z: number; y: number; r: number; id: string; keys: string; thumbs: string }
export interface Node { x: number; y: number; z: number; act: Do }

/** `via`: how a bot gets there, where it takes more than walking up to it. */
export interface Packet extends V3 { via?: Node[] }
export interface Home extends V3 { yaw: number; r: number }

export class World {
  solids: Solid[] = []
  made = 0
  zips: Zip[] = []
  pads: Pad[] = []
  fans: Fan[] = []
  gates: Gate[] = []
  route: Node[] = [] // the plain way
  short: Node[] = [] // the way with every shortcut
  /** which of the two `go` is laying out */
  way: 'both' | 'main' | 'short' = 'both'
  /** in a place with no one way through it: every way from roof to roof */
  links: { name: string; nodes: Node[] }[] = []
  /** things to find, and the places to take them to */
  packets: Packet[] = []
  homes: Home[] = []
  tips: Tip[] = []
  fasts: Fast[] = []
  /** the rounds drones fly */
  patrols: V3[][] = []
  start = { x: 0, y: 0, z: 0, yaw: 0 }
  /** nothing below but a drop, and nobody has said how low is lost: a fall is over once there is nothing left to land on */
  open = false
  /** a climb: any checkpoint further on counts, and takes those before it along. How you got there is your business */
  climb = false
  /** how many solids were laid by hand, before `dress` added its plant and vents */
  laid = Infinity

  add(x: number, y: number, z: number, w: number, d: number, h: number, yaw = 0, look: Look = 'prop', rise = 0) {
    const s: Solid = {
      id: this.made++, x, y, z, h, hx: w / 2, hz: d / 2, slope: rise / d,
      c: Math.cos(yaw), s: Math.sin(yaw), yaw, r: Math.hypot(w, d) / 2, look,
    }
    this.solids.push(s)
    return s
  }

  /** Lay things out relative to a spot and a heading: r to the right, f ahead. */
  section(x: number, y: number, z: number, deg: number) {
    const yaw = (deg * Math.PI) / 180
    const at = (r: number, f: number) => ({ x: x + r * Math.cos(yaw) - f * Math.sin(yaw), z: z - r * Math.sin(yaw) - f * Math.cos(yaw) })
    const w = this
    return {
      yaw, at,
      /** a box from f0 to f1 ahead and r0 to r1 across */
      box(r0: number, r1: number, f0: number, f1: number, y0: number, y1: number, look: Look = 'prop', rise = 0) {
        const p = at((r0 + r1) / 2, (f0 + f1) / 2)
        // local +z points backwards, so a positive rise climbs as you go forward
        return w.add(p.x, y + y0, p.z, r1 - r0, f1 - f0, y1 - y0, yaw, look, -rise)
      },
      /** a building, its roof at y1 */
      roof(r0: number, r1: number, f0: number, f1: number, y1: number, look: Look = 'tower') {
        return this.box(r0, r1, f0, f1, -60 - y, y1, look)
      },
      /** a security fence across a roof, with a gate in it to run through, its middle at `mid` */
      fence(r0: number, r1: number, f: number, up: number, mid = 0, wide = 3.2) {
        const a = mid - wide / 2, b = mid + wide / 2
        this.box(r0, a - 0.1, f - 0.06, f + 0.06, up, up + 2.7, 'fence'); this.box(b + 0.1, r1, f - 0.06, f + 0.06, up, up + 2.7, 'fence')
        for (const r of [a, b]) this.box(r - 0.12, r + 0.12, f - 0.12, f + 0.12, up, up + 2.9, 'red')
        this.box(a - 0.12, b + 0.12, f - 0.12, f + 0.12, up + 2.9, up + 3.15, 'red')
      },
      zip(r0: number, f0: number, y0: number, r1: number, f1: number, y1: number) {
        const a = at(r0, f0), b = at(r1, f1)
        const dx = b.x - a.x, dy = y1 - y0, dz = b.z - a.z, len = Math.hypot(dx, dy, dz)
        w.zips.push({ a: { x: a.x, y: y + y0, z: a.z }, b: { x: b.x, y: y + y1, z: b.z }, dir: { x: dx / len, y: dy / len, z: dz / len }, len })
      },
      pad(r: number, f: number, up: number, wide = 2.4, deep = 2) {
        const p = at(r, f)
        w.pads.push({ x: p.x, y: y + up, z: p.z, yaw, w: wide, d: deep })
      },
      fan(r: number, f: number, up: number, half: number, top: number) { w.fans.push({ ...at(r, f), y: y + up, r: half, top: y + top, yaw }) },
      gate(r: number, f: number, up: number, wide: number, low: number, name: string, round = false) {
        const p = at(r, f)
        w.gates.push({ x: p.x, y: y + up, z: p.z, yaw, w: wide, low: y + low, name, round })
      },
      go(r: number, f: number, act: Do = 'run', up = 0) {
        const p = at(r, f)
        const n = { x: p.x, y: y + up, z: p.z, act }
        if (w.way !== 'short') w.route.push(n)
        if (w.way !== 'main') w.short.push(n)
      },
      fast(r: number, f: number, up: number, reach: number, speed: number) { w.fasts.push({ ...at(r, f), y: y + up, r: reach, speed }) },
      tip(r: number, f: number, up: number, reach: number, id: string, keys: string, thumbs: string) {
        w.tips.push({ ...at(r, f), y: y + up, r: reach, id, keys, thumbs })
      },
    }
  }

  /** Everywhere anyone is meant to run, as lines. */
  get ways(): V3[][] { return [[this.start, ...this.route], [this.start, ...this.short], ...this.links.map((l) => l.nodes)].filter((l) => l.length > 1) }

  /** What stands here and right next to it: more than the world itself only for a piece of a larger one. */
  get all() { return this.solids }
  get lines() { return this.ways }
  get cables() { return this.zips }

  /** The fan whose air you are in. */
  draft(p: V3) { return this.fans.find((f) => p.y > f.y - 0.3 && p.y < f.top + 1 && Math.hypot(p.x - f.x, p.z - f.z) < f.r) }

  topAt(s: Solid, x: number, z: number) {
    if (!s.slope) return s.y + s.h
    const lz = Math.max(-s.hz, Math.min(s.hz, (x - s.x) * s.s + (z - s.z) * s.c))
    return s.y + s.h + s.slope * lz
  }

  /** How far a point is outside a solid's footprint (0 inside). */
  outside(s: Solid, x: number, z: number) {
    const dx = x - s.x, dz = z - s.z
    const lx = Math.abs(dx * s.c - dz * s.s) - s.hx, lz = Math.abs(dx * s.s + dz * s.c) - s.hz
    return Math.hypot(Math.max(0, lx), Math.max(0, lz))
  }

  near(s: Solid, x: number, z: number, pad: number) {
    const dx = x - s.x, dz = z - s.z, r = s.r + pad
    return dx * dx + dz * dz < r * r
  }

  /** The highest floor under a round foot, no higher than `limit`. */
  floor(x: number, z: number, limit: number, r: number): { y: number; solid: Solid } | null {
    let y = -Infinity, solid: Solid | null = null
    for (const s of this.close(x, z)) {
      if (!this.near(s, x, z, r)) continue
      const top = this.topAt(s, x, z)
      if (top <= limit && top > y && this.outside(s, x, z) < r) { y = top; solid = s }
    }
    return solid && { y, solid }
  }

  /** What could matter within some 20 metres of here. In a very big place that is a short list. */
  close(_x: number, _z: number) { return this.solids }

  /** Is there anything under someone falling here that they could still come down on? */
  below(p: V3, far: number) {
    return this.solids.some((s) => this.near(s, p.x, p.z, far) && this.outside(s, p.x, p.z) < far && this.topAt(s, p.x, p.z) < p.y + 0.5)
      || this.zips.some((q) => { const t = Math.max(0, Math.min(1, ((p.x - q.a.x) * (q.b.x - q.a.x) + (p.z - q.a.z) * (q.b.z - q.a.z)) / ((q.b.x - q.a.x) ** 2 + (q.b.z - q.a.z) ** 2 || 1))); return Math.min(q.a.y, q.b.y) < p.y + 2.5 && Math.hypot(q.a.x + (q.b.x - q.a.x) * t - p.x, q.a.z + (q.b.z - q.a.z) * t - p.z) < far })
  }

  /** Is a standing column free of solids between two heights? */
  clear(x: number, z: number, y0: number, y1: number, r: number, skip?: Solid) {
    for (const s of this.close(x, z)) {
      if (s === skip || !this.near(s, x, z, r)) continue
      if (s.y < y1 && this.topAt(s, x, z) > y0 && this.outside(s, x, z) < r) return false
    }
    return true
  }

  /** Every wall a flat ray meets at a given height, nearest first. */
  cast(x: number, z: number, dx: number, dz: number, max: number, y0: number, y1 = y0): Hit[] {
    const hits: Hit[] = []
    for (const s of this.close(x, z)) {
      if (!this.near(s, x, z, max) || s.y > y0) continue
      const ox = x - s.x, oz = z - s.z
      const lx = ox * s.c - oz * s.s, lz = ox * s.s + oz * s.c
      const vx = dx * s.c - dz * s.s, vz = dx * s.s + dz * s.c
      let t0 = -Infinity, t1 = Infinity, axis = 0
      for (const a of [0, 1]) {
        const o = a ? lz : lx, v = a ? vz : vx, h = a ? s.hz : s.hx
        if (Math.abs(v) < 1e-9) { if (Math.abs(o) > h) { t0 = Infinity } continue }
        const e0 = (-Math.sign(v) * h - o) / v, e1 = (Math.sign(v) * h - o) / v
        if (e0 > t0) { t0 = e0; axis = a }
        if (e1 < t1) t1 = e1
      }
      if (t0 > t1 || t0 < 0 || t0 > max) continue
      if (this.topAt(s, x + dx * (t0 + 0.05), z + dz * (t0 + 0.05)) < y1) continue
      const nlx = axis ? 0 : -Math.sign(vx), nlz = axis ? -Math.sign(vz) : 0
      hits.push({ t: t0, nx: nlx * s.c + nlz * s.s, nz: -nlx * s.s + nlz * s.c, solid: s })
    }
    return hits.sort((a, b) => a.t - b.t)
  }

  /** How far along the line from a to b the first solid is: 1 if there is none. */
  sight(a: V3, b: V3) {
    let best = 1
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = dx * dx + dz * dz
    for (const s of this.close((a.x + b.x) / 2, (a.z + b.z) / 2)) {
      const ox = a.x - s.x, oz = a.z - s.z, k = flat ? Math.max(0, Math.min(1, -(ox * dx + oz * dz) / flat)) : 0
      if ((ox + dx * k) ** 2 + (oz + dz * k) ** 2 > s.r * s.r) continue
      const lx = ox * s.c - oz * s.s, lz = ox * s.s + oz * s.c, vx = dx * s.c - dz * s.s, vz = dx * s.s + dz * s.c
      let t0 = 0, t1 = best
      // inside a face where out + v t <= 0
      const face = (out: number, v: number) => { if (Math.abs(v) < 1e-9) { if (out > 0) t1 = -1 } else if (v > 0) t1 = Math.min(t1, -out / v); else t0 = Math.max(t0, -out / v) }
      face(lx - s.hx, vx); face(-lx - s.hx, -vx); face(lz - s.hz, vz); face(-lz - s.hz, -vz)
      face(s.y - a.y, -dy); face(a.y - (s.y + s.h + s.slope * lz), dy - s.slope * vz)
      if (t0 < t1) best = t0
    }
    return best
  }

  /** Push a round body out of anything it overlaps. Calls back with each surface normal. */
  resolve(p: V3, y0: number, y1: number, r: number, skip: Solid | null, on: (nx: number, nz: number, s: Solid) => void) {
    for (const s of this.close(p.x, p.z)) {
      if (s === skip || !this.near(s, p.x, p.z, r) || s.y >= y1) continue
      const dx = p.x - s.x, dz = p.z - s.z
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c
      const qx = Math.max(-s.hx, Math.min(s.hx, lx)), qz = Math.max(-s.hz, Math.min(s.hz, lz))
      const top = s.y + s.h + s.slope * qz
      if (top <= y0) continue
      let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), push: number
      if (d >= r) continue
      if (d > 1e-6) { ex /= d; ez /= d; push = r - d } else {
        const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz)
        if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; push = px + r } else { ex = 0; ez = Math.sign(lz) || 1; push = pz + r }
      }
      const nx = ex * s.c + ez * s.s, nz = -ex * s.s + ez * s.c
      p.x += nx * push; p.z += nz * push
      on(nx, nz, s)
    }
  }
}
