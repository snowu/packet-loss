import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { Roam } from '../src/sim/city'
import { DT, RACE, RIVAL } from '../src/sim/config'
import { idle } from '../src/sim/player'
import { won, type Race } from '../src/sim/race'
import { Duel } from '../src/sim/rival'

/** Stand about until the races close by are known. */
function wait(r: Roam) { for (let k = 0; k < 9000 && !r.races.has('0,0'); k++) r.tend(); for (let k = 0; k < 900; k++) r.tend(); return [...r.races.values()].filter((o): o is Race => !!o) }

test('races are found, and each can be won gold by the rules you play by', { timeout: 90000 }, () => {
  let found = 0; const bad: string[] = [], far: number[] = [], beside: number[] = []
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
      const it = new Duel(q); beside.push(q.side); it.step(r); const a = it.where()
      if (it.at !== q.off || !q.trail.rest[Math.round(q.off / RIVAL.every)] || Math.abs(a.y - q.start.y) > 0.4 || Math.hypot(a.x - q.start.x, a.z - q.start.z) > 3.2) bad.push(`${name}: the rival is not at the ring`)
      const bot = new Bot(w, q.way); bot.resume(q.start.x, q.start.z); bot.n = 0; let news = '', t = 0
      for (let k = 0; k < 70 / DT && news !== 'won' && news !== 'lost'; k++) { t = r.clock; r.step(bot.step(p)); if (k % 2) r.tend(); p.events.length = 0; if (r.news) news = r.news; if (r.fell) { bad.push(`${name}: fell`); break } }
      if (news !== 'won') bad.push(`${name}: ${news}`); else if (won(q, t) !== 0) bad.push(`${name}: ${t.toFixed(1)} for ${q.medals}`)
      if (it.time > q.medals[0] || Math.abs(it.time - t) > 0.8) bad.push(`${name}: the rival needs ${it.time.toFixed(2)}, the bot ${t.toFixed(2)}`)
      const T = q.trail, e = T.pts[T.pts.length - 1]; if (!T.rest[T.rest.length - 1] || Math.abs(e.y - q.finish.y) > 0.5 || Math.hypot(e.x - q.finish.x, e.z - q.finish.z) > 6) bad.push(`${name}: the rival stops ${Math.hypot(e.x - q.finish.x, e.z - q.finish.z).toFixed(1)} off and ${(e.y - q.finish.y).toFixed(1)} up from the hoop, after ${(T.pts.length * RIVAL.every - T.time).toFixed(1)} s`)
      for (let i = 1; i < T.pts.length; i++) if (Math.hypot(T.pts[i].x - T.pts[i - 1].x, T.pts[i].y - T.pts[i - 1].y, T.pts[i].z - T.pts[i - 1].z) > 40 * RIVAL.every) bad.push(`${name}: the rival leaps`)
    }
  }
  if (bad.length) throw new Error('\n' + bad.join('\n'))
  expect(found).toBeGreaterThan(20); expect(Math.min(...far)).toBeGreaterThan(40)
  expect(beside.filter((s) => s).length / beside.length).toBeGreaterThan(0.8)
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

test('the rival leaves when you do, comes back to the ring with you, and finishes if you do not', () => {
  const r = new Roam(77), [q] = wait(r), p = r.player, d = new Duel(q), go = (o: { x: number; y: number; z: number }) => { p.spawn(o.x, o.y, o.z, 0); for (let k = 0; k < 4; k++) { r.step(idle()); d.step(r) } }
  go(q.start); const at = d.where(); for (let k = 0; k < 200; k++) { r.step(idle()); d.step(r) } expect(d.where()).toEqual(at)
  const off = { ...q.start, x: q.start.x + RACE.ring + 0.4 }; go(off); for (let k = 0; k < 4 / DT; k++) { r.step(idle()); d.step(r) }
  expect(d.at).toBeCloseTo(q.off + r.clock, 5); expect(Math.hypot(d.where().x - at.x, d.where().z - at.z)).toBeGreaterThan(5)
  go(q.start); expect(d.where()).toEqual(at)
  go(off); r.clock = q.medals[2] * RACE.over; r.step(idle()); expect(r.race).toBe(null)
  let k = 0; while (d.step(r) && k < 99999) k++
  expect(k).toBeLessThan(99999); expect(Math.hypot(d.where().x - q.finish.x, d.where().z - q.finish.z)).toBeLessThan(6)
})
