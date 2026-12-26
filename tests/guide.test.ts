import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT, GUIDE } from '../src/sim/config'
import { Guide, steady } from '../src/sim/guide'
import { down } from '../src/sim/down'
import { course, spire, stack } from '../src/sim/levels'
import { needle } from '../src/sim/needle'
import { relay } from '../src/sim/relay'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { works } from '../src/sim/works'
import { wrap, type Player } from '../src/sim/player'
import { Run } from '../src/sim/run'

type Hand = (t: number, p: Player) => { dx?: number; dy?: number; x?: number; y?: number }

/** The bot presses the buttons, but the view is only turned by the guide, and by `hand`. */
function play(make: typeof course, way: 'route' | 'short', secs: number, hand: Hand = () => ({}), FRAME = 2) {
  const w = make(), run = new Run(w, true), bot = new Bot(w, w[way]), guide = new Guide(w), p = () => run.player, log: string[] = []
  const rates: number[] = []
  bot.led = true
  for (let f = 0; f < secs / DT && !run.done && run.falls < 6; f++) {
    const h = hand(f * DT, p()), q = p()
    if (f % FRAME === 0) {
      q.yaw += h.dx ?? 0; q.pitch += h.dy ?? 0
      const own = q.yaw
      guide.update(q, DT * FRAME, h.dx ?? 0, h.dy ?? 0, { x: h.x ?? 0, y: h.y ?? 1 })
      rates.push(wrap(q.yaw - own) / (DT * FRAME))
    }
    const i = bot.step(q)
    if (h.x !== undefined) i.x = h.y ? steady(h.x) * 0.7 : h.x
    if (h.y !== undefined) i.y = h.y
    run.step(i)
    for (const e of p().events.splice(0)) if (e.type === 'hard' || e.type === 'bonk') log.push(`${run.time.toFixed(2)} ${e.type} n${bot.n}`)
    if (run.fell) { log.push(`${run.time.toFixed(2)} fell n${bot.n} @${p().pos.x.toFixed(1)},${p().pos.y.toFixed(1)},${p().pos.z.toFixed(1)}`); run.respawn(); bot.resume(p().pos.x, p().pos.z, p().pos.y) }
  }
  if (import.meta.env.VITE_LOG) console.log(make.name, way, run.time.toFixed(2), run.done, log.join('\n'))
  return { run, log, rates }
}

test('every course can be run without ever touching the look', () => {
  for (const make of [down, course, works, spire, stack, spiral, beacon, relay, needle, deadair]) {
    const r = play(make, 'route', 90)
    expect(r.log, make.name).toEqual([])
    expect(r.run.done).toBe(true)
  }
})

test('nor does it take a straight thumb, or a fast phone', () => {
  for (const make of [down, course, spire]) for (const [x, frame] of [[0.25, 2], [-0.25, 2], [0, 4], [0, 6]]) {
    const r = play(make, 'route', 90, () => ({ x, y: 1 }), frame)
    expect(r.log.filter((l) => l.includes('fell')), `${make.name}, thumb ${x}, ${120 / frame} frames`).toEqual([])
    expect(r.run.done).toBe(true)
  }
})

test('the view turns softly: never fast, never with a jerk', () => {
  for (const make of [down, course, spire, stack]) {
    const { rates } = play(make, 'route', 90)
    expect(Math.max(...rates.map(Math.abs))).toBeLessThanOrEqual(GUIDE.turn + 1e-6)
    expect(Math.max(...rates.slice(1).map((r, i) => Math.abs(r - rates[i])))).toBeLessThan(0.5)
  }
})

test('your thumb wins: while you look round, it adds next to nothing', () => {
  const { rates } = play(course, 'route', 3, (t) => (t > 1 ? { dx: 0.012 } : {}))
  const during = rates.slice(Math.ceil(1.15 / DT / 2))
  expect(Math.max(...during.map(Math.abs))).toBeLessThan(0.05)
})

test('it waits after you let go, then comes back gently', () => {
  const { rates } = play(course, 'route', 3.4, (t) => (t > 0.8 && t < 1 ? { dx: 0.02 } : {}))
  const at = (t: number) => Math.abs(rates[Math.round(t / DT / 2)])
  expect(at(1.4)).toBeLessThan(0.02)
  expect(Math.max(...rates.slice(Math.round(1.7 / DT / 2)).map(Math.abs))).toBeGreaterThan(0.1)
})

test('it leaves you alone when you strafe, stand still, or head back', () => {
  for (const h of [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: -1 }]) expect(Math.max(...play(course, 'route', 1.2, () => h).rates.map(Math.abs))).toBeLessThan(0.02)
  const w = course(), run = new Run(w, true), g = new Guide(w)
  run.player.spawn(0, 0, -10, Math.PI, 8); g.hold = 1
  for (let i = 0; i < 60; i++) g.update(run.player, 1 / 60, 0, 0, { x: 0, y: 1 })
  expect(Math.abs(wrap(run.player.yaw - Math.PI))).toBeLessThan(0.02)
})

test('turn to a shortcut and it helps along the shortcut', () => {
  const w = spire(), run = new Run(w, true), g = new Guide(w), p = run.player
  p.spawn(-1.5, 0, -10, 0.45, 8); g.hold = 1 // facing the board on the left
  for (let i = 0; i < 25; i++) g.update(p, 1 / 60, 0, 0, { x: 0, y: 1 })
  expect(p.yaw).toBeGreaterThan(0.1)
})
