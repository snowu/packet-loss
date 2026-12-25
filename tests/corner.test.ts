import { expect, test } from 'vitest'
import { DT } from '../src/sim/config'
import { idle, Player, wrap } from '../src/sim/player'
import { World } from '../src/sim/world'

/** Along a wall on the right, turning the view by `turn` once `at` metres along; back comes every step. */
function past(inside: boolean, turn: number, at: number, jump = 0) {
  const w = new World(), s = w.section(0, 0, 0, 0), p = new Player(w), said: string[] = [], seen: { x: number; y: number; f: number; v: number; mode: string; h: number }[] = []
  s.roof(-20, 20, -20, 0, 0)
  if (inside) { s.box(1, 2, -5, 10, -9, 9, 'red'); s.box(-12, 2, 10, 11, -9, 9, 'red') } else s.box(1, 14, -5, 10, -9, 9, 'red')
  p.spawn(0.4, 0, 4, 0, 10)
  for (let t = 0; t < 2.2; t += DT) {
    const f = -p.pos.z, hit = t === 0
    const want = f > at || seen.some((q) => q.f > at) ? turn : -0.12
    p.yaw = wrap(p.yaw + Math.max(-9 * DT, Math.min(9 * DT, wrap(want - p.yaw))))
    p.step({ ...idle(), y: 1, jump: t < 0.4 || (!!jump && t > jump), jumpHit: hit || (!!jump && t >= jump && t - DT < jump) })
    said.push(...p.events.splice(0).map((e) => e.type)); seen.push({ x: p.pos.x, y: p.pos.y, f: -p.pos.z, v: p.speed, mode: p.mode, h: Math.atan2(p.vel.x, -p.vel.z) })
    if (p.pos.y < -5) break
  }
  return { p, said, seen }
}
const R = -Math.PI / 2, L = Math.PI / 2

test('a wall run goes on round an outside corner when you turn into it, early or a moment late', () => {
  for (const at of [7.5, 8.5, 9.5, 10.3]) {
    const { said, seen } = past(false, R, at), end = seen.filter((q) => q.mode === 'wall').pop()!
    expect(said.filter((e) => e === 'wall').length, `${at}: ${said}`).toBe(2)
    expect(end.x, `${at}`).toBeGreaterThan(6); expect(end.f).toBeGreaterThan(10.3); expect(end.f).toBeLessThan(10.7)
  }
})

test('and round an inside one', () => {
  for (const at of [6.5, 7.5, 8.5, 9]) {
    const { said, seen } = past(true, L, at), end = seen.filter((q) => q.mode === 'wall').pop()!
    expect(said.filter((e) => e === 'wall').length, `${at}: ${said}`).toBe(2)
    expect(end.x, `${at}`).toBeLessThan(-3.5)
  }
})

test('it keeps your speed and never jolts you', () => {
  for (const inside of [false, true]) {
    const { seen } = past(inside, inside ? L : R, 8.5), on = seen.filter((q) => q.mode === 'wall')
    for (let i = 1; i < on.length; i++) {
      expect(Math.abs(on[i].v - on[i - 1].v)).toBeLessThan(0.3)
      expect(Math.hypot(on[i].x - on[i - 1].x, on[i].f - on[i - 1].f)).toBeLessThan(0.16)
      expect(Math.abs(wrap(on[i].h - on[i - 1].h))).toBeLessThan(0.14)
    }
    expect(on[on.length - 1].v).toBeGreaterThan(9.4)
  }
})

test('looking straight on, you leave the wall as before', () => {
  const { said, seen } = past(false, 0, 5)
  expect(said.filter((e) => e === 'wall').length).toBe(1)
  expect(Math.max(...seen.map((q) => q.f))).toBeGreaterThan(14)
})

test('you can kick off once you are round', () => {
  const { said, p } = past(false, R, 9, 1.75)
  expect(said).toContain('walljump'); expect(-p.pos.z).toBeGreaterThan(11.5)
})
