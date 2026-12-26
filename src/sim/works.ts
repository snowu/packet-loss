// The works: roofs full of plant. The low line runs through it, over pipes, under ducts and round the fences;
// the high line runs over it, up low units as steps and across the tops of the big ones. High is quicker, and asks for more.
import { dress } from './levels'
import { World } from './world'

export function works(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 4, yaw: 0 }
  const s = w.section(0, 0, 0, 0)
  /** a big unit to run on, and the low one before it that is the step up */
  const unit = (r0: number, r1: number, f0: number, f1: number, y: number, h = 2.6) => s.box(r0, r1, f0, f1, y, y + h, 'red')
  const step = (r0: number, r1: number, f: number, y: number) => s.box(r0, r1, f - 3, f - 0.2, y, y + 1.3, 'red')
  const pipe = (r0: number, r1: number, f: number, y: number) => s.box(r0, r1, f, f + 0.8, y, y + 1, 'red')
  /** a duct to slide beneath, its near end on a plinth, the other on whatever is there */
  const duct = (r0: number, r1: number, f: number, y: number) => { s.box(r0 + 1, r1, f, f + 1.5, y + 1.15, y + 2.6, 'red'); s.box(r0, r0 + 1, f - 0.2, f + 1.7, y, y + 2.7) }

  // --- intake: under and over, or up two steps and along the top ---
  s.gate(0, -4, 0, 18, -14, 'Start')
  s.roof(-9, 9, -9, 42, 0)
  step(1.5, 6.5, 15, 0); unit(1.5, 6.5, 15, 28, 0); unit(1.5, 6.5, 33.5, 42, 0)
  duct(-9, 1.5, 20, 0); pipe(-9, 1.5, 32, 0)
  s.tip(0, 2, 0, 6, 'high', 'Low units are steps: hop up, and run along the top. Or stay down, and go under', 'Low units are steps: hop up, and run along the top. Or stay down, and go under')
  s.roof(-9, 9, 49, 84, 0); s.roof(2, 9, 51, 84, 2.8)
  s.fence(-9, 2, 58, 0, -3.5); duct(-9, 2, 66, 0); pipe(-9, 2, 75, 0); pipe(2, 9, 66, 2.8)
  s.box(-5, -2, 83.94, 84.1, 0, 4.5, 'red')
  w.way = 'main'
  s.go(-3.8, 9); s.go(-3.8, 17.6, 'slide'); s.go(-3.8, 29.6, 'hop'); s.go(-3.6, 41.2, 'jump'); s.go(-3.5, 58); s.go(-3.5, 63.5, 'slide'); s.go(-3.5, 72.6, 'hop'); s.go(-3.5, 82.6, 'jump')
  w.way = 'short'
  s.go(4, 4); s.go(4, 9.7, 'hop'); s.go(4, 13.4, 'hop', 1.3); s.go(4, 27.3, 'jump', 2.6); s.go(4, 41.3, 'jump', 2.6); s.go(4, 56, 'run', 2.8); s.go(4, 63.6, 'hop', 2.8); s.go(4, 82.8, 'jump', 2.8)
  w.way = 'both'

  // --- the fans: three of them in a row ---
  s.roof(-9, 9, 84, 122, 4.6)
  s.gate(0, 88, 4.6, 18, -12, 'Intake')
  step(1.5, 6.5, 97, 4.6); unit(1.5, 6.5, 97, 103, 4.6); unit(1.5, 6.5, 107, 112.5, 4.6); unit(1.5, 6.5, 116.5, 122, 4.6)
  s.fence(-9, 1.5, 99.5, 4.6, -4); pipe(-9, 1.5, 109, 4.6)
  s.roof(-9, 9, 130, 172, -3.5)
  w.way = 'main'
  s.go(-4, 90, 'run', 4.6); s.go(-4, 99.5, 'run', 4.6); s.go(-4, 106.7, 'hop', 4.6); s.go(-4, 121.2, 'jump', 4.6); s.go(-4, 137, 'roll', -3.5); s.go(-3.8, 146, 'run', -3.5)
  w.way = 'short'
  s.go(4, 87, 'run', 4.6); s.go(4, 91.7, 'hop', 4.6); s.go(4, 95.4, 'hop', 5.9); s.go(4, 102.3, 'jump', 7.2); s.go(4, 111.8, 'jump', 7.2); s.go(4, 121.3, 'jump', 7.2); s.go(4, 139, 'roll', -3.5)
  w.way = 'both'

  // --- the pens: through one gate and across to the next, or over the first and straight on ---
  s.gate(0, 143.5, -3.5, 18, -20, 'The fans')
  s.fence(-9, 9, 156, -3.5, -3.6); s.fence(-9, 9, 165, -3.5, 3)
  step(1.5, 6.5, 152.6, -3.5); unit(1.5, 6.5, 152.6, 155.8, -3.5, 2.5)
  w.way = 'main'
  s.go(-3.6, 156.5, 'run', -3.5); s.go(2.8, 164.6, 'run', -3.5)
  w.way = 'short'
  s.go(4, 147.3, 'hop', -3.5); s.go(4, 151, 'hop', -2.2); s.go(4, 155.1, 'jump', -1); s.go(3.8, 165, 'run', -3.5)
  w.way = 'both'

  // --- along the side of the tank, to the last of it ---
  s.box(5, 5.8, 170, 190, -12, 4, 'red')
  s.go(3.8, 171.2, 'jump', -3.5); s.go(4.8, 178, 'run', -2.6); s.go(4.4, 187.4, 'jump', -2.6)
  s.roof(-9, 9, 189, 228, -4.5)
  s.gate(0, 194, -4.5, 18, -20, 'The pens')
  step(1.5, 6.5, 204, -4.5); unit(1.5, 6.5, 204, 209, -4.5); s.box(1.5, 6.5, 209, 228, -4.5, -0.6, 'red')
  duct(-9, 1.5, 206, -4.5); pipe(-9, 1.5, 216, -4.5)
  s.roof(-9, 9, 232.5, 264, -1.4); s.box(-6, -1, 232.44, 232.6, -4.4, -1.5, 'red')
  w.way = 'main'
  s.go(-1, 194, 'run', -4.5); s.go(-3.5, 203.6, 'slide', -4.5); s.go(-3.5, 213.6, 'hop', -4.5); s.go(-3.5, 227.3, 'jump', -4.5)
  w.way = 'short'
  s.go(4, 194, 'run', -4.5); s.go(4, 198.7, 'hop', -4.5); s.go(4, 202.4, 'hop', -3.2); s.go(4, 207.4, 'hop', -1.9); s.go(4, 227.3, 'jump', -0.6)
  w.way = 'both'
  s.go(0, 243, 'run', -1.4); s.gate(0, 248, -1.4, 18, -18, 'The works'); s.go(0, 257, 'run', -1.4)
  dress(w, 31, 6, 2.6)
  return w
}
