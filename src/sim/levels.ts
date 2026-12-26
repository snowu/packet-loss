import { World } from './world'

/** Plant, vents and skylights on every roof, clear of the route and of anything already there. */
export function dress(w: World, seed: number, tries: number, keep: number) {
  let n = seed
  w.laid = Math.min(w.laid, w.solids.length)
  const rnd = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const off = (x: number, z: number) => {
    let d = Infinity
    for (const p of [...w.packets, ...w.homes]) d = Math.min(d, Math.hypot(x - p.x, z - p.z))
    for (const line of w.ways) for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)))
      d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t))
    }
    return d
  }
  for (const s of w.solids.filter((o) => o.look === 'tower')) {
    const top = s.y + s.h
    for (let i = 0; i < tries; i++) {
      const lx = (rnd() * 2 - 1) * (s.hx - 1.4), lz = (rnd() * 2 - 1) * (s.hz - 1.4), kind = rnd()
      const x = s.x + lx * s.c + lz * s.s, z = s.z - lx * s.s + lz * s.c
      const [a, b, h] = kind < 0.35 ? [1.3, 1.3, 1.1] : kind < 0.6 ? [0.7, 0.7, 1.9] : kind < 0.85 ? [2.2, 1.4, 0.7] : [1.8, 2.4, 2.3]
      const r = Math.hypot(a, b) / 2
      if (off(x, z) < keep + r || !w.clear(x, z, top + 0.05, top + 3, r + 0.7)) continue
      w.add(x, top, z, a, b, h, s.yaw, kind > 0.6 && kind < 0.85 ? 'glass' : 'prop')
    }
  }
}

/** The run: roof to roof across the district. Gates are checkpoints; the last one is the finish. */
export function course(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 4, yaw: 0 }

  // --- north, over the first roofs ---
  const a = w.section(0, 0, 0, 0)
  a.gate(0, -4, 0, 14, -14, 'Start')
  a.roof(-7, 7, -9, 34, 0)
  a.box(-7, 7, 13.7, 14.4, 0, 1, 'red')
  a.box(-4, 5, 24, 25.8, 0, 1.15, 'red')
  a.box(-6.9, -4.6, 22.5, 27, 0, 2.6)
  a.box(4.4, 6.6, 3, 6.5, 0, 2.2)
  a.go(0, 11.6, 'hop'); a.go(0, 21.9, 'hop'); a.go(0, 33.2, 'jump')
  a.roof(-8, 6, 39.5, 66, -0.6)
  a.box(-8, 6, 51, 52.6, 0.55, 2, 'red')
  a.box(-7.8, -6.4, 50.8, 52.8, -0.6, 2.1); a.box(4.6, 5.9, 50.8, 52.8, -0.6, 2.1)
  a.box(-7, -4, 58, 62, -0.6, 1.8)
  a.go(0, 41, 'run', -0.6); a.go(0, 48.6, 'slide', -0.6); a.go(0.3, 58, 'run', -0.6); a.go(1, 64.9, 'jump', -0.6)
  a.box(2.6, 3.4, 64, 82, -7, 6.5, 'red')
  a.go(2.4, 71, 'run', -0.6); a.go(2, 79.3, 'jump', -0.6)
  a.gate(0, 84, -1, 13, -14, 'Billboard')
  a.roof(-6, 7, 81, 103, -1)
  a.pad(0, 97.8, -1, 4)
  a.box(-5.6, -3.4, 90, 94, -1, 1.4); a.box(4, 6.5, 92, 97, -1, 1.1)
  a.go(0, 88, 'run', -1); a.go(0, 97.4, 'jump', -1); a.go(0, 106, 'run', 2.6)
  a.roof(-7, 7, 103, 122, 2.6)
  a.box(-6.5, -2.5, 116, 121, 2.6, 6.2)

  // --- east, down the cable ---
  const e = a.at(7, 113), b = w.section(e.x, 2.6, e.z, -90)
  b.box(2.2, 2.5, -6.2, -5.9, 0, 3.6, 'duct'); b.box(-2.5, -2.2, -6.2, -5.9, 0, 3.6, 'duct'); b.box(-2.5, 2.5, -6.2, -5.9, 3.3, 3.6, 'duct')
  b.zip(0, -6, 3.3, 0, 51, -5.6)
  b.go(0, -7, 'run', 0); b.go(0, -2.4, 'jump'); b.go(0, 50, 'run', -9); 
  b.roof(-6, 6, 44, 72, -9)
  b.box(0.75, 1, 50.9, 51.2, -9, -5.5, 'duct'); b.box(-1, -0.75, 50.9, 51.2, -9, -5.5, 'duct'); b.box(-1, 1, 50.9, 51.2, -5.7, -5.45, 'duct')
  b.gate(0, 54, -9, 12, -24, 'Cable')
  b.box(-6, 6, 64.5, 65.4, -9, -8, 'red')
  b.box(3.4, 5.6, 55, 59, -9, -6.6)
  b.go(0, 62.4, 'hop', -9); b.go(-0.8, 71.2, 'jump', -9)
  b.box(-3.2, -2.4, 71.5, 86, -20, -2, 'red'); b.box(2.4, 3.2, 83, 98, -20, -2, 'red')
  b.go(-2.1, 77, 'run', -8); b.go(-2, 83.2, 'jump', -8); b.go(2.1, 90.5, 'run', -8); b.go(1.8, 95.6, 'jump', -8)
  b.roof(-6, 6, 97, 112, -9)
  b.gate(0, 100, -9, 12, -32, 'Two walls')
  b.go(0, 104, 'run', -9); b.go(0, 111.2, 'jump', -9); b.go(0, 117.5, 'roll', -17)
  b.roof(-7, 9, 115, 156, -17)
  b.box(-7, 9, 137, 138.4, -15.85, -14.2, 'red')
  b.box(-6.9, -5, 136.8, 138.6, -17, -14.1); b.box(7, 8.9, 136.8, 138.6, -17, -14.1)
  b.box(-7, 9, 128, 129.4, -17, -16, 'red')
  b.go(0, 125.5, 'hop', -17); b.go(0, 134.6, 'slide', -17); b.go(0, 143, 'run', -17)

  // --- north again, down the glass ---
  const n = b.at(0, 147), c = w.section(n.x, -14.4, n.z, 0)
  c.gate(0, 4, 0, 12, -28, 'Drop')
  c.go(0, 5.8, 'jump'); c.go(0, 11, 'slide')
  c.roof(-5, 5, 9.5, 12, 0)
  c.box(-5, 5, 12, 38, -46, -5, 'slope', -10)
  c.go(0, 37, 'jump', -10)
  c.roof(-6, 6, 46.5, 70, -13)
  c.gate(0, 52, -13, 12, -28, 'Glass')
  c.roof(-6, 6, 70, 92, -8.6)
  c.box(-1.4, 1.4, 69.94, 70.1, -13, -8.7, 'red')
  c.fence(-6, 6, 60, -13, -1)
  c.go(-1, 60, 'run', -13); c.go(0, 68.6, 'jump', -13); c.go(0, 73, 'run', -8.6)
  c.gate(0, 74, -8.6, 12, -24, 'Climb')
  c.box(-6, 6, 79.5, 80.2, -8.6, -7.6, 'red'); c.box(-6, 6, 86, 87.5, -8.6, -7.5, 'red')
  c.go(0, 77.2, 'hop', -8.6); c.go(0, 83.8, 'hop', -8.6); c.go(0, 91.2, 'jump', -8.6)
  c.roof(-5, 5, 97, 112, -9.4)
  c.pad(0, 108.5, -9.4, 4)
  c.go(0, 100, 'run', -9.4); c.go(0, 108, 'jump', -9.4); c.go(0, 122, 'roll', -13)
  c.roof(-9, 9, 121.5, 156, -13.5)
  c.gate(0, 126, -13.5, 18, -30, 'Long drop')
  c.box(-3.5, 3.5, 131.6, 132.4, -13.5, -12.5, 'red')
  c.box(-9, -3.5, 130, 135, -13.5, -11.3, 'red'); c.box(3.5, 9, 130.6, 133.6, -13.5, -11.6)
  c.go(0, 129, 'hop', -13.5)

  // --- west, climbing back into the light ---
  const m = c.at(0, 141), d = w.section(m.x, -27.9, m.z, 90)
  d.box(8, 13, -8, 0, 0, 2.4)
  d.go(0, 1); d.go(0, 8.3, 'jump')
  d.roof(-5, 5, 14, 34, 0.6)
  d.box(-5, 5, 20, 20.7, 0.6, 1.6, 'red')
  d.pad(0, 30.5, 0.6, 4)
  d.go(0, 17.7, 'hop', 0.6); d.go(0, 30, 'jump', 0.6); d.go(0, 42, 'run', 5.6)
  d.roof(-6, 6, 36.5, 60, 5.6)
  d.gate(0, 40, 5.6, 12, -10, 'High roof')
  d.box(-6, 6, 48, 49.6, 6.75, 8.2, 'red')
  d.box(-5.9, -4.2, 47.8, 49.8, 5.6, 8.3); d.box(4.2, 5.9, 47.8, 49.8, 5.6, 8.3)
  d.go(0, 45.6, 'slide', 5.6); d.go(0.6, 59, 'jump', 5.6)
  d.box(2.4, 3.2, 59.5, 73, -8, 13, 'red'); d.box(-3.2, -2.4, 70, 85.5, -8, 13, 'red'); d.box(2.4, 3.2, 82.5, 97, -8, 13, 'red')
  d.go(2.1, 65, 'run', 6.5); d.go(2, 70.4, 'jump', 6.5); d.go(-2.1, 77, 'run', 6.5); d.go(-2, 82.8, 'jump', 6.5); d.go(2.1, 89.5, 'run', 6.5); d.go(1.8, 94.6, 'jump', 6.5)
  d.roof(-6, 6, 96, 122, 4.8)
  d.gate(0, 100, 4.8, 12, -12, 'Three walls')
  d.box(-6, 6, 107, 108.6, 4.8, 5.9, 'red')
  d.box(-2.5, -2.2, 115.8, 116.1, 4.8, 8.4, 'duct'); d.box(2.2, 2.5, 115.8, 116.1, 4.8, 8.4, 'duct'); d.box(-2.5, 2.5, 115.8, 116.1, 8.1, 8.4, 'duct')
  d.zip(0, 116, 8.1, 0, 184, -1.2)
  d.go(0, 104.8, 'hop', 4.8); d.go(0, 118.8, 'jump', 4.8); d.go(0, 186, 'run', -4.5)
  d.roof(-11, 11, 176, 213.6, -4.6)
  d.box(-2.5, -2.2, 184, 184.3, -4.6, -1, 'duct'); d.box(2.2, 2.5, 184, 184.3, -4.6, -1, 'duct'); d.box(-2.5, 2.5, 184, 184.3, -1.3, -1, 'duct')
  d.gate(0, 192, -4.6, 22, -20, 'Second cable')
  // round the side of the last tower, then across the street to the roof beside it
  d.box(2.6, 16, 212, 225, -16, 4, 'red')
  d.tip(0, 200, -4.6, 9, 'corner', 'Run along the wall and look round the corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round the corner as you reach it to run on. <b>Jump</b> to kick off')
  d.go(0, 198, 'run', -4.6); d.go(1.4, 205, 'run', -4.6); d.go(1.5, 213, 'jump', -4.6); d.go(2.5, 218, 'run', -3.6); d.go(2.4, 224.4, 'run', -3.6); d.go(4.6, 225.4, 'run', -3.6); d.go(9, 225.4, 'jump', -3.6)
  d.roof(6, 26, 228.4, 256, -5.4)
  d.go(15, 238, 'run', -5.4)
  d.gate(15, 240, -5.4, 20, -20, 'Corner')
  d.box(17.6, 18.4, 253, 274, -16, 3, 'red')
  d.tip(15, 244, -5.4, 9, 'turnkick', 'Run along the wall, then <kbd>Q</kbd> and <kbd>Space</kbd> to kick straight across', 'Run along the wall, then <b>Turn</b> and <b>Jump</b> to kick straight across')
  d.go(16.2, 247, 'run', -5.4); d.go(16.5, 255, 'jump', -5.4); d.go(17.5, 260, 'run', -4.4); d.go(17.2, 269, 'turn', -4.4); d.go(9, 270.4, 'run', -4.8)
  d.roof(-14, 11.6, 266, 278, -4.8); d.box(11.5, 11.66, 267, 277, -7.3, -4.9, 'red')
  d.gate(2, 272, -4.8, 14, -20, 'Finish', true)
  d.go(0, 272, 'run', -4.8); d.go(-6, 272, 'run', -4.8)
  dress(w, 7, 9, 2.6)
  return w
}

/** Up through the towers and back down past the start. Every shortcut cuts off a detour, for a harder move. */
export function spire(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 5, yaw: 0 }
  const frame = (s: ReturnType<World['section']>, r: number, f: number, y0: number, y1: number) => {
    s.box(r - 2.5, r - 2.2, f, f + 0.3, y0, y1, 'duct'); s.box(r + 2.2, r + 2.5, f, f + 0.3, y0, y1, 'duct'); s.box(r - 2.5, r + 2.5, f, f + 0.3, y1 - 0.3, y1, 'duct')
  }

  // --- 1: up to the shelf. Plainly, round by the annexe; or along the board and straight up the face ---
  const a = w.section(0, 0, 0, 0)
  a.gate(0, -5, 0, 12, -14, 'Start')
  a.roof(-6, 6, -9, 29, 0)
  a.box(-6, 6, 8, 8.7, 0, 1, 'red')
  a.go(0, 5.9, 'hop')
  a.roof(-6, 6, 36, 67, 7)
  a.roof(10, 22, 12, 28, 2.2)
  a.roof(10, 22, 33.5, 50, 5)
  a.pad(16, 25.5, 2.2, 4)
  a.box(-6.9, -6.1, 20, 35.5, -8, 8, 'red')
  a.box(-5.5, -2.5, 35.94, 36.1, 0, 6.9, 'red')
  w.way = 'main'
  a.go(2, 14); a.go(5.2, 18, 'jump'); a.go(13, 20.5); a.go(16, 25, 'jump', 2.2); a.go(15.5, 38, 'run', 5); a.go(11, 44.5, 'jump', 5); a.go(3, 49, 'run', 7)
  w.way = 'short'
  a.go(-3.4, 16); a.go(-4.6, 24, 'jump'); a.go(-5.4, 29); a.go(-5.2, 32.2, 'jump'); a.go(-4, 38, 'run', 7); a.go(-1, 47, 'run', 7)
  w.way = 'both'
  a.gate(0, 46, 7, 13, -10, 'Shelf', true)

  // --- 2: up to the long roof. Plainly, the hoist and back over; or climb, turn, kick, climb again ---
  a.roof(-7, 7, 67, 92.5, 16.3)
  a.roof(3, 20, 97, 114, 11.4)
  a.box(-5.8, -1, 56.6, 62.6, 10.5, 11.4, 'wall')
  for (const r of [-5.8, -1.3]) for (const f of [56.6, 62.3]) a.box(r, r + 0.3, f, f + 0.3, 7, 10.5, 'duct')
  a.box(-4.6, -2.2, 66.94, 67.1, 7, 16.2, 'red')
  a.tip(-3, 56, 7, 7, 'kick', 'Run up the wall, <kbd>Q</kbd> to turn, <kbd>Space</kbd> to kick off to the ledge behind', 'Run up the wall, <b>Turn</b>, then <b>Jump</b> to kick off to the ledge behind')
  a.zip(9.8, 58, 9.9, 10.2, 101, 14.9)
  frame(a, 9.8, 57.4, 0, 10.2); frame(a, 10.5, 101, 11.4, 15.2)
  a.roof(8, 13, 54, 67, 6.4)
  a.pad(4.6, 99.7, 11.4, 3)
  w.way = 'main'
  a.go(3, 55, 'run', 7); a.go(5.4, 57.2, 'jump', 7); a.go(10, 63, 'run', 7); a.go(10.8, 106, 'run', 11.4); a.go(5, 109, 'run', 11.4); a.go(4.6, 100, 'jump', 11.4); a.go(4, 88, 'run', 16.3); a.go(0, 80, 'run', 16.3)
  w.way = 'short'
  a.go(-3, 53, 'run', 7); a.go(-3.4, 65.3, 'kick', 7); a.go(-3.4, 60, 'run', 11.4); a.go(-3.4, 58.3, 'run', 11.4); a.go(-3.4, 61.8, 'jump', 11.4); a.go(1.5, 73.4, 'run', 16.3)
  w.way = 'both'
  a.gate(0, 78, 16.3, 17, -1, 'Long roof', true)

  // --- 3, west: up to the crown. Plainly, wall, pad and climb; or spring to the high cable ---
  const o = a.at(-7, 79), b = w.section(o.x, 16.3, o.z, 90)
  b.box(2.6, 3.4, -1, 14.5, -8, 6, 'red')
  b.roof(-6, 6, 13.5, 30, 0)
  b.pad(-1, 27, 0, 4)
  b.roof(-6, 6, 33, 52, 4.4)
  b.roof(-6, 6, 52, 72, 9)
  b.box(-1.4, 1.4, 51.94, 52.1, 4.4, 8.9, 'red')
  b.pad(-3.6, -4.4, 0, 2.6)
  b.zip(-3.6, -3, 5.1, -3.2, 57, 12.3)
  frame(b, -3.6, -3.4, 0, 5.4); frame(b, -3.2, 57.2, 9, 12.6)
  w.way = 'main'
  b.go(0.4, -4); b.go(0.6, -1, 'jump'); b.go(2.2, 5); b.go(2, 12, 'jump'); b.go(-1, 19); b.go(-1, 26.6, 'jump'); b.go(0, 37, 'run', 4.4); b.go(0, 50.6, 'jump', 4.4); b.go(0, 55, 'run', 9)
  w.way = 'short'
  b.go(-3.6, -4.6, 'jump'); b.go(-3.2, 58, 'run', 9)
  w.way = 'both'
  b.gate(0, 59, 9, 13, -14, 'Crown', true)

  // --- 4: down to the yard roof. Plainly, the glass and round; or dive ---
  const c = w.section(-70, 25.3, -73, 180)
  c.box(-4, 4, 0.02, 0.2, -3, -0.1, 'red')
  c.box(-5, 5, 4.5, 30.5, -46, -5, 'slope', -10)
  c.roof(-6, 6, 37.5, 55, -12.5)
  const d = w.section(-64, 12.8, -27, -90)
  d.box(-3.4, -2.6, -1, 15.5, -8, 6, 'red')
  d.roof(-6, 6, 14.5, 32, -1)
  const y4 = w.section(-47, 7, -52, -90)
  y4.roof(-9, 12.5, -11, 11, 0)
  w.way = 'main'
  b.go(0, 62, 'run', 9); c.go(0, -1, 'jump'); c.go(0, 29.6, 'jump', -10); c.go(0, 43, 'run', -12.5); c.go(-2, 46.5, 'run', -12.5)
  d.go(-0.6, -0.9, 'jump'); d.go(-2.2, 6); d.go(-2, 12.6, 'jump'); d.go(0, 20, 'run', -1); d.go(-2, 22.5, 'run', -1); d.go(-5.4, 22.5, 'jump', -1); y4.go(6, -1.5, 'roll'); y4.go(0, 0)
  w.way = 'short'
  b.go(-3, 57, 'run', 9); b.go(-5.6, 54.4, 'jump', 9); y4.go(-3, -6, 'roll'); y4.go(-1, 0)
  w.way = 'both'
  b.tip(0, 62, 9, 9, 'dive', 'The glass is the easy way down. There is a roof far below the ledge, if you can roll', 'The glass is the easy way down. There is a roof far below the ledge, if you can roll')
  y4.gate(0, 0, 0, 16, -14, 'Yard roof', true)

  // --- 5, south past the start. Plainly, over the low roofs; or spring to the last cable ---
  y4.roof(-7, 7, 16, 34, -1.5)
  y4.go(0, 10.2, 'jump')
  const g = w.section(-22, 5.5, -45, 180)
  g.pad(-5, -3.4, 0, 3)
  g.zip(-5, -0.5, 5.1, -1, 72, -7.6)
  g.box(-5.15, -4.85, -1, -0.7, 0, 5.3, 'duct'); frame(g, -1, 72.2, -11.8, -7.3)
  g.roof(-6, 8, 5, 26, -2.5)
  g.box(-6, 8, 11, 11.8, -2.5, -1.5, 'red')
  g.box(-6, 8, 19, 20.4, -1.35, 0.2, 'red'); g.box(-6, -4.4, 18.8, 20.6, -2.5, 0.3); g.box(6.4, 8, 18.8, 20.6, -2.5, 0.3)
  g.box(3.4, 4.2, 25, 42, -12, 4, 'red')
  g.roof(-6, 8, 41, 58, -4)
  g.box(-6, 8, 49, 50.4, -4, -2.9, 'red')
  g.roof(-8, 10, 63, 98, -11.8)
  w.way = 'main'
  y4.go(0, 22, 'run', -1.5); g.go(1, -0.9, 'jump'); g.go(1, 8.8, 'hop', -2.5); g.go(1, 16.6, 'slide', -2.5); g.go(1.4, 25, 'jump', -2.5); g.go(3.1, 32); g.go(2.8, 39.6, 'jump'); g.go(1, 47, 'hop', -4); g.go(1, 57.2, 'jump', -4); g.go(1, 66, 'roll', -11.8)
  w.way = 'short'
  y4.go(0, 19, 'run', -1.5); g.go(-4.4, -6); g.go(-5, -3.6, 'jump'); g.go(-1, 74, 'run', -11.8)
  w.way = 'both'
  g.gate(1, 80, -11.8, 18, -26, 'Low roof')
  g.box(3.6, 4.4, 96, 109, -23, -2, 'red'); g.box(-5, 4.4, 109, 118, -23, -2, 'red')
  g.tip(1, 86, -11.8, 8, 'corner', 'Run along the wall and look round the corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round the corner as you reach it to run on. <b>Jump</b> to kick off')
  g.fence(-8, 10, 90, -11.8, 2)
  g.go(2, 90, 'run', -11.8); g.go(2.5, 97, 'jump', -11.8); g.go(3.5, 102, 'run', -10.8); g.go(2.6, 107.8, 'run', -10.8); g.go(-4.6, 108.5, 'run', -10.8); g.go(-5.5, 110.4, 'run', -10.8); g.go(-5.4, 116.4, 'jump', -10.8)
  g.roof(-15, 1, 118.5, 148, -12.4)
  g.go(-6.5, 125, 'run', -12.4); g.gate(-6.5, 126, -12.4, 16, -28, 'Corners')
  g.roof(-14, 1, 148, 170, -1.8)
  g.box(-8.1, -4.9, 147.92, 148.1, -12.4, -2, 'red'); g.box(-8.9, -4.1, 142.8, 143.6, -9.2, -2.4, 'wall'); g.box(-8.1, -4.9, 143.5, 143.68, -9.1, -2.6, 'red')
  for (const k of [-8.9, -4.5]) g.box(k, k + 0.4, 142.8, 143.6, -12.4, -9.2, 'duct')
  g.tip(-6.5, 134, -12.4, 9, 'chimney', 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again')
  g.box(-15, 1, 132, 132.8, -12.4, -11.4, 'red')
  g.go(-6.5, 129.7, 'hop', -12.4); g.go(-6.5, 137, 'run', -12.4); g.go(-6.5, 146.4, 'kick', -12.4); g.go(-6.5, 144, 'again', -7); g.go(-6.5, 151, 'run', -1.8)
  g.gate(-6.5, 158, -1.8, 15, -20, 'Finish')
  g.go(-6.5, 166, 'run', -1.8)
  dress(w, 23, 9, 2.6)
  return w
}

/** The stack: straight up, by turning and kicking, with two leaps that only speed will carry. A checkpoint before each. */
export function stack(): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 5, yaw: 0 }

  // --- speed made on the flat: two clean vaults, then slide under the bar and leap out of it ---
  const a = w.section(0, 0, 0, 0)
  a.roof(-7, 7, -9, 45.6, 0)
  a.gate(0, -5, 0, 14, -16, 'Start')
  a.box(-7, 7, 22, 22.8, 0, 1, 'red'); a.box(-7, 7, 31, 31.8, 0, 1, 'red')
  a.box(-7, 7, 42.4, 43.8, 1.15, 2.6, 'red'); for (const k of [-7, 6.6]) a.box(k, k + 0.4, 42.4, 43.8, 0, 2.6)
  a.fast(0, 34, 0, 13, 11.7)
  a.tip(0, 6, 0, 9, 'chain', 'Build speed: <kbd>Space</kbd> as you reach each hurdle, slide, then jump out of the slide', 'Build speed: <b>Jump</b> as you reach each hurdle, <b>Slide</b>, then <b>Jump</b> out of it')
  a.go(0, 19.7, 'hop'); a.go(0, 28.7, 'hop'); a.go(0, 41, 'slide'); a.go(0, 45.5, 'jump')

  // --- the chimney: up one face, turn, kick to the other, and again ---
  const b = w.section(0, -3.5, -59.5, 0)
  b.roof(-7, 7, 0, 26, 0); b.box(-3, 3, -0.06, 0.1, -2.6, -0.1, 'red')
  b.go(0, 3); b.gate(0, 7, 0, 14, -14, 'The gap')
  b.roof(-7, 7, 26, 50, 10.6)
  b.box(-1.6, 1.6, 25.92, 26.1, 0, 10.4, 'red')
  b.box(-2.4, 2.4, 20.8, 21.6, 3.2, 10, 'wall'); b.box(-1.6, 1.6, 21.5, 21.68, 3.3, 9.8, 'red')
  for (const k of [-2.4, 2]) b.box(k, k + 0.4, 20.8, 21.6, 0, 3.2, 'duct')
  b.tip(0, 14, 0, 9, 'chimney', 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again')
  b.go(0, 16); b.go(0, 24.4, 'kick'); b.go(0, 22, 'again', 5); b.go(0, 29, 'run', 10.6)

  // --- the turn-kick: along the wall, then straight off it to the left ---
  const c = w.section(0, 7.1, -109.5, 0)
  b.gate(0, 32, 10.6, 14, -4, 'The chimney')
  b.fence(-7, 7, 39, 10.6, 0.6); b.go(0.6, 39, 'run', 10.6)
  c.box(2.6, 3.4, -2, 22, -9, 8, 'red')
  c.tip(0, -10, 0, 9, 'turnkick', 'Run along the wall, then <kbd>Q</kbd> and <kbd>Space</kbd> to kick straight across', 'Run along the wall, then <b>Turn</b> and <b>Jump</b> to kick straight across')
  c.go(1.2, -8); c.go(1.5, -1, 'jump'); c.go(2.5, 4, 'run', 1); c.go(2.2, 14.6, 'turn', 1); c.go(-6, 16, 'run', 1)
  c.roof(-34, -3.4, 12, 21, 1); c.box(-3.5, -3.34, 13, 20, -1.6, 0.9, 'red')

  // --- speed off the glass ---
  const d = w.section(-20, 8.1, -125.7, 90)
  d.gate(0, 0, 0, 10, -18, 'The turn-kick')
  d.box(-4.7, 4.7, 14.4, 31, -12, -3, 'slope', -6); d.roof(-4.7, 4.7, 31, 34, -6)
  d.fast(0, 27, -4, 11, 13)
  d.go(0, 0); d.go(0, 13); d.go(0, 33.4, 'jump', -6)
  d.roof(-6, 6, 48, 72, -7.5); d.box(-3, 3, 47.94, 48.1, -10.1, -7.6, 'red')

  // --- all of it: along one wall, turn, kick, up the other, turn, and kick to the roof ---
  const g = w.section(-20 - 72, 0.6, -125.7, 90)
  d.box(-6, 6, 60, 60.8, -7.5, -6.5, 'red')
  d.go(0, 52, 'run', -7.5); d.go(0, 57.7, 'hop', -7.5); d.gate(0, 54, -7.5, 12, -18, 'The glass')
  g.box(-3.4, -2.6, -2, 20, -9, 8, 'red')
  g.roof(2.6, 20, 0, 22, 6.4); g.box(2.52, 2.7, 0, 20, -8, 6.2, 'red')
  g.go(1.2, -8); g.go(1.5, -1, 'jump'); g.go(2.5, 4, 'run', 1); g.go(2.2, 10.5, 'turn', 1); g.go(-5, 13, 'again', 3); g.go(6, 13, 'run', 6.4)
  g.tip(0, -9, 0, 8, 'both', 'Wall run, <kbd>Q</kbd>, <kbd>Space</kbd>, climb, <kbd>Q</kbd>, <kbd>Space</kbd>', 'Wall run, <b>Turn</b>, <b>Jump</b>, climb, <b>Turn</b>, <b>Jump</b>')
  const h = w.section(g.at(14, 11).x, 7, g.at(14, 11).z, 0)
  h.go(0, 0); h.gate(0, 0, 0, 8, -14, 'The top', true)
  // out round one corner and in round the next, without coming down
  h.box(2.6, 11, 4, 15, -14, 9, 'red'); h.box(11, 11.8, 4, 26, -14, 9, 'red')
  h.tip(0, 0, 0, 5, 'corner', 'Run along the wall and look round each corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round each corner as you reach it to run on. <b>Jump</b> to kick off')
  h.go(1.5, 5.3, 'jump'); h.go(2.5, 9, 'run', 1); h.go(2.4, 14.4, 'run', 1); h.go(9.8, 15.6, 'run', 1); h.go(10.6, 23, 'jump', 1)
  h.roof(-5, 10.2, 26, 54, -1.4)
  h.go(4, 33, 'run', -1.4); h.gate(3, 40, -1.4, 14, -16, 'Two corners'); h.go(3, 48, 'run', -1.4)
  dress(w, 23, 8, 2.6)
  return w
}

/** One big roof with every move on it, to play about on; `hunted` puts a drone over it. */
export function yard(hunted = false): World {
  const w = new World()
  w.start = { x: 0, y: 0, z: 26, yaw: 0 }
  const a = w.section(0, 0, 0, 0)
  a.gate(0, -26, 0, 4, -16, 'Yard')
  a.roof(-34, 34, -34, 40, 0)
  // hurdles
  for (let i = 0; i < 5; i++) a.box(-3, 3, -16 + i * 8, -15.3 + i * 8, 0, [0.8, 1, 1.15, 1, 1.3][i], 'red')
  // ducts to slide under
  for (let i = 0; i < 3; i++) {
    const f = -14 + i * 10
    a.box(6, 12, f, f + 1.6, 1.15, 2.6, 'red'); a.box(5.6, 6, f, f + 1.6, 0, 2.6); a.box(12, 12.4, f, f + 1.6, 0, 2.6)
  }
  // a street of walls to run along
  a.box(-14, -13.4, -18, -4, 0, 6, 'red'); a.box(-8.8, -8.2, -8, 8, 0, 6, 'red'); a.box(-14, -13.4, 4, 20, 0, 6, 'red'); a.box(-8.8, -8.2, 16, 28, 0, 6, 'red')
  // the shaft: up the wall, turn, jump back onto the ledge behind
  a.box(-31, -23, 22, 24, 0, 11, 'wall'); a.box(-31, -23, 11, 17, 0, 5.2, 'wall'); a.box(-28.4, -25.6, 21.9, 22, 0, 8, 'red')
  // steps up to the cable
  a.box(18, 24, 14, 22, 0, 1.2); a.box(18, 24, 20, 28, 0, 3); a.box(18, 24, 26, 36, 0, 5.4, 'wall')
  a.zip(21, 28.5, 8.6, 21, -20, 3.4)
  a.box(20.8, 21.2, 34, 34.4, 5.4, 9.5, 'duct'); a.box(20.8, 21.2, -21, -20.6, 0, 3.6, 'duct')
  // glass slope
  a.box(26, 33, 4, 26, 0, 4, 'slope', 8); a.box(26, 33, 26, 34, 0, 8, 'wall')
  a.box(24, 26, 28, 34, 0, 6.8, 'wall')
  // springboard to a high ledge
  a.pad(-20, 0, 0, 4); a.box(-24, -16, 5, 12, 0, 4.4, 'wall')
  a.pad(0, 30, 0, 4)
  // the neighbours
  a.roof(-10, 10, 46, 60, 0.5); a.roof(-32, -14, 46, 62, 3.5); a.roof(40, 54, -20, 10, -1); a.roof(-56, -40, -20, 14, -4)
  if (hunted) w.patrols.push([[14, 18], [0, 23], [-11, 24], [-18, 8], [-11, -8], [1, -8], [0, 9], [16, 4]].map(([r, f]) => ({ ...a.at(r, f), y: 6.4 })))
  return w
}
