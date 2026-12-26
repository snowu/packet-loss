import { expect, test } from 'vitest'
import { BLOCKS, CROSSINGS, Plan } from '../src/sim/blocks'
import { Bot } from '../src/sim/bot'
import { City, Roam } from '../src/sim/city'
import { DT } from '../src/sim/config'
import { idle, Player } from '../src/sim/player'
import { World, type Node } from '../src/sim/world'

/** Run one link from a standing start. */
export function cross(w: World, nodes: Node[], early = 0) {
  const p = new Player(w), [a, b] = nodes, log: string[] = [], low = Math.min(...nodes.map((n) => n.y)) - 9
  p.spawn(a.x, a.y, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z)))
  const bot = new Bot(w, nodes); bot.resume(a.x, a.z); bot.n = 1; bot.early = early
  const at = () => `v${p.speed.toFixed(1)} @${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${(-p.pos.z).toFixed(1)}`
  let t = 0
  for (; t < 14 && bot.n < nodes.length; t += DT) {
    p.step(bot.step(p))
    for (const e of p.events.splice(0)) log.push(`${t.toFixed(2)} ${e.type} ${e.n.toFixed(1)} ${at()}`)
    if (p.pos.y < low) { log.push('FELL ' + at()); break }
  }
  if (bot.n < nodes.length) log.push(`STUCK n${bot.n} ${at()}`)
  return { log, bad: log.some((e) => / (hard|bonk) |FELL|STUCK/.test(e)), t }
}
const tries = (w: World, name: string) => w.links.flatMap((l) => [0, 0.06, -0.04].map((early) => ({ ...cross(w, l.nodes, early), id: `${name} ${l.name} (${early})` }))).filter((r) => r.bad).map((r) => `# ${r.id}: ${r.log.join('; ')}`)

for (const m of [1, -1] as const) test(`every way through every block works${m < 0 ? ', mirrored too' : ''}`, () => {
  const bad = BLOCKS.flatMap((b) => { const w = new World(); b.make(new Plan(w, 'x', 0, 0, 0, 0, m)); return tries(w, b.name) })
  if (bad.length) throw new Error('\n' + bad.join('\n'))
})

test('every way over an avenue works, at every height it is for', () => {
  const bad = CROSSINGS.flatMap((c) => c.up.flatMap((up) => ([1, -1] as const).flatMap((m) => {
    const w = new World(), p = new Plan(w, 'x', 0, 0, 0, 0, m)
    p.box(-10, 10, -23, -7.5, -60, 0, 'tower'); p.box(-10, 10, 7.5, 23, -60, up, 'tower'); c.make(p, up, 'lo', 'hi')
    return tries(w, `${c.name} ${up}`)
  })))
  if (bad.length) throw new Error('\n' + bad.join('\n'))
})

test('from any side of a block you can get to any other', () => {
  const cut: string[] = []
  for (const b of BLOCKS) {
    const w = new World(); b.make(new Plan(w, 'x', 0, 0, 0, 0))
    for (const from of ['n', 'w', 's', 'e']) {
      const on = new Set(['x:' + from])
      for (let i = 0; i < 12; i++) for (const l of w.links) { const [a, c] = l.name.split(' '); if (on.has(a)) on.add(c) }
      for (const to of new Set(w.links.flatMap((l) => l.name.split(' ')))) if (!on.has(to)) cut.push(`${b.name}: ${from} to ${to}`)
    }
  }
  expect(cut).toEqual([])
})

const SEEDS = [3, 77, 1234, 98765, 51, 640, 8086, 271828, 2, 15]
test('put together, every way still works, and nothing is cut off', { timeout: 90000 }, () => {
  const bad: string[] = [], met = new Set<string>()
  for (const seed of SEEDS) {
    const w = new City(seed), near = [...w.cells.values()].filter((c) => Math.max(Math.abs(c.i), Math.abs(c.j)) <= 1)
    for (const c of near) {
      met.add(c.block.name)
      if (c.links.some((l) => !l.name)) bad.push('# a nameless way')
      for (const l of c.links) { const r = cross(w, l.nodes); if (r.bad) bad.push(`# ${seed} ${c.block.name} ${l.name}: ${r.log.join('; ')}`) }
      for (const o of w.about(c)) if (o.block === c.block) bad.push(`# ${seed}: two of ${c.block.name} side by side`)
    }
    const names = near.flatMap((c) => c.links), on = new Set(['0,0:s'])
    for (let k = 0; k < 40; k++) for (const l of names) { const [a, b] = l.name.split(' '); if (on.has(a)) on.add(b) }
    for (const c of near) if (!on.has(c.key + ':n')) bad.push(`# ${seed}: no way to ${c.key}`)
  }
  expect(met.size).toBe(BLOCKS.length)
  if (bad.length) throw new Error('\n' + bad.join('\n'))
})

test('the same seed gives the same city, coming back finds it unchanged, and it stays small', () => {
  const look = (w: City) => [...w.cells.values()].filter((c) => Math.abs(c.i) < 2 && Math.abs(c.j) < 2).sort((a, b) => a.n - b.n).map((c) => `${c.key} ${c.block.name} ${c.ground} ${c.solids.length} ${c.solids.reduce((n, s) => n + s.x + s.z * 3 + s.h, 0).toFixed(2)}`)
  const a = new City(5), was = look(a), packets = a.packets.length
  expect(look(new City(5))).toEqual(was); expect(look(new City(6))).not.toEqual(was)
  let most = 0, x = 0
  for (; x < 1200; x += 20) { while (a.grow(x, 0)); most = Math.max(most, a.cells.size, a.close(x, 0).length / 4) }
  expect(look(a)).toEqual([]); expect(most).toBeLessThan(75)
  for (; x >= 0; x -= 20) while (a.grow(x, 0));
  expect(look(a)).toEqual(was); expect(a.packets.length).toBeGreaterThan(packets)
  expect(new Set(a.packets.map((p) => `${p.x} ${p.z}`)).size).toBe(a.packets.length)
})

test('out in it: packets are picked up and handed in, a fall puts you back on a roof, a catch at a ring', () => {
  const r = new Roam(42), p = r.player, w = r.world, still = (n: number) => { for (let k = 0; k < n; k++) r.step(idle()) }
  const go = (o: { x: number; y: number; z: number }) => { p.spawn(o.x, o.y, o.z, 0); r.tend(); still(5) }
  go(w.packets[r.next]); go(w.packets[r.next]); expect(r.bag.length).toBe(2)
  go(w.homes[r.ring]); expect([r.bag.length, r.found.size]).toEqual([0, 2])
  // a long way off, everything still adds up
  for (let k = 0; k < 40; k++) { p.pos.x += 30; r.tend() }
  while (r.tend());
  const c = w.at(p.pos.x, p.pos.z)!, port = { x: c.x, y: c.ground, z: c.z + 30 }
  go(port); still(20); expect(r.been.size).toBeGreaterThan(1)
  p.pos.x = c.x + 45; p.pos.z = c.z + 20; p.pos.y = c.ground + 2 // out over the avenue
  let n = 0; while (!r.fell && n++ < 1200) r.step(idle())
  expect(r.fell).toBe(true); r.respawn(); still(10)
  expect(p.grounded).toBe(true); expect(Math.hypot(p.pos.x - port.x, p.pos.z - port.z)).toBeLessThan(3)
  go(w.packets[r.next]); r.caught = true; r.respawn(); still(10)
  const h = w.homes[r.ring]; expect(r.bag.length).toBe(0); expect(p.grounded).toBe(true); expect(Math.hypot(p.pos.x - h.x, p.pos.z - h.z)).toBeLessThan(3)
  r.restart(); while (r.tend()); expect([r.found.size, w.at(p.pos.x, p.pos.z)!.key]).toEqual([0, '0,0'])
})

test('every packet and ring can be stood at', () => {
  for (const seed of SEEDS) { const w = new City(seed); for (const o of [...w.packets, ...w.homes]) { expect(w.floor(o.x, o.z, o.y + 0.3, 0.1)?.y).toBeCloseTo(o.y, 1); expect(w.clear(o.x, o.z, o.y + 0.4, o.y + 1.8, 0.4), `${seed} ${o.x} ${o.y} ${o.z}`).toBe(true) } }
})
