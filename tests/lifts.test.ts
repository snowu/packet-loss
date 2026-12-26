import { expect, test } from 'vitest'
import { BLOCKS, Plan } from '../src/sim/blocks'
import { DT } from '../src/sim/config'
import { idle, Player } from '../src/sim/player'
import { World } from '../src/sim/world'
import { cross } from './city.test'

const KINDS = ['chimney', 'hoist', 'blower', 'springs'] as const
const foot = (k: typeof KINDS[number]) => { const w = new World(), p = new Plan(w, 'x', 0, 0, 0, 0); p.box(-10, 10, -30, 0, -60, 0, 'tower'); p.box(-10, 10, 0, 30, -60, 10.6, 'tower'); p.rise(k, 'a', 'b'); return w }

test('every way up takes you up, and off its line or a little early or late too', () => {
  for (const k of KINDS) for (const off of [-1.2, 0, 1.2]) for (const early of [-0.08, 0, 0.08]) {
    const w = foot(k), r = cross(w, w.links[0].nodes.map((n) => ({ ...n, x: n.x + off })), early)
    expect(r.bad, `${k} ${off} ${early}: ${r.log.join('; ')}`).toBe(false)
  }
})

test('a lift is quicker than the chimney', () => {
  const t = Object.fromEntries(KINDS.map((k) => { const w = foot(k); return [k, cross(w, w.links[0].nodes).t] }))
  for (const k of ['hoist', 'blower', 'springs']) expect(t[k]).toBeLessThan(t.chimney - 1)
})

test('a fan carries you evenly, holds you if you let go, and catches a fall', () => {
  const w = foot('blower'), f = w.fans[0], p = new Player(w)
  p.spawn(f.x, f.y, f.z, 0)
  let last = 0
  for (let t = 0; t < 4; t += DT) { p.step(idle()); expect(Math.abs(p.vel.y - last)).toBeLessThan(4.6); last = p.vel.y }
  expect(p.pos.y).toBeGreaterThan(f.top - 1); expect(p.pos.y).toBeLessThan(f.top + 0.5)
  p.spawn(f.x, f.y + 40, f.z, 0); p.mode = 'air'; p.events.length = 0
  for (let t = 0; t < 4; t += DT) p.step(idle())
  expect(p.events.map((e) => e.type)).not.toContain('hard')
})

test('no kind of way up has taken over the city', () => {
  const w = new World(); for (const b of BLOCKS) b.make(new Plan(w, 'x', 0, 0, 0, 0))
  const n = { hoist: w.zips.filter((z) => z.dir.y > 0.2).length, fan: w.fans.length, chimney: w.links.filter((l) => l.nodes.some((k) => k.act === 'again')).length }
  console.log(n); for (const k of Object.values(n)) expect(k).toBeGreaterThan(8)
  expect(n.chimney).toBeLessThan(n.hoist + n.fan)
})
