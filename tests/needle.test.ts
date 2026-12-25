import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { MEDALS } from '../src/sim/medals'
import { needle } from '../src/sim/needle'
import { Run } from '../src/sim/run'

/** From one checkpoint to the next, set back there as after a fall. `by`: how much too soon to press, for one press or for all of them. */
function leg(from: number, by = 0, only = -1) {
  const w = needle(), run = new Run(w, true), b = new Bot(w), g = w.gates[from], pressed: number[] = []
  run.gate = from; run.player.spawn(g.x, g.y, g.z, g.yaw, from ? 6 : 0)
  if (from) b.resume(g.x, g.z)
  for (let t = 0; t < 14 && run.gate === from; t += DT) {
    const n = b.n
    b.early = only < 0 || n === only ? by : 0
    const i = b.step(run.player); run.step(i)
    if (b.n > n && (i.jumpHit || i.downHit || i.turnHit)) pressed.push(n)
    if (run.fell || run.player.events.splice(0).some((e) => e.type === 'hard' || e.type === 'bonk')) return { ok: false, time: 0, pressed }
  }
  return { ok: run.gate > from, time: run.time, pressed }
}
const legs = needle().gates.slice(1).map((g, i) => ({ name: g.name, i }))

test('every leg can be made from its own checkpoint, by a hand a little off either way', () => {
  for (const by of [-0.025, 0, 0.025]) expect(legs.filter((l) => !leg(l.i, by).ok).map((l) => l.name), `${by}`).toEqual([])
})

test('the presses that matter leave between a tenth and a fifth of a second, and none leaves less', { timeout: 60000 }, () => {
  const tight: string[] = []
  for (const l of legs) for (const n of leg(l.i).pressed) {
    let room = 0
    for (let k = 1; k <= 15 && leg(l.i, k / 60, n).ok; k++) room++
    for (let k = 1; k <= 15 && leg(l.i, -k / 60, n).ok; k++) room++
    expect((room + 1) / 60, `${l.name}, node ${n}`).toBeGreaterThan(0.095)
    if ((room + 1) / 60 < 0.205) tight.push(l.name)
  }
  expect(tight.length).toBeGreaterThanOrEqual(7)
})

test('a try is short, a miss is soon over, and its medals can be had', () => {
  for (const l of legs) expect(leg(l.i).time, l.name).toBeLessThan(8)
  const run = new Run(needle(), true), b = new Bot(run.world)
  while (!run.done && run.time < 90) run.step(b.step(run.player))
  expect(run.falls).toBe(0); expect(run.time).toBeLessThan(MEDALS.four[0] - 2); expect(run.time).toBeGreaterThan(MEDALS.four[0] - 6)
})
