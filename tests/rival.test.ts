import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT, RIVAL } from '../src/sim/config'
import { down } from '../src/sim/down'
import { course, spire, stack } from '../src/sim/levels'
import { MEDALS } from '../src/sim/medals'
import { needle } from '../src/sim/needle'
import { relay } from '../src/sim/relay'
import { record, Rival } from '../src/sim/rival'
import { Run } from '../src/sim/run'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { works } from '../src/sim/works'
import type { World } from '../src/sim/world'

const ALL: [string, () => World][] = [['zero', down], ['one', course], ['two', spire], ['three', stack], ['four', needle], ['five', works], ['six', relay], ['seven', spiral], ['eight', beacon], ['nine', deadair]]
const out: string[] = []

/** Follow it round: how far off it gets while you can see it, and how long it is out of reach. */
function chase(make: () => World, way: 'route' | 'short', rest = 0) {
  const w = make(), run = new Run(w, true), bot = new Bot(w, w[way]), r = new Rival(record(w), true, run)
  let from = 0, gone = 0, far = 0, lost = 0, back = 0, n = 0, was = r.at
  for (let f = 0; f < 200 / DT && !run.done; f++) {
    const idle = rest && f * DT > 12 && f * DT < 12 + rest && run.player.mode === 'ground'
    if (!idle) run.step(bot.step(run.player))
    if (run.fell) { run.respawn(); bot.resume(run.player.pos.x, run.player.pos.z, run.player.pos.y) }
    if (rest && f === 12 / DT) from = r.at
    r.step(run); if (rest && f === (12 + rest) / DT) gone = r.at - from
    if (r.at < was - 1e-6) back++; was = r.at
    const q = r.where(), p = run.player.pos, d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)
    far = Math.max(far, d); n++; if (d > 30) lost++
  }
  return { gone, far, lost: lost / n, back, done: run.done, falls: run.falls }
}

for (const [id, make] of ALL) test(`the rival on ${id}: runs clean, makes gold, and stays in reach of whoever follows it`, { timeout: 60000 }, () => {
  const w = make(), t0 = performance.now(), t = record(w), ms = performance.now() - t0, again = record(make())
  const a = chase(make, 'short'), b = chase(make, 'route'), c = chase(make, 'short', 6)
  out.push(`${id} ${t.time.toFixed(1)}s gold ${MEDALS[id][0]} rec ${ms.toFixed(0)}ms | short far ${a.far.toFixed(0)} back ${a.back} | route far ${b.far.toFixed(0)} lost ${(b.lost * 100).toFixed(0)}% back ${b.back} | rest gone ${c.gone.toFixed(1)}`)
  console.log('# ' + out.at(-1))
  expect(t.time).toBeLessThan(MEDALS[id][0])
  expect(again.time).toBe(t.time)
  expect(t.splits.length).toBe(w.gates.length - 1)
  // no jumps in it anywhere: the fastest anyone goes is well under this
  for (let i = 1; i < t.pts.length; i++) expect(Math.hypot(t.pts[i].x - t.pts[i - 1].x, t.pts[i].y - t.pts[i - 1].y, t.pts[i].z - t.pts[i - 1].z)).toBeLessThan(40 * RIVAL.every)
  expect(a.done && b.done).toBe(true)
  expect(a.back).toBe(0)
  expect(a.far).toBeLessThan(32) // a wall or a cable ahead at the most
  expect(b.lost).toBeLessThan(0.3)
  expect(c.gone).toBeLessThan(7) // you stop: it finishes what it is in the middle of, and waits
})
