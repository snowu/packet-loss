import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT, SWARM } from '../src/sim/config'
import { Chase } from '../src/sim/endless'
import { Guide } from '../src/sim/guide'
import { idle } from '../src/sim/player'

interface How { far?: number; early?: number; guided?: boolean; halt?: number }
function run(seed: number, { far = 2600, early = 0, guided = false, halt = 0 }: How = {}) {
  const r = new Chase(seed), bot = new Bot(r.world, r.world.route), guide = new Guide(r.world), log: string[] = []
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

for (let set = 0; set < 3; set++) for (const early of [0, 0.06]) test(`whatever it builds can be run clean, and the swarm never gets near (${set}, ${early} s early)`, { timeout: 60000 }, () => {
  for (let k = 1; k <= 5; k++) {
    const seed = (set * 5 + k) * 7919, a = run(seed, { early })
    expect(a.log, `seed ${seed}`).toEqual([])
    expect(a.pace).toBeGreaterThan(SWARM.fast + 0.8)
    expect(a.least).toBeGreaterThan(0.55)
    expect(a.most).toBeLessThan(500)
  }
})

test('the automatic look can follow it', { timeout: 60000 }, () => {
  const out: string[] = []
  for (let k = 1; k <= 8; k++) for (const l of run(k * 1299709, { guided: true, far: 2000 }).log) out.push(`${k}: ${l}`)
  expect(out).toEqual([])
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
