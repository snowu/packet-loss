// The way down: the first course. Every basic move once, always lower than the last, and nothing that needs a turn round.
// Wide roofs and short gaps: no press has less than a third of a second.
import { dress } from './levels'
import { World } from './world'

export function down(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 4, yaw: 0 }

  // --- vault, jump, slide, and along a wall ---
  const a = w.section(0, 0, 0, 0)
  a.gate(0, -4, 0, 14, -12, 'Start')
  a.roof(-7, 7, -9, 30, 0)
  a.box(-7, 7, 15, 15.8, 0, 1, 'red')
  a.tip(0, 8, 0, 4, 'vault', '<kbd>Space</kbd> as you reach it to vault clean', '<b>Jump</b> as you reach it to vault clean')
  a.tip(0, 23, 0, 4, 'jump', 'Hold <kbd>Space</kbd> at the edge for a full leap', 'Hold <b>Jump</b> at the edge for a full leap')
  a.tip(0, 45, -1, 4, 'slide', '<kbd>Shift</kbd> to slide under', '<b>Slide</b> to go under')
  a.tip(0, 58, -1, 4, 'wall', 'Jump at the wall and keep running along it, then <kbd>Space</kbd> to kick off', 'Jump at the wall and keep running along it, then <b>Jump</b> to kick off')
  a.go(0, 12.7, 'hop'); a.go(0, 29.3, 'jump')
  a.roof(-7, 7, 36.5, 70, -1)
  a.gate(0, 41, -1, 14, -13, 'The gap')
  a.box(-7, 7, 53, 54.4, 0.15, 1.6, 'red'); for (const k of [-7, 5.6]) a.box(k, k + 1.4, 52.8, 54.6, -1, 1.7)
  a.go(0, 44, 'run', -1); a.go(0, 50.6, 'slide', -1); a.go(0.8, 62, 'run', -1); a.go(1.2, 68.9, 'jump', -1)
  a.box(2.6, 3.4, 68, 87, -9, 6.5, 'red')
  a.go(2.4, 75, 'run', -1); a.go(2, 84.3, 'jump', -1)
  a.roof(-7, 7, 85, 114, -1.6)
  a.gate(0, 90, -1.6, 14, -14, 'The wall')
  a.fence(-7, 7, 97, -1.6); a.go(0, 97, 'run', -1.6)

  // --- east, down the cable ---
  const e = a.at(7, 105), b = w.section(e.x, -1.6, e.z, -90)
  for (const r of [-2.5, 2.2]) b.box(r, r + 0.3, -6.2, -5.9, 0, 3.6, 'duct')
  b.box(-2.5, 2.5, -6.2, -5.9, 3.3, 3.6, 'duct')
  b.zip(0, -6, 3.3, 0, 51, -5.6)
  b.tip(-4, -7, 0, 6, 'zip', 'Jump at a cable to ride it', 'Jump at a cable to ride it')
  b.go(0, -7); b.go(0, -2.4, 'jump'); b.go(0, 50, 'run', -9)
  b.roof(-6, 6, 43, 78, -9)
  for (const r of [-1, 0.75]) b.box(r, r + 0.25, 50.9, 51.2, -9, -5.5, 'duct')
  b.box(-1, 1, 50.9, 51.2, -5.7, -5.45, 'duct')
  b.gate(0, 55, -9, 12, -36, 'The cable')
  b.box(-6, 6, 66, 66.8, -9, -8, 'red')
  b.go(0, 63.7, 'hop', -9); b.go(0, 77.3, 'jump', -9)

  // --- down the glass, a leap off the end of it, and a long drop to finish ---
  b.roof(-6, 6, 85, 101, -10.5)
  b.go(0, 90, 'run', -10.5); b.go(0, 98.5, 'slide', -10.5)
  b.tip(0, 92, -10.5, 4, 'glass', '<kbd>Shift</kbd> onto the glass, then <kbd>Space</kbd> at the bottom', '<b>Slide</b> onto the glass, then <b>Jump</b> at the bottom')
  b.box(-5, 5, 101, 127, -56, -15.5, 'slope', -10)
  b.roof(-5, 5, 127, 130, -20.5)
  b.go(0, 129.4, 'jump', -20.5)
  b.roof(-8, 8, 138, 170, -23)
  b.gate(0, 148, -23, 16, -42, 'The glass')
  b.box(-8, 8, 156, 157.4, -21.85, -20.4, 'red'); for (const k of [-8, 6.6]) b.box(k, k + 1.4, 155.8, 157.6, -23, -20.3)
  b.go(0, 153.4, 'slide', -23); b.go(0, 169.3, 'jump', -23); b.go(0, 182, 'roll', -33)
  b.roof(-10, 10, 175, 226, -33)
  b.box(-4, 4, 194.2, 195, -33, -32, 'red'); b.go(0, 191.5, 'hop', -33)
  b.box(-10, -4, 192.6, 197, -33, -30.6); b.box(4, 10, 192.6, 197, -33, -31.7, 'red') // over the low one is a way too
  b.gate(0, 205, -33, 20, -48, 'The way down'); b.go(0, 219, 'run', -33)
  dress(w, 13, 8, 2.8)
  return w
}
