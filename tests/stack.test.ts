import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { stack } from '../src/sim/levels'
import { MEDALS } from '../src/sim/medals'
import { idle } from '../src/sim/player'
import { Run } from '../src/sim/run'

/** From one checkpoint to the next, with everything pressed this much too soon. */
function leg(from: number, early: number) {
  const w = stack(), run = new Run(w, true), b = new Bot(w), g = w.gates[from], bad: string[] = []
  run.gate = from; run.player.spawn(g.x, g.y, g.z, g.yaw, from ? 6 : 0)
  if (from) b.resume(g.x, g.z)
  b.early = early
  for (let t = 0; t < 14 && run.gate === from; t += DT) {
    run.step(b.step(run.player))
    for (const e of run.player.events.splice(0)) if (e.type === 'hard' || e.type === 'bonk') bad.push(e.type)
    if (run.fell) { bad.push('fell'); break }
  }
  return run.gate > from ? bad : [...bad, 'stuck']
}

test('every move forgives a hand that is a little off', () => {
  const bad: string[] = []
  for (const early of [-0.03, 0, 0.03, 0.06]) stack().gates.slice(1).forEach((g, i) => { const b = leg(i, early); if (b.length) bad.push(`${g.name} ${early}: ${b}`) })
  if (bad.length) throw new Error('\n' + bad.join('\n'))
})

/** The stretch of roof from which a jump at this speed gets over the first gap, in metres. */
function room(v: number) {
  let n = 0
  for (let at = 43.9; at < 47.4; at += 0.1) {
    const run = new Run(stack(), true), p = run.player
    p.spawn(0, 0, -43.8, 0, v)
    for (let t = 0, up = false; t < 4 && !run.fell; t += DT) {
      const go: boolean = !up && -p.pos.z >= at; up ||= go
      run.step({ ...idle(), y: 1, jump: up, jumpHit: go })
      if (run.gate) { n++; break }
    }
  }
  return n / 10
}
test('the first gap takes speed: a sprint will not do it, two clean vaults and a slide leave room to spare', () => {
  expect(room(10)).toBeLessThan(0.25) // and only from beyond the edge
  expect(room(stack().fasts[0].speed)).toBeGreaterThan(1.5)
  expect(room(12.3)).toBeGreaterThan(2.5)
})

test('its medals can be had', () => {
  const run = new Run(stack(), true), b = new Bot(run.world)
  while (!run.done && run.time < 60) run.step(b.step(run.player))
  expect(run.time).toBeLessThan(MEDALS.three[0] - 1.5); expect(run.time).toBeGreaterThan(MEDALS.three[0] - 6)
})
