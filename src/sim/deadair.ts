// Dead air: past the expert course. The needle asks for one exact press at a time; here they come in chains, over nothing,
// and the ones that matter leave six to ten hundredths of a second (docs/LIMITS.md). Everything is still the plain rules:
// tests/deadair.test.ts has the bot make every leg from its own checkpoint, and with its hand a little off.
import { dress } from './levels'
import { World } from './world'

export function deadair(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 5, yaw: 0 }
  type Part = ReturnType<World['section']>
  /** a roof to land on, with the edge you catch if you only just make it */
  const land = (s: Part, half: number, f0: number, f1: number, y: number) => { s.roof(-half, half, f0, f1, y); s.box(-half + 1, half - 1, f0 - 0.06, f0 + 0.1, y - 2.6, y - 0.1, 'red') }

  // --- 1: four clean vaults, and a street only that speed will clear ---
  const a = w.section(0, 0, 0, 0)
  a.roof(-5, 5, -9, 42.4, 0); a.gate(0, -5, 0, 10, -5.5, 'Start')
  a.tip(0, 0, 0, 9, 'deadair', 'Every vault clean, or you will not reach', 'Every vault clean, or you will not reach')
  for (const f of [10, 18.6, 27.2, 35.8]) { a.box(-5, 5, f, f + 0.8, 0, 1, 'red'); a.go(0, f - 2.4, 'hop') }
  a.fast(0, 40, 0, 4, 11.2); a.go(0, 43.55, 'jump')
  land(a, 5, 56, 80, -1.5)

  // --- 2: the stones. Too thin to catch: land on every one, and leave from the end of it ---
  const b = w.section(0, -1.5, -80, 0)
  b.gate(0, -17, 0, 10, -7, 'Four clean')
  b.go(0, -15, 'run'); b.go(0, 0.95, 'jump')
  let f = 0
  for (let i = 0; i < 5; i++) { b.box(-0.9, 0.9, f + 9.4, f + 11.1, -0.4 * i - 0.75, -0.4 * (i + 1), 'roof'); b.box(-0.3, 0.3, f + 10.2, f + 10.8, -40, -0.4 * i - 0.75, 'duct'); f += 11.1; b.go(0, f + 0.95, 'jump', -0.4 * (i + 1)) }
  land(b, 5, f + 11.8, f + 36, -3)

  // --- 3: four walls, side to side. Every kick is faster than the last, and the street at the end needs all of it ---
  const c = w.section(0, -4.5, -80 - f - 36, 0)
  c.gate(0, -17, 0, 10, -13, 'The stones'); c.go(0, -15, 'run'); c.go(1.5, 0.6, 'jump')
  for (let i = 0; i < 4; i++) {
    const k = i % 2 ? -1 : 1, at = 2 + i * 13
    c.box(k > 0 ? 3.25 : -4.05, k > 0 ? 4.05 : -3.25, at, at + 10.5, -9, 8, 'red')
    c.go(2.95 * k, at + 3.5, 'run', 1); c.go(2.75 * k, at + (i === 3 ? 11.7 : 11), 'jump', 1)
  }
  land(c, 5, 68.9, 91, -5)

  // --- 4: round the corners, across, up, back over your own head on to the roof, and off the far end of it ---
  const d = w.section(0, -9.5, c.at(0, 91).z, 0)
  d.gate(0, -17, 0, 10, -5, 'Side to side'); d.go(0, -15, 'run'); d.go(1.4, 0.6, 'jump')
  d.box(2.6, 3.4, 1, 10, -11, 8, 'red'); d.box(-7, 3.4, 10, 46, -11, 6.2, 'roof'); d.box(-6.9, 2.6, 9.9, 10.1, -8, 6, 'red'); d.box(-7.1, -6.9, 10.1, 22, -8, 6, 'red')
  d.box(-14.4, -13.6, 10, 23, -9, 9, 'red')
  d.go(2.5, 5, 'run', 1); d.go(1.6, 8.8, 'run', 1); d.go(-5.6, 9.5, 'run', 1)
  d.go(-7.5, 11.4, 'run', 1); d.go(-7.4, 15.5, 'turn', 1); d.go(-16, 17, 'again', 3); d.go(-3, 17, 'run', 6.2)
  d.box(-7, 3.4, 27, 27.8, 6.2, 7.2, 'red'); d.box(-7, 3.4, 36, 36.8, 6.2, 7.2, 'red')
  d.go(-2, 19, 'run', 6.2); d.go(-2, 24.6, 'hop', 6.2); d.go(-2, 33.6, 'hop', 6.2); d.go(-2, 47.1, 'jump', 6.2)

  // --- 5: up the chimney ---
  const e = w.section(-2, -3.3, d.at(0, 46).z, 0)
  land(e, 5, 12.7, 32, -1)
  e.gate(0, 18, -1, 10, -36, 'The corners')
  e.go(0, 19, 'run', -1)
  e.roof(-6, 6, 32, 60, 13.4); e.box(-1.4, 1.4, 31.92, 32.1, -1, 13.2, 'red')
  e.box(-2.2, 2.2, 26.6, 27.4, 2.2, 17, 'wall'); e.box(-1.4, 1.4, 27.3, 27.48, 2.3, 15, 'red')
  for (const k of [-2.2, 1.8]) e.box(k, k + 0.4, 26.6, 27.4, -1, 2.2, 'duct')
  e.go(0, 30.4, 'kick', -1); for (let i = 0; i < 3; i++) e.go(0, i % 2 ? 32.5 : 26.6, 'again', 4 + 3 * i); e.go(0, 39, 'run', 13.4)

  // --- 6: two dives, and the second starts the moment you are out of the first roll ---
  e.go(0, 60.9, 'jump', 13.4); e.roof(-3, 3, 70, 80, -4); e.go(0, 76, 'roll', -4); e.go(0, 81.1, 'jump', -4)
  e.roof(-3, 3, 93.1, 102, -16); e.go(0, 97, 'roll', -16); e.go(0, 103.2, 'jump', -16)
  land(e, 5, 113.7, 136, -17)

  // --- 7: glass, glass, and a cable to catch at the end of it ---
  const g = w.section(-2, -20.3, e.at(0, 136).z, 0)
  g.gate(0, -14, 0, 10, -40, 'Two dives'); g.go(0, -10, 'run')
  g.box(-4, 4, 0, 24, -46, -5, 'slope', -10); g.roof(-4, 4, 24, 27, -10); g.go(0, -1, 'slide'); g.go(0, 27.9, 'jump', -10)
  g.roof(-4, 4, 43.2, 52, -11.5); g.box(-4, 4, 52, 76, -46, -16.5, 'slope', -10); g.roof(-4, 4, 76, 79, -21.5); g.go(0, 51, 'slide', -11.5); g.go(0, 79.9, 'jump', -21.5)
  g.zip(0, 89.4, -18, 0, 126, -24); g.go(0, 124, 'let', -26)
  land(g, 5, 139.3, 164, -29)

  // --- 8: all of it, and none of it twice ---
  const h = w.section(-2, -49.3, g.at(0, 164).z, 0)
  h.gate(0, -19, 0, 10, -26, 'Glass and wire'); h.go(0, -18, 'run')
  h.roof(-5, 5, 0, 13, 0)
  h.box(-5, 5, -4, -3.2, 0, 1, 'red'); h.go(0, -6.4, 'hop')
  h.box(-5, 5, 7, 8.5, 1.15, 2.6, 'red'); h.go(0, 4, 'slide')
  const j = w.section(-2, -48.9, h.at(0, 17.2).z, 0)
  j.go(0.6, -4.2, 'jump'); j.go(2.4, 4, 'run', 1); j.go(2.2, 10.5, 'turn', 1); j.go(-5, 13, 'again', 3); j.go(6, 13, 'run', 6.4)
  j.box(-3.4, -2.6, 0, 20, -9, 8, 'red'); j.roof(2.6, 13, 0, 46, 6.4); j.box(2.52, 2.7, 0, 20, -8, 6.2, 'red')
  j.box(2.6, 13, 31, 31.8, 6.4, 7.4, 'red'); j.go(8, 19.5, 'run', 6.4); j.go(8, 28.7, 'hop', 6.4); j.go(8, 46.6, 'jump', 6.4)
  j.roof(5, 11, 58.6, 67, -10); j.go(8, 62, 'roll', -10); j.go(9.4, 67.6, 'jump', -10)
  j.box(11.4, 12.2, 70.3, 79.5, -20, 0, 'red'); j.box(4, 4.8, 83.5, 92.5, -20, 0, 'red')
  j.go(11.1, 74, 'run', -9); j.go(10.9, 80.4, 'jump', -9); j.go(5.1, 85.6, 'run', -9); j.go(5.3, 93.75, 'jump', -9)
  j.roof(-2, 18, 107.35, 130, -13); j.box(0, 16, 107.29, 107.45, -15.6, -13.1, 'red')
  j.gate(8, 112, -13, 20, -26, 'Dead air'); j.go(8, 111, 'run', -13); j.go(8, 122, 'run', -13)
  dress(w, 77, 8, 2.6)
  return w
}
