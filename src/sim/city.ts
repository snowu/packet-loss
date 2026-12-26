// Free run: a city with no edge to it, new every time. It is made of the blocks in `blocks.ts`, turned, mirrored and set at
// different heights, with a way over every avenue. What stands where follows from the seed alone, so going back finds it as you left it.
import { AVENUE, BLOCKS, CROSSINGS, HALF, PITCH, Plan, SIDES, type Block } from './blocks'
import { DT, RACE } from './config'
import { Drone } from './drone'
import { home, lay, won, type Race } from './race'
import type { Input } from './player'
import { Run } from './run'
import { World, type Solid } from './world'

/** How much there is round you: what is known, and what is forgotten. In metres, to the middle of a block. */
export const REACH = { known: 320, gone: 400 }
const GRID = 30, NEAR = 22, KINDS: Block['at'][] = ['old', 'core', 'works']
export const QUARTERS = { old: 'Old town', core: 'The core', works: 'The works side' }

/** One block, and the ways out of it to the north and the east. */
export class Cell extends World {
  block!: Block
  ground = 0
  /** all that stands here, and what the neighbours have close by */
  kin: Solid[] | null = null
  round: { x: number; y: number; z: number }[] = []
  constructor(private city: City, public i: number, public j: number) { super() }
  get key() { return `${this.i},${this.j}` }
  get n() { return (((this.i * 131 + this.j) % 9973) + 9973) % 9973 }
  get x() { return this.i * PITCH }
  get z() { return -this.j * PITCH }
  /** Everything next door is known, so it can be drawn. */
  get settled() { return this.city.about(this).length === 8 }
  override get all() {
    if (!this.kin) { const m = HALF + AVENUE + 6; this.kin = [...this.solids, ...this.city.about(this).flatMap((c) => c.solids.filter((s) => Math.abs(s.x - this.x) - s.r < m && Math.abs(s.z - this.z) - s.r < m))] }
    return this.kin
  }
}

export interface Bulk { x: number; z: number; hx: number; hz: number; yaw: number; top: number }
const BULKS = new Map<string, { list: Bulk[]; free: [number, number, number][] }>(), OUT = 34.2, WIDE = 6.6

export class City extends World {
  cells = new Map<string, Cell>()
  private index = new Map<number, Solid[]>()
  private held = new Map<string, { packets: number[]; home: number }>()
  private wave: number[]
  private known = new Map<number, Block>()

  constructor(public seed: number) {
    super()
    this.wave = [0, 1, 2, 3].map((k) => this.dice(k, 77, 5) * Math.PI * 2)
    this.start = { x: 0, y: this.level(0, 0), z: 30, yaw: 0 }
    this.gates.push({ ...this.start, w: 4, low: -100, name: '' })
    while (this.grow(this.start.x, this.start.z));
  }

  /** The same number every time for the same place and question. */
  dice(i: number, j: number, q: number) {
    let h = (this.seed ^ Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(q, 2147483647 - 58)) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 1597334677)
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296
  }

  /** How high the ground of a block is. Whole parts of town rise and fall in long waves, and on top of that every other block stands
   *  a storey or two over the ones beside it: up to 9 m, so that hardly any avenue is only a jump. */
  level(i: number, j: number) {
    const [a, b, c] = this.wave, wave = Math.round(2.4 * Math.sin(0.2 * i + a) + 2.4 * Math.sin(0.2 * j + b) + 0.9 * Math.sin(0.25 * (i + j) + c)), r = this.dice(i, j, 11)
    return 3 * (wave + ((i + j) & 1 ? (r < 0.25 ? 1 : 2) : r < 0.75 ? 0 : 1))
  }
  /** Which part of town a block is in. */
  quarter(i: number, j: number) {
    const [a, b, , d] = this.wave, v = Math.sin(0.55 * i + d) + Math.sin(0.6 * j + a) + 0.7 * Math.sin(0.4 * (i - j) + b)
    return KINDS[v < -0.55 ? 0 : v < 0.55 ? 1 : 2]
  }
  /** What stands on a block. Never the same as any of the eight round it: every second one is settled first, and the rest work round those. */
  what(i: number, j: number): Block {
    const key = i * 100003 + j; let b = this.known.get(key)
    if (!b) { if (this.known.size > 6000) this.known.clear(); this.known.set(key, b = this.pick(i, j)) }
    return b
  }
  private pick(i: number, j: number): Block {
    if (!i && !j) return BLOCKS[0]
    const turn = (a: number, b: number) => (a & 1) === (b & 1) ? (a & 1) : 2 + (b & 1), mine = turn(i, j), taken = new Set<Block>()
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && (turn(i + a, j + b) < mine || (i + a === 0 && j + b === 0))) taken.add(this.what(i + a, j + b))
    const free = BLOCKS.filter((k) => !taken.has(k)), home = free.filter((k) => k.at === this.quarter(i, j)), from = home.length && this.dice(i, j, 1) < 0.75 ? home : free
    return from[Math.floor(this.dice(i, j, 2) * from.length)]
  }

  /** The tower at the north east corner of a block, if there is one. */
  tall(i: number, j: number) {
    if (this.dice(i, j, 7) > 0.4) return null
    return { x: i * PITCH + PITCH / 2, z: -j * PITCH - PITCH / 2, w: this.quarter(i, j) === 'works' ? 4.4 : 7 + 3 * this.dice(i, j, 8), top: this.level(i, j) + 22 + 52 * this.dice(i, j, 9) ** 1.5 }
  }

  /** What stands on the outer corners of a block, where no way goes and nothing lies: this is what gives the town its outline. */
  tops(i: number, j: number) {
    const at = this.quarter(i, j), y = this.level(i, j)
    return this.shape(i, j).free.flatMap(([a, b, base], k) => { const r = this.dice(i, j, 60 + k), on = this.dice(i, j, 64 + k); return on > 0.75 ? [] : [{ x: a * OUT, z: b * OUT, base: y + base, h: at === 'core' ? 8 + 30 * r * r : at === 'old' ? 4.6 + 6 * r : 5 + 13 * r * r, at }] })
  }
  /** The bulk of a block, the way it will stand, to draw it by from far off. */
  bulk(i: number, j: number) { return this.shape(i, j).list }
  private shape(i: number, j: number) {
    const b = this.what(i, j), turn = Math.floor(this.dice(i, j, 3) * 4), m = this.dice(i, j, 4) < 0.5 ? 1 : -1, key = `${b.name} ${turn} ${m}`
    let list = BULKS.get(key)
    if (!list) {
      const w = new World(); const plan = new Plan(w, 'x', 0, 0, 0, turn * 90, m); b.make(plan)
      const free: [number, number, number][] = [], p = plan, roofs = [...p.open].map((n) => { const o = p.roofs.get(n)!, c = p.node([(o.r0 + o.r1) / 2, (o.f0 + o.f1) / 2, o.y]); return c })
      for (const o of roofs) {
        const a = Math.sign(o.x), c = Math.sign(o.z), by = (x: number, z: number, m: number) => Math.max(Math.abs(x - a * OUT), Math.abs(z - c * OUT)) < WIDE / 2 + m
        if (p.spots.some((s) => by(s.x, s.z, 1.5)) || p.rings.some((s) => by(s.x, s.z, 4)) || w.links.some((l) => l.nodes.some((n) => by(n.x, n.z, 0.8)))) continue
        if (w.zips.some((z) => [0, 0.25, 0.5, 0.75, 1].some((k) => by(z.a.x + (z.b.x - z.a.x) * k, z.a.z + (z.b.z - z.a.z) * k, 4))) || w.pads.some((s) => by(s.x, s.z, 3)) || w.fans.some((s) => by(s.x, s.z, 4)) || w.solids.some((s) => s.y > o.y - 1 && by(s.x, s.z, s.r))) continue
        free.push([a, c, o.y])
      }
      BULKS.set(key, list = { free, list: w.solids.filter((s) => s.h > 12 && Math.min(s.hx, s.hz) > 2 && !['glass', 'fence', 'duct'].includes(s.look)).map((s) => ({ x: s.x, z: s.z, hx: s.hx, hz: s.hz, yaw: s.yaw, top: s.y + s.h })) })
    }
    return list
  }
  about(c: Cell) {
    const list: Cell[] = []
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { const o = this.cells.get(`${c.i + a},${c.j + b}`); if (o) list.push(o) }
    return list
  }
  at(x: number, z: number) { return this.cells.get(`${Math.round(x / PITCH)},${Math.round(-z / PITCH)}`) }

  /** Put up the nearest block that is missing round here, and forget what is far behind. True if there was one. */
  grow(x: number, z: number) {
    let best: [number, number] | null = null, d = REACH.known
    const ci = Math.round(x / PITCH), cj = Math.round(-z / PITCH), n = Math.ceil(REACH.known / PITCH) + 1
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const far = Math.hypot(i * PITCH - x, -j * PITCH - z)
      if (far < d && !this.cells.has(`${i},${j}`)) { d = far; best = [i, j] }
    }
    for (const c of this.cells.values()) if (Math.hypot(c.x - x, c.z - z) > REACH.gone) { this.drop(c); break }
    if (best) this.put(...best)
    return !!best
  }

  private put(i: number, j: number) {
    const c = new Cell(this, i, j), say = (q: number) => this.dice(i, j, q), turn = Math.floor(say(3) * 4), m = say(4) < 0.5 ? 1 : -1
    c.block = this.what(i, j); c.ground = this.level(i, j)
    const p = new Plan(c, c.key, c.x, c.ground, c.z, turn * 90, m)
    c.block.make(p)
    // something to carry, and here and there somewhere to take it
    const lay = p.spots.map((s, k) => ({ s, k: this.dice(i, j, 20 + k) })).sort((a, b) => a.k - b.k).map((o) => o.s).slice(0, i || j ? 2 : 3)
    const ring = say(5) < 0.4 || (!i && !j) ? p.rings[0] : undefined
    c.packets = lay; if (ring) c.homes = [{ ...ring, r: 2 }]
    this.links = []
    for (const [side, a, b] of [[0, 0, 1], [3, 1, 0]] as const) this.cross(c, side, i + a, j + b)
    for (const t of this.tops(i, j)) {
      c.add(t.x + c.x, -60, t.z + c.z, WIDE, WIDE, 60 + t.base + t.h, 0, 'tower')
      if (t.at === 'old') for (const e of [-1, 1]) c.add(t.x + c.x, t.base + t.h - 0.1, t.z + c.z + e * WIDE / 4, WIDE + 0.5, WIDE / 2, 1.5, 0, 'tiles', -e * 2.8) // a steep hat
    }
    // where two avenues meet, sometimes a tall one: something to steer by
    const tall = this.tall(i, j); if (tall) c.add(tall.x, -60, tall.z, tall.w, tall.w, 60 + tall.top, 0, 'tower')
    const corners = ['nw', 'sw', 'se', 'ne'].map((n) => { const o = p.roofs.get(n)!; return p.node([(o.r0 + o.r1) / 2, (o.f0 + o.f1) / 2, Math.max(0, o.y) + 6.4]) })
    if (say(10) < 0.4 && Math.max(Math.abs(i), Math.abs(j)) > 1) c.round = corners

    for (const s of c.solids) { s.id = this.made++; this.each(s, (k) => { const l = this.index.get(k); if (l) l.push(s); else this.index.set(k, [s]) }) }
    this.cells.set(c.key, c); for (const o of this.about(c)) o.kin = null
    const had = this.held.get(c.key)
    if (!had) { this.held.set(c.key, { packets: lay.map((s) => this.packets.push(s) - 1), home: ring ? this.homes.push(c.homes[0]) - 1 : -1 }) }
    this.gather()
  }

  /** The way over an avenue, laid from whichever side is lower. */
  private cross(c: Cell, side: number, i: number, j: number) {
    const from = c.ground, to = this.level(i, j), up = Math.abs(to - from), low = from <= to, name = (a: number, b: number, world: number) => {
      const turn = Math.floor(this.dice(a, b, 3) * 4), m = this.dice(a, b, 4) < 0.5 ? 1 : -1
      return `${a},${b}:${SIDES[(((world - turn) * m) % 4 + 4) % 4]}`
    }
    const here = name(c.i, c.j, side), there = name(i, j, (side + 2) % 4), q = side ? 40 : 30, dx = i - c.i, dj = j - c.j
    const p = new Plan(c, '', c.x + dx * PITCH / 2, Math.min(from, to), c.z - dj * PITCH / 2, side * 90 + (low ? 0 : 180), 1)
    const main = CROSSINGS.filter((k) => k.main && k.up.includes(up)), more = CROSSINGS.filter((k) => !k.main && k.up.includes(up)), s = this.dice(c.i, c.j, q) < 0.5 ? 1 : -1
    main[Math.floor(this.dice(c.i, c.j, q + 1) * main.length)].make(p.from(-4.7 * s, 0, 0), up, low ? here : there, low ? there : here)
    if (more.length && this.dice(c.i, c.j, q + 2) < 0.65) more[Math.floor(this.dice(c.i, c.j, q + 3) * more.length)].make(p.from(5 * s, 0, 0), up, low ? here : there, low ? there : here)
  }

  private drop(c: Cell) {
    this.cells.delete(c.key); const gone = new Set(c.solids)
    const keys = new Set<number>(); for (const s of c.solids) this.each(s, (k) => keys.add(k))
    for (const k of keys) { const l = this.index.get(k)!.filter((s) => !gone.has(s)); if (l.length) this.index.set(k, l); else this.index.delete(k) }
    this.gather()
  }
  private gather() {
    const all = [...this.cells.values()]
    this.solids = all.flatMap((c) => c.solids); this.zips = all.flatMap((c) => c.zips); this.pads = all.flatMap((c) => c.pads); this.fans = all.flatMap((c) => c.fans); this.tips = all.flatMap((c) => c.tips); this.fasts = all.flatMap((c) => c.fasts); this.links = all.flatMap((c) => c.links)
  }

  private each(s: Solid, on: (k: number) => void) {
    const r = s.r + NEAR
    for (let a = Math.floor((s.x - r) / GRID); a <= Math.floor((s.x + r) / GRID); a++) for (let b = Math.floor((s.z - r) / GRID); b <= Math.floor((s.z + r) / GRID); b++) on(a * 100003 + b)
  }
  override close(x: number, z: number) { return this.index.get(Math.floor(x / GRID) * 100003 + Math.floor(z / GRID)) ?? NONE }
}
const NONE: Solid[] = []

/** Out in the city: packets to carry, drones about, and always another block. */
export class Roam extends Run {
  declare world: City
  /** blocks you have stood on */
  been = new Set<string>()
  /** the one you have just come to for the first time: for whoever asks next */
  entered: Cell | null = null
  private rounds: string[] = []
  /** the races found so far, by the block they begin on: null where there is none */
  races = new Map<string, Race | null>()
  private laying = new Map<string, ReturnType<typeof lay>>()
  /** the one you are in: standing in its ring, or on the clock */
  race: Race | null = null
  /** the last one you ran, to run it again */
  last: Race | null = null
  running = false
  clock = 0
  /** what happened to it on this step */
  news: '' | 'ready' | 'go' | 'won' | 'lost' = ''

  constructor(seed: number) { super(new City(seed), false); this.tend() }

  override restart() { super.restart(); this.found?.clear(); this.been?.clear(); this.rounds = []; this.race = this.last = null; this.running = false }

  override step(i: Input) {
    super.step(i); this.news = ''
    const p = this.player, off = (o: { x: number; z: number }) => Math.hypot(o.x - p.pos.x, o.z - p.pos.z)
    const on = (r: Race) => p.grounded && off(r.start) < RACE.ring && Math.abs(p.pos.y - r.start.y) < 1.5
    if (!this.race) { for (const r of this.races?.values() ?? []) if (r && on(r)) { this.race = this.last = r; this.running = false; this.clock = 0; this.news = 'ready'; break } return }
    const r = this.race
    if (!this.running) { if (off(r.start) > RACE.ring) { this.running = true; this.news = 'go' } return }
    this.clock += DT
    if (home(p.pos, r.finish)) { this.news = 'won'; this.race = null; this.running = false }
    else if (this.clock > r.medals[2] * RACE.over || off(r.finish) > Math.hypot(r.start.x - r.finish.x, r.start.z - r.finish.z) + 120) { this.news = 'lost'; this.race = null; this.running = false }
    else if (this.clock > 3 && on(r)) { this.running = false; this.clock = 0; this.news = 'ready' } // back in the ring: from the top
  }
  /** Drones leave you alone while you are on the clock. */
  protected override hunt() { if (this.race) for (const d of this.drones) d.dazzle(); super.hunt() }

  /** Back in the ring of the last race, ready to go. */
  again() {
    const r = this.last; if (!r) return false
    this.player.spawn(r.start.x, r.start.y, r.start.z, r.start.yaw); this.race = r; this.running = false; this.clock = 0; this.news = ''
    for (const d of this.drones) d.dazzle()
    while (this.tend()); return true
  }
  /** Note a time. What it was worth: 0 to 2, or 3 for no medal, and whether it beats your last. */
  score(r: Race, t: number) { const had = r.best, best = !had || t < had; if (best) r.best = t; return { medal: won(r, t), had, best } }

  /** Look for races close by, a little at a time. */
  private scout() {
    const p = this.player.pos, w = this.world
    const far = (o: Cell) => Math.hypot(o.x - p.x, o.z - p.z), end = performance.now() + RACE.budget
    const list = [...w.cells.values()].filter((o) => far(o) < RACE.near && !this.races.has(o.key) && ((!o.i && !o.j) || w.dice(o.i, o.j, 6) < RACE.share)).sort((a, b) => far(a) - far(b))
    for (const o of list) {
      let g = this.laying.get(o.key); if (!g) this.laying.set(o.key, g = lay(w, o))
      for (;;) {
        const r = g.next()
        if (r.done) { this.races.set(o.key, r.value); this.laying.delete(o.key); break }
        if (r.value) break // waiting for more of the city: see to the next one
        if (performance.now() > end) return
      }
      if (performance.now() > end) return
    }
  }

  /** Keep the city round the player. True if a block went up. */
  tend() {
    const p = this.player.pos, w = this.world, grew = w.grow(p.x, p.z), c = w.at(p.x, p.z)
    if (c && this.player.grounded && !this.been.has(c.key)) { this.been.add(c.key); this.entered = c }
    // lost is anything well below the lowest roof about
    let low = Infinity
    for (const s of w.close(p.x, p.z)) if (s.look === 'tower') low = Math.min(low, s.y + s.h)
    if (low < Infinity) w.gates[0].low = low - 7
    // drones keep to their own blocks: let go of those left behind, and wake the ones ahead
    for (let k = this.drones.length - 1; k >= 0; k--) if (this.drones[k].mind === 'patrol' && Math.hypot(this.drones[k].pos.x - p.x, this.drones[k].pos.z - p.z) > 190) { this.drones.splice(k, 1); this.rounds.splice(k, 1) }
    if (this.drones.length < 3 && !this.caught) for (const o of w.cells.values()) {
      const far = Math.hypot(o.x - p.x, o.z - p.z)
      if (o.round.length && far > 70 && far < 170 && !this.rounds.includes(o.key)) { this.drones.push(new Drone(w, o.round)); this.rounds.push(o.key); break }
    }
    if (!grew) this.scout()
    return grew
  }

  protected override release() { super.release(); this.rounds = [] }

  /** The ring closest to here. */
  get ring() {
    const p = this.player.pos; let best = 0, d = Infinity
    this.world.homes.forEach((h, n) => { const k = Math.hypot(h.x - p.x, h.z - p.z); if (k < d) { d = k; best = n } })
    return best
  }
  /** The packet closest to here that is still out. */
  get next() {
    const p = this.player.pos; let best = -1, d = Infinity
    this.world.packets.forEach((h, n) => { const k = Math.hypot(h.x - p.x, h.z - p.z); if (k < d && !this.found.has(n) && !this.bag.includes(n)) { d = k; best = n } })
    return best
  }
  override respawn() { if (this.caught) this.home = this.ring; super.respawn(); this.tend() }
}
