import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { Guide } from '../src/sim/guide'
import { MEDALS } from '../src/sim/medals'
import { Run } from '../src/sim/run'
import { spiral } from '../src/sim/spiral'
import { presses } from './lab'

function go(way: 'route' | 'short', by = 0, led = false) {
  const w = spiral(), run = new Run(w, true), b = new Bot(w, w[way]), g = new Guide(w), bad: string[] = []
  b.early = by; b.led = led
  for (let f = 0; f < 80 / DT && !run.done && !run.fell; f++) {
    if (led && f % 2 === 0) g.update(run.player, DT * 2, 0, 0, { x: 0, y: 1 })
    run.step(b.step(run.player))
    for (const e of run.player.events.splice(0)) if (e.type === 'hard' || e.type === 'bonk') bad.push(`${e.type} at node ${b.n}`)
  }
  return { run, bad, at: (name: string) => run.splits[w.gates.findIndex((q) => q.name === name) - 1] }
}

test('a hurried or a slow hand gets up either way, and so does a phone with the automatic look', () => {
  for (const by of [-0.04, 0, 0.04]) for (const r of [go('route', by), go('short', by), go('route', by * 0.75, true)]) { expect(r.bad, `${by}`).toEqual([]); expect(r.run.done).toBe(true) }
})

test('every way straight up is quicker than going round, the first two by far', () => {
  const a = go('route'), b = go('short'), gain = (from: string, to: string) => a.at(to) - (a.at(from) ?? 0) - b.at(to) + (b.at(from) ?? 0)
  expect(a.at('The shaft') - b.at('The shaft')).toBeGreaterThan(6)
  expect(gain('The shaft', 'The gap')).toBeGreaterThan(6)
  expect(gain('The billboard', 'The top')).toBeGreaterThan(3) // the last one goes by the checkpoint at the mast
  expect(b.run.time).toBeLessThan(MEDALS.seven[0] - 4)
  expect(a.run.time).toBeGreaterThan(MEDALS.seven[0]); expect(a.run.time).toBeLessThan(MEDALS.seven[1] - 1) // gold is for going straight up
})

test('a checkpoint counts for all those below it, however you got there', () => {
  const w = spiral(), run = new Run(w, true), n = w.gates.findIndex((g) => g.name === 'The gap'), g = w.gates[n]
  run.player.spawn(g.x + Math.sin(g.yaw), g.y, g.z + Math.cos(g.yaw), g.yaw, 8)
  for (let t = 0; t < 0.5; t += DT) run.step({ ...new Bot(w).step(run.player), jump: false, jumpHit: false })
  expect(run.gate).toBe(n); expect(run.splits.length).toBe(n)
})

test('it can be carried on from every checkpoint', () => {
  spiral().gates.slice(0, -1).forEach((g, n) => {
    const w = spiral(), run = new Run(w, true), b = new Bot(w); run.gate = n; run.player.spawn(g.x, g.y, g.z, g.yaw, n ? 6 : 0); if (n) b.resume(g.x, g.z, g.y)
    for (let t = 0; t < 15 && run.gate === n && !run.fell; t += DT) run.step(b.step(run.player))
    expect(run.gate, g.name).toBeGreaterThan(n)
  })
})

test('no press is a tight one: seeing the way is the hard part', { timeout: 60000 }, () => {
  for (const way of ['route', 'short'] as const) for (const q of presses(spiral(), spiral()[way])) expect(q.soon + q.late, `${way} ${q.act} at ${q.f}`).toBeGreaterThan(0.25)
})
