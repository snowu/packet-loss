import { expect, test } from 'vitest'
import { DT } from '../src/sim/config'
import { Drone } from '../src/sim/drone'
import { yard } from '../src/sim/levels'
import { idle, wrap, type Input } from '../src/sim/player'
import { Run } from '../src/sim/run'
import { World } from '../src/sim/world'

function open(build?: (s: ReturnType<World['section']>) => void) {
  const w = new World(), s = w.section(0, 0, 0, 0)
  s.gate(0, 0, 0, 4, -16, 'Here'); s.roof(-150, 150, -150, 150, 0); build?.(s)
  w.patrols.push([{ x: 0, y: 6, z: -12 }, { x: 0, y: 6, z: 12 }])
  return new Run(w, false)
}
/** Run for a while, steering at a point, or nowhere. */
function go(run: Run, secs: number, to: (t: number) => { x: number; z: number } | null, each?: (t: number) => void) {
  const seen: string[] = []
  for (let n = 0; n < secs / DT && !run.caught; n++) {
    const i: Input = idle(), p = run.player, at = to(n * DT)
    if (at) { i.y = 1; p.yaw = wrap(p.yaw + wrap(Math.atan2(-(at.x - p.pos.x), -(at.z - p.pos.z)) - p.yaw) * (1 - Math.exp(-9 * DT))) }
    run.step(i); each?.(n * DT)
    for (const d of run.drones) seen.push(...d.events.splice(0))
  }
  return seen
}

test('a line of sight stops at walls, roofs and slopes', () => {
  const w = new World(), s = w.section(0, 0, 0, 30)
  const b = s.box(-2, 2, 4, 5, 0, 3), a = { ...s.at(0, 0), y: 1 }, far = { ...s.at(0, 10), y: 1 }
  expect(w.sight(a, far)).toBeCloseTo(0.4, 5)
  expect(w.sight({ ...a, y: 3.1 }, { ...far, y: 3.1 })).toBe(1)
  expect(w.sight({ ...s.at(0, 4.5), y: 9 }, { ...s.at(0, 4.5), y: 1 })).toBeCloseTo(0.75, 5)
  expect(w.sight({ ...s.at(3, 0), y: 1 }, { ...s.at(3, 10), y: 1 })).toBe(1)
  w.solids.splice(b.id, 1); s.box(-2, 2, 2, 8, 0, 3, 'slope', 2) // its top runs from 2 to 4
  expect(w.sight({ ...a, y: 2.5 }, { ...far, y: 2.5 })).toBeCloseTo(0.35, 2)
})

test('stand in the light and it warns, chases, and has you in a few seconds', () => {
  const run = open(); let spotted = 0, at = 0
  const seen = go(run, 25, () => null, (t) => { if (!spotted && run.drones[0].mind === 'alert') spotted = t; if (!run.caught) at = t })
  expect(seen.slice(0, 2)).toEqual(['spot', 'chase'])
  expect(run.caught).toBe(true)
  expect(at - spotted).toBeGreaterThan(2); expect(at - spotted).toBeLessThan(4.5)
})

test('out in the open, a straight sprint just gets away', () => {
  const run = open(); let hot = false, worst = 0
  const seen = go(run, 30, () => { hot ||= run.drones[0].mind === 'chase'; return hot ? { x: 0, z: 900 } : null }, () => { worst = Math.max(worst, run.trace) })
  expect(run.caught).toBe(false); expect(seen).toContain('lost'); expect(worst).toBeGreaterThan(0.35)
})

test('behind a wall it cannot see you, and after a look round it gives up', () => {
  const run = open((s) => s.box(-6, 6, -30, -29, 0, 6, 'wall')); let hot = false, lit = 0
  const p = run.player
  const seen = go(run, 40, () => { hot ||= run.drones[0].mind === 'chase'; if (!hot) return null; return p.pos.z < 27 && Math.abs(p.pos.x) < 7.5 ? { x: 9, z: 26 } : Math.hypot(p.pos.x, p.pos.z - 31.5) > 1 ? { x: p.pos.z < 30.6 ? 8 : 0, z: 31.5 } : null }, () => { if (run.world.sight(run.drones[0].pos, { x: p.pos.x, y: p.pos.y + 0.6, z: p.pos.z }) < 1 && run.world.sight(run.drones[0].pos, { x: p.pos.x, y: p.pos.y + 1.7, z: p.pos.z }) < 1 && run.drones[0].lit) lit++ })
  expect(run.caught).toBe(false); expect(lit).toBe(0); expect(seen).toContain('lost')
})

test('caught means back to the start, with a clean slate', () => {
  const run = open(); go(run, 30, () => null); expect(run.caught).toBe(true)
  run.respawn(); expect([run.caught, run.trace, run.escapes, run.drones[0].mind]).toEqual([false, 0, 0, 'patrol'])
})

test('it flies its round, and any chase, without going through anything or getting stuck', () => {
  const run = new Run(yard(true), false), w = run.world, spots = [[0, 20], [-11, -10], [21, -25], [-20, -5], [12, -20], [-28, -10], [28, 0], [-11, 8], [3, -30]]
  let inside = 0, near = 0, still = 0, longest = 0, high = 0, n = 0
  const check = () => {
    const d = run.drones[0], q = d.pos, v = Math.hypot(d.vel.x, d.vel.y, d.vel.z)
    if (w.solids.some((s) => w.outside(s, q.x, q.z) === 0 && q.y > s.y && q.y < w.topAt(s, q.x, q.z))) inside++
    if (v > 14) near++
    still = d.mind === 'patrol' && v < 0.3 ? still + DT : 0; longest = Math.max(longest, still); high = Math.max(high, q.y)
  }
  go(run, 60, () => null, check)
  for (let k = 0; k < 12; k++) { // run about, falling into its clutches as may be
    go(run, 12, (t) => { const s = spots[(k * 4 + Math.floor(t / 3)) % spots.length]; return { x: s[0], z: s[1] } }, check); n++
    if (run.caught || run.fell || run.player.pos.y < -3) run.respawn()
  }
  expect([inside, near]).toEqual([0, 0]); expect(longest).toBeLessThan(1.5); expect(high).toBeLessThan(14)
})

test('you are never seen the moment you arrive', () => {
  const run = new Run(yard(true), false); go(run, 4, () => null)
  expect(run.drones[0].mind).toBe('patrol'); void Drone
})

test('jumping off the roof is no escape, and the drone never moves the runner', () => {
  const a = new Run(yard(), false), b = new Run(yard(true), false), run = (r: Run) => go(r, 12, (t) => ({ x: 6, z: 26 - t * 4 }))
  b.drones[0].sees = () => false; run(a); run(b)
  expect(b.player.pos).toEqual(a.player.pos)
  b.escapes = 2; b.trace = 0.5; b.respawn(); expect([b.escapes, b.trace]).toEqual([0, 0])
})
