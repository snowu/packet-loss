import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { deadair } from '../src/sim/deadair'
import { MEDALS } from '../src/sim/medals'
import { Run } from '../src/sim/run'

const W = deadair()
/** From one checkpoint to the next, set back there as after a fall. `by`: how much too soon to press, for one press or for all of them. */
function leg(from: number, by = 0, only = -1) {
  const run = new Run(W, true), b = new Bot(W), g = W.gates[from], pressed: number[] = []
  run.gate = from; run.player.spawn(g.x, g.y, g.z, g.yaw, from ? 6 : 0)
  if (from) b.resume(g.x, g.z, g.y)
  for (let t = 0; t < 22 && run.gate === from; t += DT) {
    const n = b.n
    b.early = only < 0 || n === only ? by : 0
    const i = b.step(run.player); run.step(i)
    if (b.n > n && (i.jumpHit || i.downHit || i.turnHit)) pressed.push(n)
    if (run.fell || run.player.events.splice(0).some((e) => e.type === 'hard' || e.type === 'bonk')) return { ok: false, pressed }
  }
  return { ok: run.gate > from, pressed }
}
const legs = W.gates.slice(1).map((g, i) => ({ name: g.name, i }))

test('every leg can be made from its own checkpoint, by a hand a little off either way', () => {
  for (const by of [-1.5 * DT, 0, 1.5 * DT]) expect(legs.filter((l) => !leg(l.i, by).ok).map((l) => l.name), `${by}`).toEqual([])
})

test('it is brutal and it is fair: every leg has a press of about a tenth of a second or less, and none leaves under 0.06', { timeout: 60000 }, () => {
  for (const l of legs) {
    let least = 1
    for (const n of leg(l.i).pressed) {
      let room = 1
      for (let k = 1; k <= 18 && leg(l.i, k * DT, n).ok; k++) room++
      for (let k = 1; k <= 18 && leg(l.i, -k * DT, n).ok; k++) room++
      expect(room * DT, `${l.name}, node ${n}`).toBeGreaterThan(0.06)
      least = Math.min(least, room * DT)
    }
    expect(least, l.name).toBeLessThan(0.115)
  }
})

test('one run goes from end to end, inside the gold', () => {
  const run = new Run(deadair(), true), b = new Bot(run.world)
  while (!run.done && run.time < 120) run.step(b.step(run.player))
  expect(run.falls).toBe(0); expect(run.time).toBeLessThan(MEDALS.nine[0] - 3); expect(run.time).toBeGreaterThan(MEDALS.nine[0] - 7)
})
