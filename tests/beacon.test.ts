import { expect, test } from 'vitest'
import { beacon } from '../src/sim/beacon'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { Guide } from '../src/sim/guide'
import { MEDALS } from '../src/sim/medals'
import { Run } from '../src/sim/run'
import { presses } from './lab'

function go(way: 'route' | 'short', by = 0, led = false) {
  const w = beacon(), run = new Run(w, true), b = new Bot(w, w[way]), g = new Guide(w), bad: string[] = []
  b.early = by; b.led = led
  for (let f = 0; f < 100 / DT && !run.done && !run.fell; f++) {
    if (led && f % 2 === 0) g.update(run.player, DT * 2, 0, 0, { x: 0, y: 1 })
    run.step(b.step(run.player))
    for (const e of run.player.events.splice(0)) if (e.type === 'hard' || e.type === 'bonk') bad.push(`${e.type} at node ${b.n}`)
  }
  if (!run.done) bad.push(`stopped at node ${b.n}, ${run.player.pos.x.toFixed(1)},${run.player.pos.y.toFixed(1)},${run.player.pos.z.toFixed(1)}`)
  return { run, bad, at: (name: string) => run.splits[w.gates.findIndex((q) => q.name === name) - 1] }
}

for (const [name, way, k, led] of [['round it', 'route', 1, false], ['straight up', 'short', 1, false], ['round it with the automatic look', 'route', 0.75, true]] as const) for (const by of [-0.04, 0, 0.04])
  test(`${name}, pressing ${by} s early`, () => { expect(go(way, by * k, led).bad).toEqual([]) })

test('every quick way is far quicker than going round, and they join up', () => {
  const a = go('route'), b = go('short'), gain = (from: string, to: string) => a.at(to) - a.at(from) - b.at(to) + b.at(from)
  expect(gain('The canyon', 'The frame')).toBeGreaterThan(10)
  expect(gain('The frame', 'The pads')).toBeGreaterThan(9)
  expect(gain('The mast', 'The beacon')).toBeGreaterThan(1)
  expect(b.run.time).toBeLessThan(MEDALS.eight[0] - 6)
  expect(a.run.time).toBeGreaterThan(MEDALS.eight[0] + 10); expect(a.run.time).toBeLessThan(MEDALS.eight[1] - 2)
})

test('it can be carried on from every checkpoint', () => {
  beacon().gates.slice(0, -1).forEach((g, n) => {
    const w = beacon(), run = new Run(w, true), b = new Bot(w); run.gate = n; run.player.spawn(g.x, g.y, g.z, g.yaw, n ? 6 : 0); if (n) b.resume(g.x, g.z, g.y)
    for (let t = 0; t < 18 && run.gate === n && !run.fell; t += DT) run.step(b.step(run.player))
    expect(run.gate, g.name).toBeGreaterThan(n)
  })
})

test('no press is a tight one', { timeout: 60000 }, () => {
  for (const way of ['route', 'short'] as const) for (const q of presses(beacon(), beacon()[way])) expect(q.soon + q.late, `${way} ${q.act} at ${q.f}`).toBeGreaterThan(0.25)
})
