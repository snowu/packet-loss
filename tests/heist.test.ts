import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DRONE, DT, HEIST, NIGHTS, RUN } from '../src/sim/config'
import { Heist } from '../src/sim/heist'
import { UPGRADES, type Owned } from '../src/sim/kit'
import { idle } from '../src/sim/player'
import type { Node, V3 } from '../src/sim/world'

const dice = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
type Roofs = Record<string, { r0: number; r1: number; f0: number; f1: number; y: number }>

/** A runner who knows the way but not where the drones are: across each roof round whatever stands on it, and over the streets by the links. */
class Courier {
  bot: Bot | null = null
  plan: Node[] = []
  goal = ''
  stuck = 0
  constructor(public run: Heist, public hard: boolean) {}
  get roofs() { return (this.run.world as unknown as { roofs: Roofs }).roofs }
  roof(p: V3) {
    let best = '', d = Infinity
    for (const [n, o] of Object.entries(this.roofs)) { const e = Math.hypot(Math.max(0, o.r0 - p.x, p.x - o.r1), Math.max(0, o.f0 + p.z, -p.z - o.f1)) + (p.y < o.y - 2 ? 50 : 0); if (e < d) { d = e; best = n } }
    return best
  }
  /** Over one roof, on a one metre grid. */
  walk(a: V3, b: V3): Node[] {
    const w = this.run.world, o = this.roofs[this.roof(b)], y = o.y, key = (x: number, z: number) => `${x},${z}`
    const s = [Math.round(a.x), Math.round(a.z)], e = [Math.round(b.x), Math.round(b.z)], from = new Map([[key(s[0], s[1]), '']]), open = [s]
    while (open.length) {
      const [x, z] = open.shift()!
      if (x === e[0] && z === e[1]) break
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = x + i, v = z + j
        if (from.has(key(u, v)) || u < o.r0 + 0.5 || u > o.r1 - 0.5 || -v < o.f0 + 0.5 || -v > o.f1 - 0.5) continue
        if (!w.clear(u, v, y + 0.1, y + 1.8, 0.75) && !(u === e[0] && v === e[1])) continue
        from.set(key(u, v), key(x, z)); open.push([u, v])
      }
    }
    const cells: V3[] = []
    for (let k = key(e[0], e[1]); k && from.has(k); k = from.get(k)!) { const [x, z] = k.split(',').map(Number); cells.unshift({ x, y, z }) }
    // only the corners
    const out: Node[] = []; let at: V3 = { ...a, y }
    const free = (p: V3, q: V3) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) * 2); for (let i = 0; i <= n; i++) if (!w.clear(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n, y + 0.1, y + 1.8, 0.6)) return false; return true }
    for (let i = 1; i < cells.length; i++) if (!free(at, cells[i])) { at = cells[i - 1]; out.push({ ...at, act: 'run' }) }
    return [...out, { ...b, act: 'run' }]
  }
  /** Lined up before the run-up, as anyone would be. */
  up([a, b]: Node[]): Node[] { return [0.25, 0.5].map((k) => ({ x: a.x + (b.x - a.x) * k, y: a.y, z: a.z + (b.z - a.z) * k, act: 'run' })) }
  route(to: V3, via?: Node[]): Node[] {
    const { links } = this.run.world, here = this.run.player.pos, end = this.roof(via?.[0] ?? to), start = this.roof(here), len = new Map([[start, 0]]), by = new Map<string, (typeof links)[0]>()
    for (let i = 0; i < 25; i++) for (const l of links) { const [a, b] = l.name.split(' '); if (!len.has(a)) continue; const d = len.get(a)! + Math.hypot(l.nodes[0].x - l.nodes[l.nodes.length - 1].x, l.nodes[0].z - l.nodes[l.nodes.length - 1].z) + 10; if (d < (len.get(b) ?? Infinity) - 0.01) { len.set(b, d); by.set(b, l) } }
    const hops: (typeof links)[0][] = []
    for (let r = end; r !== start; r = hops[0].name.split(' ')[0]) hops.unshift(by.get(r)!)
    const out: Node[] = []; let at: V3 = here
    for (const l of hops) { out.push(...this.walk(at, l.nodes[0]), ...this.up(l.nodes), ...l.nodes.slice(1)); at = l.nodes[l.nodes.length - 1] }
    return [...out, ...(via ? [...this.walk(at, via[0]), ...this.up(via), ...via.slice(1)] : this.walk(at, to))]
  }
  step() {
    const r = this.run, w = r.world, o = r.offers.find((q) => q.hard === this.hard)!, goal = r.cargo ? `h${r.cargo.home}` : `p${o.n}`, p = r.player
    const here = this.roofs[this.roof(p.pos)], off = p.pos.x < here.r0 || p.pos.x > here.r1 || -p.pos.z < here.f0 || -p.pos.z > here.f1
    if (goal !== this.goal && (!p.grounded || off) && this.bot && this.bot.n < this.plan.length) { r.step(this.bot.step(p)); return } // finish the crossing first
    if (goal !== this.goal || !this.bot || (this.bot.n >= this.plan.length && p.grounded)) {
      this.goal = goal; const k = w.packets[o.n]
      this.plan = r.cargo ? this.route(w.homes[r.cargo.home]) : this.route(k, k.via)
      this.bot = new Bot(w, this.plan); this.bot.resume(p.pos.x, p.pos.z); this.bot.n = 0
    }
    r.step(this.bot.step(p))
  }
}

function night(seed: number, hard: boolean, blind = false, owned: Owned = {}, tier = 0) {
  const run = new Heist(dice(seed), owned, tier), c = new Courier(run, hard), log = { jobs: [] as number[], left: [] as number[], falls: 0, spots: 0, lost: 0, caught: 0, pings: 0, time: 0, cash: 0, over: '', bad: '' }
  let since = 0, par = 0, left = 0
  for (; log.time < 900 && !run.over; log.time += DT) {
    if (blind) { run.trace = 0; for (const d of run.drones) d.dazzle() }
    c.step(); since += DT
    if (run.cargo) { par = run.cargo.par; left = run.cargo.left }
    if (run.pinged) log.pings++
    for (const d of run.drones) for (const e of d.events.splice(0)) { if (e === 'spot') log.spots++; if (e === 'lost') log.lost++ }
    if (run.took !== null || run.paid || run.caught) { if (run.paid) { log.jobs.push(Math.round(since)); log.left.push(+(left / par).toFixed(2)) } since = 0 }
    if (run.fell || run.caught) { if (run.caught) log.caught++; else { log.falls++; log.bad += ` fell ${c.goal} from ${c.plan[Math.max(0, c.bot!.n - 1)]?.x},${c.plan[Math.max(0, c.bot!.n - 1)]?.z}` } run.respawn(); c.bot = null; since = 0 }
    if (since > 90) { log.bad += ` stuck ${c.goal} @${run.player.pos.x.toFixed(1)},${run.player.pos.y.toFixed(1)},${(-run.player.pos.z).toFixed(1)} n${c.bot?.n}/${c.plan.length} ${JSON.stringify(c.plan.slice(c.bot?.n))}`; break }
    run.player.events.length = 0
  }
  log.cash = run.cash; log.over = run.over
  return log
}
const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
test('with the drones blinded, every night can be finished in good time, whichever packages you take', () => {
  for (const hard of [false, true]) for (const s of seeds) {
    const n = night(s, hard, true)
    if (n.over !== 'done' || n.falls > 1 || n.left.some((l) => l < 0.05)) throw new Error(`${hard} ${s} ${JSON.stringify(n)}`)
  }
}, 60000)

test('the drones do come, and running blindly past them often ends it', () => {
  const all = [false, true].flatMap((h) => seeds.map((s) => night(s, h)))
  const ended = all.filter((n) => n.over === 'caught').length
  expect(all.every((n) => n.over)).toBe(true)
  expect(all.reduce((a, n) => a + n.spots, 0) / all.length).toBeGreaterThan(1.5)
  expect(ended).toBeGreaterThan(2); expect(ended).toBeLessThan(13)
}, 60000)

test('pay: speed and the contract add to it, falls take from it, being caught loses it', () => {
  const run = new Heist(dice(3)), w = run.world, p = run.player, go = (t: V3) => { p.spawn(t.x, t.y, t.z, 0); run.step(idle()) }
  const plain = () => run.offers.find((o) => !o.hard)!
  let o = plain(); go(w.packets[o.n]); expect(run.cargo).toMatchObject({ n: o.n, pay: HEIST.pay })
  run.cargo!.terms = 'clean'; run.cargo!.kept = true; run.respawn(); expect(run.cargo).toMatchObject({ falls: 1, kept: false })
  run.cargo!.left = 0; go(w.homes[run.cargo!.home]); expect(run.paid).toEqual({ base: 80, fast: 0, bonus: 0, total: 80 })
  o = plain(); expect(o.pay).toBeGreaterThan(HEIST.pay); go(w.packets[o.n]); run.cargo!.terms = 'unseen'; run.cargo!.kept = true; go(w.homes[run.cargo!.home])
  expect(run.paid!.bonus).toBe(Math.round(o.pay / 2)); expect(run.paid!.fast).toBeGreaterThan(o.pay * 0.4)
  const cash = run.cash
  go(w.packets[plain().n]); run.caught = true; run.respawn(); expect([run.cargo, run.cash, run.strikes, run.over]).toEqual([null, cash, 1, ''])
  run.caught = true; run.respawn(); expect(run.over).toBe('caught')
  run.restart(); expect([run.cash, run.strikes, run.over, run.drones.length]).toEqual([0, 0, '', NIGHTS[0].drones])
})

test('more drones come as the night goes on, never close by', () => {
  const run = new Heist(dice(5)), w = run.world, p = run.player, seen: number[] = []
  while (!run.over) {
    for (const t of [w.packets[run.offers[0].n], null]) { const q = t ?? w.homes[run.cargo!.home], had = run.drones.length; p.spawn(q.x, q.y, q.z, 0); run.step(idle()); for (const d of run.drones.slice(had)) expect(Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z)).toBeGreaterThan(30) }
    seen.push(run.drones.length)
  }
  expect([run.over, run.jobs, seen]).toEqual(['done', 6, [2, 3, 3, 4, 4, 4]])
})

test('with every upgrade the same runners get away far more often, and no way across stops working', () => {
  const all = Object.fromEntries(UPGRADES.map((u) => [u.id, u.levels.length])) as Owned
  const nights = [false, true].flatMap((h) => seeds.slice(0, 5).map((s) => night(s, h, false, all)))
  expect(nights.filter((n) => n.over === 'caught').length).toBeLessThan(3)
  for (const n of nights) if (n.falls > 2 || !n.over) throw new Error(JSON.stringify(n))
}, 60000)

test('each night asks more than the last and pays more, and a sprint always outruns the drones', () => {
  const runs = NIGHTS.map((_, i) => { // the same dice, delivered by hand
    const run = new Heist(dice(11), {}, i), w = run.world, p = run.player, trips: number[] = [], start = run.drones.length
    while (!run.over) {
      const k = w.packets[run.offers[0].n]; p.spawn(k.x, k.y, k.z, 0); run.step(idle())
      const h = w.homes[run.cargo!.home]; trips.push(Math.hypot(h.x - k.x, h.z - k.z)); run.cargo!.left = 0; run.cargo!.kept = false
      p.spawn(h.x, h.y, h.z, 0); run.step(idle())
    }
    return { start, most: run.drones.length, jobs: run.jobs, cash: run.cash, short: Math.min(...trips) }
  })
  expect(runs.map((r) => r.start)).toEqual([2, 3, 4, 5]); expect(runs.map((r) => r.most)).toEqual([4, 5, 6, 6]); expect(runs.map((r) => r.jobs)).toEqual([6, 6, 7, 8])
  runs.forEach((r, i) => { expect(r.short).toBeGreaterThan(NIGHTS[i].trip); if (i) expect(r.cash).toBeGreaterThan(runs[i - 1].cash * 1.15) })
  expect(DRONE.speed).toBeLessThan(RUN.top * 0.8)
})

test('the last night, with every upgrade, is no walkover and no wall', () => {
  const all = Object.fromEntries(UPGRADES.map((u) => [u.id, u.levels.length])) as Owned
  const ended = [false, true].flatMap((h) => seeds.slice(0, 5).map((s) => night(s, h, false, all, 3))).filter((n) => n.over === 'caught').length
  expect(ended).toBeGreaterThan(0); expect(ended).toBeLessThan(9)
}, 60000)
