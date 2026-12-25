import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { course } from '../src/sim/levels'
import { Run } from '../src/sim/run'

test('the bot runs the whole course without a fall', () => {
  const w = course(), run = new Run(w, true), bot = new Bot(w), log: string[] = []
  let f = 0
  for (; f < 120 * 120 && !run.done; f++) {
    run.step(bot.step(run.player))
    const p = run.player
    for (const e of p.events.splice(0)) log.push(`${run.time.toFixed(2)} ${e.type} ${e.n.toFixed(1)} n${bot.n} v${p.speed.toFixed(1)} @${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}`)
    if (run.passed) log.push(`   == ${w.gates[run.passed].name} ${run.time.toFixed(2)}`)
    if (run.fell) { log.push('FELL'); break }
  }
  if (import.meta.env.VITE_LOG || !run.done) console.log(log.join('\n'), run.player.pos, run.player.mode, bot.n)
  expect(run.done).toBe(true)
  expect(run.falls).toBe(0)
  expect(log.filter((l) => / (hard|bonk) /.test(l))).toEqual([])
  expect(run.time).toBeLessThan(75)
})
