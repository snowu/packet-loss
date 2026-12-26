import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { down } from '../src/sim/down'
import { course, spire, stack } from '../src/sim/levels'
import { MEDALS } from '../src/sim/medals'
import { needle } from '../src/sim/needle'
import { relay } from '../src/sim/relay'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { works } from '../src/sim/works'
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
    if (run.fell) { log.push('FELL'); run.respawn(); bot.resume(run.player.pos.x, run.player.pos.z, run.player.pos.y) }
  }
  if (import.meta.env.VITE_LOG === way) console.log(way, log.join('\n'))
  return { run, legs: run.splits.map((s, i) => s - (run.splits[i - 1] ?? 0)), bad: log.filter((l) => / (hard|bonk) |FELL/.test(l)) }
}

test('every way through every course can be run clean', () => {
  for (const r of [go(down, 'route'), go(course, 'route'), go(spire, 'route'), go(spire, 'short'), go(works, 'route'), go(works, 'short'), go(stack, 'route'), go(spiral, 'route'), go(spiral, 'short'), go(beacon, 'route'), go(beacon, 'short'), go(relay, 'route'), go(relay, 'short'), go(needle, 'route'), go(deadair, 'route')]) {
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
  for (const early of [0.03, 0.06, 0.09]) for (const level of [down, course, works, spire]) {
    const r = go(level, 'route', early)
    expect(r.bad.filter((l) => l === 'FELL'), `${level.name} ${early}`).toEqual([])
  }
})

test('the works: the high way is the quick one, gold asks for it, and neither way asks for a tight press', { timeout: 60000 }, () => {
  const low = go(works, 'route'), high = go(works, 'short')
  low.legs.forEach((t, i) => expect(t, low.run.world.gates[i + 1].name).toBeGreaterThan(high.legs[i]))
  expect(high.run.time).toBeLessThan(MEDALS.five[0] - 1); expect(low.run.time).toBeGreaterThan(MEDALS.five[0]); expect(low.run.time).toBeLessThan(MEDALS.five[1] - 1)
  for (const way of ['route', 'short'] as const) for (const q of presses(works(), works()[way])) expect(q.soon + q.late, `${way} ${q.act} at ${q.f}`).toBeGreaterThan(0.25)
})
