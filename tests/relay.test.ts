import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { Guide } from '../src/sim/guide'
import { MEDALS } from '../src/sim/medals'
import { relay } from '../src/sim/relay'
import { Run } from '../src/sim/run'
import { presses } from './lab'

/** From one checkpoint to the next, set back there as after a fall. */
function leg(from: number, by = 0, way: 'route' | 'short' = 'route') {
  const w = relay(), run = new Run(w, true), b = new Bot(w, w[way]), g = w.gates[from]
  run.gate = from; run.player.spawn(g.x, g.y, g.z, g.yaw, from ? 6 : 0); b.early = by
  if (from) b.resume(g.x, g.z)
  for (let t = 0; t < 14 && run.gate === from; t += DT) {
    run.step(b.step(run.player))
    if (run.fell || run.player.events.splice(0).some((e) => e.type === 'hard' || e.type === 'bonk')) return { ok: false, time: t }
  }
  return { ok: run.gate > from, time: run.time }
}
const legs = relay().gates.slice(1).map((g, i) => ({ name: g.name, i }))

test('every leg can be made from its own checkpoint, by a hand a little off, and is short', () => {
  for (const by of [-0.04, 0, 0.04]) for (const way of ['route', 'short'] as const) expect(legs.filter((l) => !leg(l.i, by, way).ok).map((l) => l.name), `${way} ${by}`).toEqual([])
  for (const l of legs) expect(leg(l.i).time, l.name).toBeLessThan(8.5)
})

test('no press leaves less than a fifth of a second, and several leave no more than a third', { timeout: 60000 }, () => {
  const all = presses(relay(), relay().route), rooms = all.map((q) => q.soon + q.late)
  expect(all.length).toBeGreaterThan(20)
  for (const q of [...all, ...presses(relay(), relay().short)]) expect(q.soon + q.late + 2 * DT, `${q.act} at ${q.f}`).toBeGreaterThan(0.2)
  expect(rooms.filter((r) => r < 0.36).length).toBeGreaterThanOrEqual(5)
})

test('off the first wall is quicker than round the corners', () => {
  const at = relay().gates.findIndex((g) => g.name === 'The corners') - 1
  expect(leg(at).time - leg(at, 0, 'short').time).toBeGreaterThan(0.3)
})

test('its medals can be had', () => {
  const run = new Run(relay(), true), b = new Bot(run.world)
  while (!run.done && run.time < 90) run.step(b.step(run.player))
  expect(run.falls).toBe(0); expect(run.time).toBeLessThan(MEDALS.six[0] - 2); expect(run.time).toBeGreaterThan(MEDALS.six[0] - 6)
})

test('on a phone, with the automatic look, a hurried or a slow thumb still gets through', () => {
  for (const by of [-0.03, 0, 0.03]) {
    const w = relay(), run = new Run(w, true), b = new Bot(w), g = new Guide(w); b.led = true; b.early = by
    for (let f = 0; f < 70 / DT && !run.done && !run.fell; f++) { if (f % 2 === 0) g.update(run.player, DT * 2, 0, 0, { x: 0, y: 1 }); run.step(b.step(run.player)); run.player.events.length = 0 }
    expect(run.done, `${by}, at node ${b.n}`).toBe(true)
  }
})
