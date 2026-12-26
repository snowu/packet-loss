// The relay: the last course before the needle. The stack teaches the hard moves one by one; here each hands you straight
// to the next. Built to docs/LIMITS.md: a press leaves a fifth of a second or more, and no leg takes long to try again.
import { dress } from './levels'
import { World } from './world'

export function relay(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 5, yaw: 0 }

  // --- 1: two water mains, both clean, and the speed of it over the street ---
  const a = w.section(0, 0, 0, 0)
  a.roof(-7, 7, -9, 37, 0); a.gate(0, -5, 0, 14, -7, 'Start')
  a.box(-7, 7, 15, 15.8, 0, 1, 'red'); a.box(-7, 7, 27, 27.8, 0, 1, 'red')
  a.fast(0, 31, 0, 6, 10.4)
  a.tip(0, 0, 0, 9, 'relay', 'No move stands alone here: each one hands you to the next', 'No move stands alone here: each one hands you to the next')
  a.go(0, 12.7, 'hop'); a.go(0, 24.6, 'hop'); a.go(0, 37.2, 'jump')
  a.roof(-7, 7, 48.4, 86, -1.5); a.box(-3, 3, 48.34, 48.5, -4, -1.6, 'red')

  // --- 2: under the duct, up the plant, and off the top of it for a ledge ---
  a.go(0, 54, 'run', -1.5); a.gate(0, 53, -1.5, 14, -8.5, 'The mains')
  a.box(-6, 7, 67, 68.5, -0.35, 1.1, 'red'); a.box(-7, -6, 66.8, 68.7, -1.5, 1.2)
  a.box(-2.5, 2.5, 74, 76.8, -1.5, -0.2, 'red'); a.box(-2.5, 2.5, 77, 86, -1.5, 1.1, 'red')
  a.go(0, 64.3, 'slide', -1.5); a.go(0, 71.6, 'hop', -1.5); a.go(0, 75.4, 'hop', -0.2)
  a.go(0, 85.4, 'jump', 1.1)
  a.roof(-6, 6, 93.6, 118, 3.4); a.box(-3, 3, 93.54, 93.7, 0.8, 3.3, 'red')

  // --- 3: from wall to wall ---
  a.go(0, 101, 'run', 3.4); a.gate(0, 100, 3.4, 12, -2.5, 'The plant')
  const b = w.section(0, 3.4, -118, 0)
  b.box(2.6, 3.4, -2, 13, -9, 8, 'red'); b.box(-3.4, -2.6, 10, 26, -9, 8, 'red')
  b.go(1.2, -8); b.go(1.5, -1, 'jump'); b.go(2.5, 4, 'run', 1); b.go(2.2, 11, 'jump', 1); b.go(-2.5, 18, 'run', 1); b.go(-2.2, 25.6, 'jump', 1)
  b.roof(-5, 5, 36.9, 59, -0.6); b.box(-3, 3, 36.84, 37, -3.2, -0.7, 'red')

  // --- 4: round two corners, then turn and kick for the roof over the street ---
  b.go(0, 41, 'run', -0.6); b.gate(0, 43, -0.6, 10, -4.8, 'Both walls')
  const c = w.section(0, 2.8, -177, 0)
  c.box(2.6, 3.4, -2, 10, -11, 8, 'red'); c.box(-9, 3.4, 10, 26, -11, 8, 'red')
  c.roof(-16.5, -6.6, -2, 6.4, -0.4); c.box(-6.7, -6.54, 0, 6, -3, -0.5, 'red') // or straight off the first wall, to a roof that is only just there
  c.go(1.2, -8); c.go(1.5, -1, 'jump')
  w.way = 'main'
  c.go(2.5, 4, 'run', 1); c.go(1.6, 8.8, 'run', 1); c.go(-7.6, 9.5, 'run', 1)
  c.go(-9.5, 11.4, 'run', 1); c.go(-9.4, 15.5, 'turn', 1); c.go(-20, 17, 'run', 0)
  w.way = 'short'
  c.go(2.4, 3, 'turn', 1); c.go(-9, 4, 'run', -0.4); c.go(-15.9, 5.9, 'jump', -0.4); c.go(-22, 14.5)
  w.way = 'both'

  // --- 5: up the chimney ---
  const d = w.section(-18.4, 2.8, -194, 90)
  d.roof(-5, 5, 0, 34, 0); d.box(-3, 3, -0.06, 0.1, -2.6, -0.1, 'red')
  d.go(0, 11); d.gate(0, 11, 0, 10, -4.5, 'The corners')
  d.roof(-6, 6, 34, 62, 10.6); d.box(-1.6, 1.6, 33.92, 34.1, 0, 10.4, 'red')
  d.box(-2.4, 2.4, 28.8, 29.6, 3.2, 10, 'wall'); d.box(-1.6, 1.6, 29.5, 29.68, 3.3, 9.8, 'red')
  for (const k of [-2.4, 2]) d.box(k, k + 0.4, 28.8, 29.6, 0, 3.2, 'duct')
  d.go(0, 24); d.go(0, 32.4, 'kick'); d.go(0, 30, 'again', 5); d.go(0, 37, 'run', 10.6)

  // --- 6: a cable down, let go at the end of it, and roll ---
  d.go(0, 44, 'run', 10.6); d.gate(0, 43, 10.6, 12, -8, 'The chimney')
  for (const r of [-2.5, 2.2]) d.box(r, r + 0.3, 56, 56.3, 10.6, 14.2, 'duct')
  d.box(-2.5, 2.5, 56, 56.3, 13.9, 14.2, 'duct')
  d.zip(0, 56.2, 13.9, 0, 98, 4)
  d.box(-3, 3, 98.2, 98.5, 7.4, 7.7, 'duct'); for (const r of [-3, 2.7]) d.box(r, r + 0.3, 98.2, 98.5, -60, 7.7, 'duct') // high enough to let go early under
  d.go(0, 59.6, 'jump', 10.6); d.go(0, 94.6, 'let', 2); d.go(0, 111, 'roll', -4)
  d.roof(-5, 5, 105, 130, -4); d.box(-3, 3, 104.94, 105.1, -6.6, -4.1, 'red')

  // --- 7: down the glass, and take that speed along a wall ---
  d.go(0, 114, 'run', -4); d.gate(0, 116, -4, 10, -20, 'The cable')
  const e = w.section(-18.4 - 130, -1.2, -194, 90)
  e.box(-4, 4, 0, 22, -46, -4, 'slope', -8); e.roof(-4, 4, 22, 26, -8)
  e.go(0, -1, 'slide'); e.go(1, 25, 'jump', -8)
  e.box(2.6, 3.4, 29.5, 50, -18, 1, 'red'); e.go(2.5, 33, 'run', -7); e.go(2.2, 49, 'jump', -7)
  e.roof(-5, 5, 63, 93, -9); e.box(-3, 3, 62.94, 63.1, -11.6, -9.1, 'red')

  // --- 8: vault, slide, leap for the wall, turn, kick, climb, turn, kick ---
  e.go(0, 71, 'run', -9); e.gate(0, 70, -9, 10, -22, 'The glass')
  e.box(-5, 5, 79, 79.8, -9, -8, 'red'); e.go(0, 76.7, 'hop', -9)
  e.box(-4, 5, 89, 90.5, -7.85, -6.4, 'red'); e.box(-5, -4, 88.8, 90.7, -9, -6.3)
  e.go(0, 86, 'slide', -9)
  const h = w.section(e.at(0, 97).x, -10.2, -194, 90)
  h.go(0.6, -4.2, 'jump'); h.go(2.4, 4, 'run', 1); h.go(2.2, 10.5, 'turn', 1); h.go(-5, 13, 'again', 3); h.go(6, 13, 'run', 6.4)
  h.box(-3.4, -2.6, 0, 20, -9, 8, 'red')
  h.roof(2.6, 13, 0, 42, 6.4); h.box(2.52, 2.7, 0, 20, -8, 6.2, 'red')

  // --- 9: over one more, and off the end of the world ---
  h.gate(8, 17, 6.4, 10, -14, 'The turn'); h.box(2.6, 13, 31, 31.8, 6.4, 7.4, 'red')
  h.go(8, 19, 'run', 6.4); h.go(8, 28.7, 'hop', 6.4); h.go(8, 41.7, 'jump', 6.4); h.go(8, 59, 'roll', -7)
  h.roof(-2, 18, 57.6, 90, -7)
  h.go(8, 70, 'run', -7); h.gate(8, 72, -7, 20, -20, 'The relay'); h.go(8, 82, 'run', -7)
  dress(w, 47, 8, 2.6)
  return w
}
