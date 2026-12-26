import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { down } from '../src/sim/down'
import { course, spire, stack } from '../src/sim/levels'
import { MEDALS } from '../src/sim/medals'
import { needle } from '../src/sim/needle'
import { Run } from '../src/sim/run'
import { presses } from './lab'

function go(level: () => ReturnType<typeof course>, way: 'route' | 'short', early = 0) {
  const w = level(), run = new Run(w, true), bot = new Bot(w, w[way]), log: string[] = []
  bot.early = early
  for (let f = 0; f < 120 * 100 && !run.done && run.falls < 9; f++) {
    run.step(bot.step(run.player))
    const p = run.player
    for (const e of p.events.splice(0)) log.push(`${run.time.toFixed(2)} ${e.type} ${e.n.toFixed(1)} n${bot.n} v${p.speed.toFixed(1)} @${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}`)
    if (run.passed) log.push(`   == ${w.gates[run.passed].name} ${run.time.toFixed(2)}`)
    if (run.fell) { log.push('FELL'); run.respawn(); bot.resume(run.player.pos.x, run.player.pos.z) }
  }
  if (import.meta.env.VITE_LOG === way) console.log(way, log.join('\n'))
  return { run, legs: run.splits.map((s, i) => s - (run.splits[i - 1] ?? 0)), bad: log.filter((l) => / (hard|bonk) |FELL/.test(l)) }
}

test('every way through every course can be run clean', () => {
  for (const r of [go(down, 'route'), go(course, 'route'), go(spire, 'route'), go(spire, 'short'), go(stack, 'route'), go(needle, 'route')]) {
    expect(r.run.done).toBe(true)
    expect(r.bad).toEqual([])
  }
})

test('the first course gives every press a third of a second or more', () => {
  for (const q of presses(down(), down().route)) expect(q.soon + q.late, `${q.act} at ${q.f}`).toBeGreaterThan(0.33)
})

test('every shortcut is one (the last two legs have none)', () => {
  const plain = go(spire, 'route'), short = go(spire, 'short')
  plain.legs.slice(0, 5).forEach((t, i) => expect(t - short.legs[i], plain.run.world.gates[i + 1].name).toBeGreaterThan(0.9))
})

test('medals are earned, and can be', () => {
  const [one, two] = [MEDALS.one, MEDALS.two]
  const z = go(down, 'route').run.time
  expect(z).toBeLessThan(MEDALS.zero[0]); expect(z).toBeGreaterThan(MEDALS.zero[0] - 4)
  const a = go(course, 'route').run.time, b = go(spire, 'route').run.time, c = go(spire, 'short').run.time
  expect(a).toBeLessThan(one[0])
  expect(b).toBeLessThan(two[1]); expect(b).toBeGreaterThan(two[0]) // gold takes shortcuts
  expect(c).toBeLessThan(two[0] - 1.5)
})

test('a hurried hand still gets across', () => {
  for (const early of [0.03, 0.06, 0.09]) for (const level of [down, course, spire]) {
    const r = go(level, 'route', early)
    expect(r.bad.filter((l) => l === 'FELL'), `${level.name} ${early}`).toEqual([])
  }
})
