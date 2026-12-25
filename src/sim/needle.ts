// The needle: the expert course. Built to docs/LIMITS.md, so that the presses that matter leave between a tenth
// and a sixth of a second. Short legs, a checkpoint before each, and no way to be lucky.
import { dress } from './levels'
import { World } from './world'

export function needle(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 5, yaw: 0 }

  // --- 1: a clean vault, then as far as a sprint will carry you ---
  const a = w.section(0, 0, 0, 0)
  a.roof(-6, 6, -9, 30, 0); a.gate(0, -5, 0, 12, -5.5, 'Start')
  a.box(-6, 6, 11.4, 12.2, 0, 1, 'red'); a.box(-6, 6, 20.4, 21.2, 0, 1, 'red')
  a.tip(0, 0, 0, 9, 'edge', 'Vault clean, and leave the jump to the very last step', 'Vault clean, and leave the jump to the very last step')
  a.fast(0, 25, 0, 5, 10.6)
  a.go(0, 9.1, 'hop'); a.go(0, 18.1, 'hop'); a.go(0, 30.7, 'jump')
  a.roof(-5, 5, 42.3, 74, -1.5); a.box(-3, 3, 42.24, 42.4, -4, -1.6, 'red')

  // --- 2: out of a slide at the very edge ---
  a.go(0, 49, 'run', -1.5); a.gate(0, 48, -1.5, 10, -8, 'The edge')
  a.box(-3.3, 3.3, 71, 72.5, -0.35, 1.1, 'red'); for (const k of [-1, 1]) a.box(k > 0 ? 3.3 : -5, k > 0 ? 5 : -3.3, 71, 72.5, -1.5, 1.1)
  a.go(0, 68, 'slide', -1.5); a.go(0, 74.6, 'jump', -1.5)
  a.fast(0, 71, -1.5, 5, 10.8)
  a.roof(-5, 5, 86.9, 112, -4); a.box(-3, 3, 86.84, 87, -6.6, -4.1, 'red')

  // --- 3: along one wall, across to the next, and off the very end of it ---
  a.go(0, 95, 'run', -4); a.gate(0, 94, -4, 10, -8.4, 'The bar')
  const b = w.section(0, -4, -112, 0)
  b.box(2.6, 3.4, -2, 13, -9, 8, 'red'); b.box(-3.4, -2.6, 10, 25, -9, 8, 'red')
  b.go(1.2, -8); b.go(1.5, -1, 'jump'); b.go(2.5, 4, 'run', 1); b.go(2.2, 11, 'jump', 1); b.go(-2.5, 18, 'run', 1); b.go(-2.2, 26.2, 'jump', 1)
  b.roof(-5, 5, 37.8, 60, -0.6); b.box(-3, 3, 37.74, 37.9, -3.2, -0.7, 'red')

  // --- 4: round two corners, turn, and kick across the street ---
  b.go(0, 41, 'run', -0.6); b.gate(0, 40, -0.6, 10, -4.8, 'Two walls')
  const c = w.section(0, -4.6, -172, 0)
  c.box(2.6, 3.4, -2, 10, -11, 8, 'red'); c.box(-9, 3.4, 10, 26, -11, 8, 'red')
  c.go(1.2, -8); c.go(1.5, -1, 'jump'); c.go(2.5, 4, 'run', 1); c.go(1.6, 8.8, 'run', 1); c.go(-7.6, 9.5, 'run', 1)
  c.go(-9.5, 11.4, 'run', 1); c.go(-9.4, 15.5, 'turn', 1); c.go(-18, 17, 'run', 0)
  c.box(-34.1, -18.6, 16.2, 17.8, -0.5, 0, 'red'); for (const r of [-32, -22]) c.box(r - 0.4, r + 0.4, 16.6, 17.4, -60, -0.5, 'duct')

  // --- 5: up between the towers, three kicks ---
  const d = w.section(-18.6, -4.6, -189, 90)
  d.go(0, 8); d.gate(0, 7, 0, 6, -4, 'The street')
  d.roof(-6, 6, 15, 27, 0)
  d.roof(-6, 6, 27, 48, 15)
  d.box(-1.4, 1.4, 26.92, 27.1, 0, 14.8, 'red')
  d.box(-2.2, 2.2, 22, 22.8, 3.2, 18.6, 'wall'); d.box(-1.4, 1.4, 22.7, 22.88, 3.3, 16.5, 'red')
  for (const k of [-2.2, 1.8]) d.box(k, k + 0.4, 22, 22.8, 0, 3.2, 'duct')
  d.go(0, 16); d.go(0, 25.4, 'kick'); d.go(0, 22, 'again', 5); d.go(0, 27.5, 'again', 8); d.go(0, 22, 'again', 11); d.go(0, 34, 'run', 15)

  // --- 6: a long way down, roll, and off again ---
  d.gate(0, 33, 15, 12, -7, 'The chimney')
  d.go(0, 47.3, 'jump', 15); d.go(0, 64, 'roll', -2); d.go(0, 67.5, 'jump', -2)
  d.roof(-4, 4, 56, 67, -2)
  d.roof(-5, 5, 78, 98, -3); d.box(-3, 3, 77.94, 78.1, -5.6, -3.1, 'red')

  // --- 7: down the glass, and the longest leap there is ---
  d.go(0, 84, 'run', -3); d.gate(0, 83, -3, 10, -18.5, 'The dive')
  const e = w.section(-18.6 - 98, -7.6, -189, 90)
  e.box(-4, 4, 0, 26, -46, -5, 'slope', -10); e.roof(-4, 4, 26, 29, -10)
  e.fast(0, 22, -9, 10, 13)
  e.go(0, -1, 'slide'); e.go(0, 30.3, 'jump', -10)
  e.roof(-5, 5, 44.8, 72, -11.5); e.box(-3, 3, 44.74, 44.9, -14.1, -11.6, 'red')

  // --- 8: a cable that stops short: ride it to the very end, and leap ---
  e.go(0, 53, 'run', -11.5); e.gate(0, 52, -11.5, 10, -23.5, 'The glass')
  for (const r of [-2.5, 2.2]) e.box(r, r + 0.3, 66, 66.3, -11.5, -7.9, 'duct')
  e.box(-2.5, 2.5, 66, 66.3, -8.2, -7.9, 'duct')
  e.zip(0, 66.2, -8.2, 0, 104, -14.6)
  e.box(-3, 3, 104.2, 104.5, -13.2, -12.9, 'duct'); for (const r of [-3, 2.7]) e.box(r, r + 0.3, 104.2, 104.5, -60, -12.9, 'duct')
  e.tip(0, 58, -11.5, 8, 'ride', 'Ride to the very end of the cable, then <kbd>Space</kbd>', 'Ride to the very end of the cable, then <b>Jump</b>')
  e.go(0, 69.6, 'jump', -11.5); e.go(0, 102, 'let', -17)
  e.roof(-5, 5, 115.6, 144, -19.5); e.box(-3, 3, 115.54, 115.7, -22.1, -19.6, 'red')

  // --- 9: all of it. Vault, slide, leap for the wall, turn, kick, climb, turn, kick, and one last drop ---
  e.go(0, 123, 'run', -19.5); e.gate(0, 122, -19.5, 10, -23.5, 'The cable')
  e.box(-5, 5, 131, 131.8, -19.5, -18.5, 'red'); e.go(0, 128.7, 'hop', -19.5)
  e.box(-3.3, 3.3, 141, 142.5, -18.35, -16.9, 'red'); for (const k of [-1, 1]) e.box(k > 0 ? 3.3 : -5, k > 0 ? 5 : -3.3, 141, 142.5, -19.5, -16.9)
  e.go(0, 138.2, 'slide', -19.5)
  const h = w.section(e.at(0, 148).x, -27.1, -189, 90)
  h.go(0.6, -4.2, 'jump'); h.go(2.4, 4, 'run', 1); h.go(2.2, 10.5, 'turn', 1); h.go(-5, 13, 'again', 3); h.go(6, 13, 'run', 6.4)
  h.box(-3.4, -2.6, 0, 20, -9, 8, 'red')
  h.roof(2.6, 13, 0, 44, 6.4); h.box(2.52, 2.7, 0, 20, -8, 6.2, 'red')
  h.box(2.6, 13, 31, 31.8, 6.4, 7.4, 'red')
  h.gate(8, 18, 6.4, 10, -9.5, 'The wall'); h.go(8, 19.5, 'run', 6.4); h.go(8, 28.7, 'hop', 6.4); h.go(8, 44.8, 'jump', 6.4); h.go(8, 63.5, 'roll', -6)
  h.roof(-2, 18, 60.6, 90, -6)
  h.go(8, 72, 'run', -6); h.gate(8, 74, -6, 20, -20, 'The needle'); h.go(8, 84, 'run', -6)
  dress(w, 31, 8, 2.6)
  return w
}
