import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { Roam } from '../src/sim/city'
import { DT, RACE } from '../src/sim/config'
import { idle } from '../src/sim/player'
import { won, type Race } from '../src/sim/race'

/** Stand about until the races close by are known. */
function wait(r: Roam) { for (let k = 0; k < 9000 && !r.races.has('0,0'); k++) r.tend(); for (let k = 0; k < 900; k++) r.tend(); return [...r.races.values()].filter((o): o is Race => !!o) }

test('races are found, and each can be won gold by the rules you play by', { timeout: 90000 }, () => {
  let found = 0; const bad: string[] = [], far: number[] = []
  for (const seed of [3, 77, 1234, 98765, 51, 640, 8086, 15]) {
    const r = new Roam(seed), all = wait(r); found += all.length
    if (!all.length) bad.push(`# ${seed}: none at all`)
    for (const q of all) for (const o of [q.start, q.finish]) if (!r.world.clear(o.x, o.z, o.y + 0.4, o.y + 1.8, 0.35) || Math.abs((r.world.floor(o.x, o.z, o.y + 0.5, 0.1)?.y ?? 99) - o.y) > 0.3) bad.push(`# ${seed} ${q.key}: no room to stand`)
    for (const q of all) {
      const w = r.world, p = r.player, name = `# ${seed} ${q.key}`
      if (q.par < RACE.least || q.par > RACE.most) bad.push(`${name}: ${q.par}`)
      far.push(Math.hypot(q.start.x - q.finish.x, q.start.z - q.finish.z))
      // the real thing: into the ring, off, and home
      r.last = q; r.again(); for (let k = 0; k < 40; k++) r.step(idle())
      if (r.race !== q || r.running) { bad.push(`${name}: not ready`); continue }
      const bot = new Bot(w, q.way); bot.resume(q.start.x, q.start.z); bot.n = 0; let news = '', t = 0
      for (let k = 0; k < 70 / DT && news !== 'won' && news !== 'lost'; k++) { t = r.clock; r.step(bot.step(p)); if (k % 2) r.tend(); p.events.length = 0; if (r.news) news = r.news; if (r.fell) { bad.push(`${name}: fell`); break } }
      if (news !== 'won') bad.push(`${name}: ${news}`); else if (won(q, t) !== 0) bad.push(`${name}: ${t.toFixed(1)} for ${q.medals}`)
    }
  }
  if (bad.length) throw new Error('\n' + bad.join('\n'))
  expect(found).toBeGreaterThan(20); expect(Math.min(...far)).toBeGreaterThan(40)
})

test('the clock starts as you leave the ring, stepping back in starts over, and it ends if you give up', () => {
  const r = new Roam(77), [q] = wait(r), p = r.player, go = (o: { x: number; y: number; z: number }) => { p.spawn(o.x, o.y, o.z, 0); for (let k = 0; k < 4; k++) r.step(idle()) }
  go(q.start); expect([r.race === q, r.running]).toEqual([true, false])
  r.clock = 0; for (let k = 0; k < 200; k++) r.step(idle()); expect(r.clock).toBe(0)
  const off = { ...q.start, x: q.start.x + RACE.ring + 0.4 }; go(off); expect(r.running).toBe(true)
  for (let k = 0; k < 4 / DT; k++) r.step(idle())
  expect(r.clock).toBeGreaterThan(3.9); go(q.start); expect([r.clock, r.running]).toEqual([0, false])
  go(off); r.clock = q.medals[2] * RACE.over; r.step(idle()); expect([r.news, r.race]).toEqual(['lost', null])
  expect(r.score(q, 30)).toMatchObject({ had: 0, best: true }); expect(r.score(q, 31).best).toBe(false); expect(q.best).toBe(30)
})
