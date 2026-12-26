import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT, SWARM } from '../src/sim/config'
import { ALL, Chase, type Move } from '../src/sim/endless'
import { Guide } from '../src/sim/guide'
import { idle } from '../src/sim/player'

interface How { far?: number; early?: number; guided?: boolean; halt?: number; deal?: Move[] }
function run(seed: number, { far = 2600, early = 0, guided = false, halt = 0, deal }: How = {}) {
  const r = new Chase(seed, deal), bot = new Bot(r.world, r.world.route), guide = new Guide(r.world), log: string[] = []
  bot.early = early
  let least = 1, stood = 0, most = 0
  for (let n = 0; !r.over && r.dist < far && r.time < far / 5; n++) {
    const p = r.player
    if (guided && n % 2 === 0) guide.update(p, DT * 2, 0, 0, { x: 0, y: 1 })
    if (r.dist > 2200 && stood < halt && (stood || p.grounded)) { stood += DT; p.vel.x = p.vel.z = 0; r.step(idle()) } else {
      const { yaw, pitch } = p, i = bot.step(p)
      if (guided) { p.yaw = yaw; p.pitch = pitch; i.x = 0; i.y = 1 }
      r.step(i)
    }
    if (r.tend()) guide.more()
    most = Math.max(most, r.world.solids.length)
    if (r.time > 5) least = Math.min(least, r.lead / r.room)
    for (const e of p.events.splice(0)) if (e.type === 'hard' || e.type === 'bonk') log.push(`${e.type} at ${r.dist.toFixed(0)}`)
  }
  if (r.over || r.dist < far) log.push(`${r.over || 'stuck'} at ${r.dist.toFixed(0)}, lead ${r.lead.toFixed(0)}, node ${bot.n} ${r.world.route[bot.n]?.act}, @${r.player.pos.x.toFixed(0)},${r.player.pos.y.toFixed(1)},${r.player.pos.z.toFixed(0)}`)
  return { r, log, least, most, pace: r.dist / r.time }
}

// the moves that make you turn round are the player's own to make
const HANDS_FREE = ALL.filter((m) => m !== 'back' && m !== 'chimney' && m !== 'across' && m !== 'switch')

for (let set = 0; set < 3; set++) for (const early of [0, 0.06]) test(`whatever it builds can be run clean, and the swarm never gets near (${set}, ${early} s early)`, { timeout: 60000 }, () => {
  for (let k = 1; k <= 5; k++) {
    const seed = (set * 5 + k) * 7919, a = run(seed, { early })
    expect(a.log, `seed ${seed}`).toEqual([])
    expect(a.pace).toBeGreaterThan(SWARM.fast + 0.8)
    expect(a.least).toBeGreaterThan(0.4)
    expect(a.most).toBeLessThan(500)
  }
})

test('far past where it stops getting harder quickly, it is still fair', { timeout: 60000 }, () => {
  for (const [seed, early] of [[15485863, 0], [30971726, 0.06], [92915178, -0.05]]) {
    const a = run(seed, { early, far: 6200 })
    expect(a.log, `seed ${seed}, ${early} s early`).toEqual([]); expect(a.least).toBeGreaterThan(0.35)
  }
  expect(run(46457589, { guided: true, far: 6200, deal: HANDS_FREE }).log).toEqual([])
})

test('the further you get, the more of it is hard moves run together', () => {
  const linked = new Set<Move>(['plant', 'bounce', 'whip', 'switch', 'pillars', 'plunge', 'weave', 'wire']), n = [0, 0, 0], all = [0, 0, 0]
  for (let k = 1; k <= 12; k++) {
    const w = new Chase(k * 7919).world
    while (w.length < 6500) w.grow(w.length + 1)
    for (const d of w.dealt) { const i = d.at < 600 ? 0 : d.at < 1800 ? 1 : d.at > 4500 ? 2 : -1; if (i < 0) continue; all[i]++; if (linked.has(d.move)) n[i]++ }
  }
  expect(n[0] / all[0]).toBeLessThan(0.08); expect(n[1] / all[1]).toBeGreaterThan(0.18); expect(n[2] / all[2]).toBeGreaterThan(n[1] / all[1] + 0.06)
})

test('the automatic look can follow it', { timeout: 60000 }, () => {
  const out: string[] = []
  for (let k = 1; k <= 8; k++) for (const l of run(k * 1299709, { guided: true, far: 2000, deal: HANDS_FREE }).log) out.push(`${k}: ${l}`)
  if (out.length) throw new Error(out.join('\n'))
})

test('late on, one slip is survivable and a long stop is not', { timeout: 60000 }, () => {
  let slips = 0, stops = 0
  for (let k = 1; k <= 4; k++) { if (run(k * 104729, { halt: 0.8, far: 2230 }).r.over !== 'swarm') slips++; if (run(k * 104729, { halt: 3.4, far: 2300 }).r.over === 'swarm') stops++ }
  expect([slips, stops]).toEqual([4, 4])
})

test('the same number builds the same way; another does not', () => {
  const a = new Chase(5).world.route, b = new Chase(5).world.route, c = new Chase(6).world.route
  expect(a).toEqual(b); expect(a).not.toEqual(c)
})

test('every move can be made, over and over', { timeout: 60000 }, () => {
  const out: string[] = []
  for (const m of ALL) for (const early of [0, 0.06]) for (const l of run(4241, { far: 1100, early, deal: [m, 'leap'] }).log) out.push(`${m}, ${early} early: ${l}`)
  expect(out).toEqual([])
})

test('it keeps changing: every move turns up, none too often, and plain hops are the smaller part', () => {
  const many = new Map<Move, number>(); let all = 0, dull = 0
  for (let k = 1; k <= 20; k++) {
    const w = new Chase(k * 7919).world
    while (w.length < 3000) w.grow(w.length + 1)
    const early = new Set(w.dealt.filter((d) => d.at < 500).map((d) => d.move))
    expect(early.size, `seed ${k}`).toBeGreaterThan(6)
    for (const { move } of w.dealt) { many.set(move, (many.get(move) ?? 0) + 1); all++; if (move === 'leap' || move === 'ledge') dull++ }
  }
  expect(many.size).toBe(ALL.length)
  expect(Math.max(...many.values()) / all).toBeLessThan(0.1)
  expect(dull / all).toBeLessThan(0.12)
})
