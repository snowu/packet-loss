import { expect, test } from 'vitest'
import { GUIDE, SWIPE } from '../src/sim/config'
import { Swipe } from '../src/sim/swipe'

/** Drag `px` sideways and `py` down over `secs`, easing in and out as a thumb does. */
function drag(px: number, py: number, secs: number, hz = 60, slop = 0) {
  const s = new Swipe(0, 0, 0, slop), sum = { x: 0, y: 0 }, each: number[] = [], n = Math.round(secs * hz)
  for (let i = 1; i <= n; i++) {
    const k = i / n, e = k * k * (3 - 2 * k), d = s.to(px * e, py * e, i / hz)
    sum.x += d.x; sum.y += d.y; each.push(d.x)
  }
  return { ...sum, each }
}
const deg = (r: number) => (r * 180) / Math.PI

test('slow is fine, quick goes far', () => {
  expect(deg(drag(60, 0, 1).x)).toBeLessThan(16) // aiming
  expect(deg(drag(120, 0, 0.12).x)).toBeGreaterThan(65) // one flick is most of a corner
  expect(deg(drag(230, 0, 0.18).x)).toBeGreaterThan(140) // a long one is nearly right round
})

test('the same swipe turns as far on any screen', () => {
  for (const [px, secs] of [[40, 0.6], [100, 0.25], [160, 0.15]]) {
    const at = [60, 90, 120].map((hz) => drag(px, 0, secs, hz).x)
    expect(Math.max(...at) / Math.min(...at), `${px}px in ${secs}s`).toBeLessThan(1.12)
  }
})

test('left and right match, and quicker never turns less', () => {
  expect(drag(-90, 0, 0.2).x).toBeCloseTo(-drag(90, 0, 0.2).x, 9)
  const by = [1.5, 1, 0.6, 0.4, 0.25, 0.15, 0.1].map((s) => drag(90, 0, s).x)
  by.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(by[i] - 1e-9))
})

test('pressing a button is not a look, but dragging off one is, without a jump', () => {
  const wobble = drag(8, 7, 0.2, 60, SWIPE.button)
  expect(Math.abs(wobble.x) + Math.abs(wobble.y)).toBe(0)
  const off = drag(100, 0, 0.3, 60, SWIPE.button), plain = drag(100, 0, 0.3)
  expect(off.x).toBeGreaterThan(plain.x * 0.75)
  expect(Math.max(...off.each)).toBeLessThanOrEqual(Math.max(...plain.each) + 1e-9)
})

test('the arc of a thumb does not nod the head, but looking down does', () => {
  const arc = drag(120, 25, 0.2)
  expect(Math.abs(arc.y / arc.x)).toBeLessThan(0.13)
  expect(deg(drag(0, 60, 0.3).y)).toBeGreaterThan(12)
})

test('a pixel of tremble does not send the guide away', () => {
  const s = new Swipe(0, 0, 0, 0); let sum = 0
  for (let i = 1; i < 4; i++) { const d = s.to(i % 2, 0, i / 60); sum += Math.abs(d.x) }
  expect(sum).toBeLessThan(GUIDE.touch)
})
