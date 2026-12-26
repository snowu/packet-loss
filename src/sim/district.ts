// The district the Heist takes place in: roofs with streets between, joined up so that there is always another way round.
// Every way across is a link: it lays its own red, and says how a bot runs it, so the tests can try them all.
import { dress } from './levels'
import { World, type Do, type Look, type Node } from './world'

interface Roof { r0: number; r1: number; f0: number; f1: number; y: number }

export const PACKETS = 24

/** Roofs by name: a to e from west to east, 1 to 5 from south to north. An avenue runs between 3 and 4. */
const ROOFS: Record<string, Roof> = {
  a1: { r0: -61, r1: -42, f0: 2, f1: 20, y: 0.5 }, b1: { r0: -37, r1: -16, f0: 0, f1: 19, y: -1 }, c1: { r0: -11, r1: 11, f0: -2, f1: 20, y: 0 }, d1: { r0: 16, r1: 36, f0: 1, f1: 20, y: 2.8 }, e1: { r0: 41, r1: 58, f0: 3, f1: 20, y: 5.4 },
  a2: { r0: -60, r1: -42, f0: 25, f1: 43, y: -2 }, b2: { r0: -37, r1: -16, f0: 24, f1: 44, y: 1.2 }, c2: { r0: -11, r1: 11, f0: 25, f1: 44, y: 4 }, d2: { r0: 16, r1: 36, f0: 25, f1: 43, y: 1.4 }, e2: { r0: 41, r1: 60, f0: 25, f1: 44, y: -1 },
  a3: { r0: -62, r1: -42, f0: 48, f1: 68, y: 0 }, b3: { r0: -37, r1: -16, f0: 49, f1: 68, y: 4 }, c3: { r0: -11, r1: 11, f0: 49, f1: 67, y: 7 }, d3: { r0: 16, r1: 36, f0: 48, f1: 70.5, y: 4 }, e3: { r0: 41, r1: 59, f0: 49, f1: 68, y: 1.6 },
  a4: { r0: -61, r1: -42, f0: 84, f1: 103, y: 0.6 }, b4: { r0: -37, r1: -16, f0: 83, f1: 103, y: 4 }, c4: { r0: -11, r1: 11, f0: 85, f1: 104, y: 14 }, d4: { r0: 16, r1: 36, f0: 80.5, f1: 103, y: 3 }, e4: { r0: 41, r1: 60, f0: 84, f1: 103, y: 0 },
  a5: { r0: -60, r1: -42, f0: 108, f1: 126, y: 3.6 }, b5: { r0: -37, r1: -16, f0: 108, f1: 128, y: 6.8 }, c5: { r0: -11, r1: 11, f0: 109, f1: 129, y: 9.8 }, d5: { r0: 16, r1: 36, f0: 108, f1: 127, y: 6.4 }, e5: { r0: 41, r1: 58, f0: 108, f1: 126, y: 2.8 },
}
/** Streets you can leap; `pad` needs the spring, `down` is only for diving. The number is how far along the edge. */
const LEAPS: [string, string, number, ('pad' | 'down')?][] = [
  ['a1', 'b1', 13], ['b1', 'c1', 8], ['c1', 'd1', 12], ['d1', 'e1', 9],
  ['a1', 'a2', -52], ['b1', 'b2', -30], ['c1', 'c2', 5, 'pad'], ['c2', 'c1', -5, 'down'], ['d1', 'd2', 30], ['e1', 'e2', 50, 'down'],
  ['a2', 'b2', 33], ['b2', 'c2', 38], ['d2', 'c2', 30], ['d2', 'e2', 39],
  ['a2', 'a3', -56], ['b2', 'b3', -22], ['c2', 'c3', 0], ['d2', 'd3', 20], ['e2', 'e3', 54],
  ['a3', 'b3', 60, 'pad'], ['b3', 'a3', 53, 'down'], ['b3', 'c3', 54], ['d3', 'c3', 62], ['e3', 'd3', 55],
  ['a4', 'b4', 97, 'pad'], ['b4', 'a4', 88, 'down'], ['c4', 'b4', 97.5, 'down'], ['c4', 'd4', 90, 'down'], ['e4', 'd4', 98],
  ['a4', 'a5', -46], ['b4', 'b5', -32], ['c5', 'c4', 5, 'pad'], ['c4', 'c5', -6, 'down'], ['d4', 'd5', 22], ['e4', 'e5', 46],
  ['a5', 'b5', 114], ['b5', 'c5', 122], ['d5', 'c5', 116], ['e5', 'd5', 120, 'pad'], ['d5', 'e5', 112, 'down'],
]

/** `late`: the heist's, with three more rounds for the drones that join as it goes on. */
export function district(late = false): World & { roofs: Record<string, Roof> } {
  const w = Object.assign(new World(), { roofs: ROOFS })
  w.start = { x: 0, y: 0, z: -1, yaw: 0 }
  const s = w.section(0, 0, 0, 0)
  s.gate(0, 1, 0, 6, -11, 'District')
  for (const o of Object.values(ROOFS)) s.roof(o.r0, o.r1, o.f0, o.f1, o.y)

  const node = (r: number, f: number, y: number, act: Do = 'run'): Node => ({ x: r, y, z: -f, act })
  const link = (name: string, ...nodes: Node[]) => { w.links.push({ name, nodes }) }

  /** One way over a street, from a to b. `at` is measured along the edge. */
  const over = (an: string, bn: string, at: number, how?: 'pad' | 'down') => {
    const a = ROOFS[an], b = ROOFS[bn], side = b.r0 > a.r1 || b.r1 < a.r0, dir = side ? (b.r0 > a.r1 ? 1 : -1) : b.f0 > a.f1 ? 1 : -1
    const edge = side ? (dir > 0 ? a.r1 : a.r0) : dir > 0 ? a.f1 : a.f0, far = side ? (dir > 0 ? b.r0 : b.r1) : dir > 0 ? b.f0 : b.f1
    const gap = Math.abs(far - edge), up = b.y - a.y, deep = side ? a.r1 - a.r0 : a.f1 - a.f0
    const p = (d: number, y: number, act: Do = 'run') => side ? node(edge + d * dir, at, y, act) : node(at, edge + d * dir, y, act)
    const box = (d0: number, d1: number, half: number, y0: number, y1: number) => {
      const e = [edge + d0 * dir, edge + d1 * dir].sort((x, y) => x - y)
      if (side) s.box(e[0], e[1], at - half, at + half, y0, y1, 'red'); else s.box(at - half, at + half, e[0], e[1], y0, y1, 'red')
    }
    if (how === 'pad') {
      const c = side ? [edge - 2.6 * dir, at] : [at, edge - 2.6 * dir]
      w.pads.push({ x: c[0], y: a.y, z: -c[1], yaw: side ? Math.PI / 2 : 0, w: 3, d: 2 })
    }
    if (up > 1.5) box(gap - 0.06, gap + 0.1, 1.6, b.y - 3, b.y - 0.1) // red on the ledge to catch
    link(`${an} ${bn}`, p(-Math.min(14, deep - 2), a.y), p(how === 'pad' ? -3.2 : -0.7, a.y, 'jump'), p(gap + (up < -3.2 ? 4 : 2.5), b.y, up < -3.2 ? 'roll' : 'run'), p(gap + 6, b.y))
  }
  for (const [a, b, at, how] of LEAPS) {
    over(a, b, at, how)
    if (!how) over(b, a, at)
  }

  // --- the avenue ---
  // west: a pipe bridge, narrow and in plain sight
  s.box(-52.7, -51.3, 67.6, 84.4, -0.6, 0.3, 'duct')
  link('a3 a4', node(-52, 57, 0), node(-52, 68, 0.3), node(-52, 84, 0.6), node(-52, 90, 0.6))
  link('a4 a3', node(-52, 95, 0.6), node(-52, 84, 0.6), node(-52, 68, 0.3), node(-52, 62, 0))
  // a hoarding to run along, either way
  s.box(-27, -26.2, 66, 85, -7, 11, 'red')
  link('b3 b4', node(-27.6, 56, 4), node(-27.8, 67.3, 4, 'jump'), node(-27.4, 75, 5), node(-27.6, 80.4, 5, 'jump'), node(-28, 88, 4))
  link('b4 b3', node(-27.6, 95, 4), node(-27.8, 83.7, 4, 'jump'), node(-27.4, 76, 5), node(-27.6, 70.6, 5, 'jump'), node(-28, 63, 4))
  // from the top of the tower, a cable over everything to the south
  const post = (r: number, f: number, y0: number, y1: number) => { s.box(r - 2.5, r - 2.2, f, f + 0.3, y0, y1, 'duct'); s.box(r + 2.2, r + 2.5, f, f + 0.3, y0, y1, 'duct'); s.box(r - 2.5, r + 2.5, f, f + 0.3, y1 - 0.3, y1, 'duct') }
  s.zip(4, 88.5, 17.3, 6, 40, 7.4)
  post(4, 89, 14, 17.6); post(6, 39.5, 4, 7.7)
  link('c4 c2', node(4, 99, 14), node(4, 90, 14, 'jump'), node(6, 36, 4), node(6, 33, 4))
  // or drop to the gantry on its face, and leap off the end of that
  s.box(-10, -4, 73, 85, 9, 9.6, 'wall')
  link('c4 c3', node(-7, 99, 14), node(-7, 86.5, 14), node(-7, 73.7, 9.6, 'jump'), node(-6, 64, 7), node(-3, 58, 7))
  // springs, either way
  for (const [an, bn, r] of [['d3', 'd4', 24], ['d4', 'd3', 30]] as const) {
    const a = ROOFS[an], b = ROOFS[bn], n = an === 'd3' ? 1 : -1, e = n > 0 ? a.f1 : a.f0, g = Math.abs((n > 0 ? b.f0 : b.f1) - e)
    s.pad(r, e - 1.6 * n, a.y, 3); link(`${an} ${bn}`, node(r, e - 15 * n, a.y), node(r, e - 2.2 * n, a.y, 'jump'), node(r, e + (g + 3) * n, b.y), node(r, e + (g + 7) * n, b.y))
  }
  // east: one cable there, one back
  s.zip(46, 65.5, 4.9, 46, 90, 2.6); post(46, 66, 1.6, 5.2); post(46, 90.3, 0, 2.9)
  link('e3 e4', node(46, 54, 1.6), node(46, 64.6, 1.6, 'jump'), node(46, 95, 0), node(46, 98, 0))
  s.zip(55, 86.5, 3.3, 55, 60, 4.2); post(55, 86, 0, 3.6); post(55, 59.7, 1.6, 4.5)
  link('e4 e3', node(55, 99, 0), node(55, 87.6, 0, 'jump'), node(55, 56, 1.6), node(55, 53, 1.6))

  // --- the hard ways: quicker, and hard to follow ---
  const tip = (r: number, f: number, y: number, id: string, keys: string, thumbs: string) => s.tip(r, f, y, 8, id, keys, thumbs)
  const round = ['Run along the wall and look round the corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round the corner as you reach it to run on. <b>Jump</b> to kick off'] as const
  // round a corner over the avenue, on either side of town
  s.box(-41.9, -41.1, 66.5, 79, -7, 8, 'red'); s.box(-41.1, -31, 78.2, 79, -7, 8, 'red')
  tip(-44, 60, 0, 'corner', ...round)
  link('a3 b4', node(-45, 55, 0), node(-43, 67, 0, 'jump'), node(-42, 72, 1), node(-42.1, 78.4, 1), node(-39.9, 79.4, 1), node(-34.5, 79.4, 1, 'jump'), node(-29, 87, 4), node(-28, 92, 4))
  s.box(39.7, 40.5, 73.8, 86, -7, 8, 'red'); s.box(33, 39.7, 73.8, 74.6, -7, 8, 'red')
  s.box(26, 32, 70.4, 76, -1, 4, 'wall'); s.box(31.94, 32.1, 70.9, 75.6, 0.4, 3.9, 'red') // a balcony square to you, to catch if you come in low
  tip(42, 92, 0, 'corner', ...round)
  link('e4 d3', node(44, 98, 0), node(41.6, 85, 0, 'jump'), node(40.6, 80, 1), node(40.7, 74.4, 1), node(38.5, 73.4, 1), node(35.4, 73.4, 1, 'jump'), node(30, 73, 4), node(28, 66, 4), node(28, 62, 4))
  // along a hoarding from the middle, then turn and kick over to the east
  s.box(6.6, 7.4, 65, 82, -7, 11.8, 'red'); s.box(16, 22, 75, 81.5, 5.9, 6.5, 'wall'); s.box(15.94, 16.1, 75.4, 81.1, 5.95, 6.45, 'red'); for (const r of [16.3, 21.4]) s.box(r, r + 0.3, 80.9, 81.2, -7, 5.9, 'duct')
  tip(8.6, 59, 7, 'turnkick', 'Run along the wall, then <kbd>Q</kbd> and <kbd>Space</kbd> to kick straight across', 'Run along the wall, then <b>Turn</b> and <b>Jump</b> to kick straight across')
  link('c3 d4', node(8.8, 54, 7), node(8.5, 66, 7, 'jump'), node(7.5, 71, 8), node(7.8, 77, 8, 'turn'), node(18, 79, 6.5), node(22, 86, 3))
  // up the face of the tower, from over the street
  s.box(-11.08, -10.9, 91.4, 94.6, 1, 13.8, 'red'); s.box(-15.2, -14.4, 91.2, 94.8, 7.8, 13.4, 'wall'); s.box(-14.5, -14.32, 91.4, 94.6, 7.9, 13.2, 'red')
  for (const f of [91.2, 94.5]) s.box(-14.4, -11, f, f + 0.3, 13.1, 13.4, 'duct')
  tip(-22, 93, 4, 'chimney', 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again')
  link('b4 c4', node(-31, 93, 4), node(-16.6, 93, 4, 'kick'), node(-14, 93, 9, 'again'), node(-8, 93, 14), node(-5, 93, 14))
  // off the top on glass, clean over the next roof to the one beyond
  const g = w.section(-11, 14, -88, 90)
  g.box(-2, 2, 0, 15, -6.5, -3, 'slope', -6)
  for (const r of [-1.9, 1.6]) g.box(r, r + 0.3, 13, 13.3, -10, -6.5, 'duct')
  s.box(-10.98, -9.6, 86, 90, 13.8, 14.02, 'red') // where it starts, seen from the roof
  s.box(-42.1, -41.94, 85, 91, -2, 0.5, 'red')
  tip(-7, 88, 14, 'glass', 'Slide down the glass and jump at the end. It is a long way down: <kbd>Shift</kbd> just before you land', 'Slide down the glass and jump at the end. It is a long way down: <b>Slide</b> just before you land')
  link('c4 a4', node(0, 88, 14), node(-10.5, 88, 14, 'slide'), node(-25.3, 88, 8.2, 'jump'), node(-46, 87, 0.6, 'roll'), node(-50, 85.6, 0.6))

  // --- cover, and things to play on ---
  const hut = (r: number, f: number, y: number, a: number, b: number, h: number, look: Look = 'prop') => s.box(r - a / 2, r + a / 2, f - b / 2, f + b / 2, y, y + h, look)
  const shelter = (r: number, f: number, y: number, half: number) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(r + x * half - 0.12, r + x * half + 0.12, f + z * half - 0.12, f + z * half + 0.12, y, y + 2.7, 'duct')
    s.box(r - half - 0.3, r + half + 0.3, f - half - 0.3, f + half + 0.3, y + 2.7, y + 2.95, 'duct')
  }
  const slide = (r: number, f: number, y: number, half: number) => { s.box(r - half, r + half, f, f + 1.6, y + 1.15, y + 2.6, 'red'); for (const x of [-1, 1]) s.box(r + x * (half + 0.2) - 0.2, r + x * (half + 0.2) + 0.2, f, f + 1.6, y, y + 2.6) }
  hut(-47, 7, 0.5, 4, 3, 2.6); shelter(-57, 17.1, 0.5, 1.5)
  shelter(-33, 5, -1, 2); hut(-24, 14, -1, 3, 2, 2.2)
  hut(7.5, 3, 0, 3, 4, 2.4)
  hut(22, 6.6, 2.8, 5, 1, 2.4); shelter(25, 16.5, 2.8, 1.6)
  hut(45, 14, 5.4, 3.4, 3.4, 2.4, 'wall'); hut(48.3, 15, 5.4, 1.6, 3.4, 1.1, 'wall')
  slide(-47, 37, -2, 2.4); hut(-48, 28.5, -2, 4, 2, 2.4)
  shelter(-34, 29, 1.2, 1.9); hut(-26, 28, 1.2, 1, 5, 2.4)
  hut(-8.6, 34, 4, 3, 3, 3.2, 'wall')
  hut(24, 36.4, 1.4, 6, 1, 2.4)
  shelter(45.5, 30, -1, 2.2); hut(57.4, 34, -1, 1, 4, 2.4)
  shelter(-57, 63, 0, 1.8); hut(-47, 63, 0, 3, 3, 2.4)
  hut(-34, 63.5, 4, 3, 4, 2.4)
  hut(24, 51.6, 4, 5, 1, 2.4); shelter(33, 58.5, 4, 1.6)
  shelter(50, 59.5, 1.6, 1.7)
  shelter(-57, 89, 0.6, 2)
  hut(-23.5, 99, 4, 5, 1, 2.4)
  hut(-0.5, 101, 14, 5, 2.4, 2.6)
  shelter(26, 90.5, 3, 2)
  hut(50.4, 92, 0, 1, 6, 2.4)
  shelter(-20.5, 117, 6.8, 1.8)
  hut(7.6, 125.6, 9.8, 3.4, 3.4, 3, 'wall')
  hut(27, 123.6, 6.4, 5, 1, 2.4)

  // --- packets ---
  const packet = (r: number, f: number, y: number, ...via: Node[]) => { w.packets.push({ x: r, y, z: -f, via: via.length ? via : undefined }) }
  const by = (name: string) => w.links.find((l) => l.name === name)!.nodes
  packet(-57, 6, 0.5); packet(-19, 16, -1); packet(22, 4.6, 2.8)
  packet(44.6, 14, 7.8, node(56, 14, 5.4), node(50.6, 14.6, 5.4, 'jump'), node(48.6, 14.4, 6.5), node(47.5, 14.3, 6.5, 'jump'), node(44, 14, 7.8))
  packet(-47, 37.8, -2, node(-47, 30.6, -2), node(-47, 35, -2, 'slide'), node(-47, 41, -2))
  packet(-19, 27.5, 1.2)
  packet(-8.6, 34, 7.2, node(1, 34, 4), node(-5.6, 34, 4, 'jump'), node(-9, 34, 7.2))
  packet(24, 34.6, 1.4); packet(57, 28, -1)
  packet(-52, 76, 0.3, ...by('a3 a4'))
  packet(-27.5, 75.2, 5.6, ...by('b3 b4'))
  packet(5, 64, 10.4, ...by('c4 c2'))
  packet(24, 73.5, 7.1, ...by('d3 d4'))
  packet(-9, 98, 14)
  packet(-7, 76, 9.6, ...by('c4 c3'))
  packet(-57, 100, 0.6); packet(43, 100, 0)
  packet(7.6, 125.6, 12.8, node(-3, 125.6, 9.8), node(4.7, 125.6, 9.8, 'jump'), node(8, 125.6, 12.8))
  packet(-34, 125, 6.8); packet(33, 124.5, 6.4)
  packet(-42.1, 74, 0.8, ...by('a3 b4')); packet(37, 73.4, 1.7, ...by('e4 d3')); packet(12, 79, 10.4, ...by('c3 d4')); packet(-29, 88, 9, ...by('c4 a4'))
  const home = (r: number, f: number, y: number, deg: number) => { shelter(r, f, y, 2.4); w.homes.push({ x: r, y, z: -f, yaw: (deg * Math.PI) / 180, r: 2 }) }
  home(0, 3.5, 0, 0); home(-7.4, 58, 7, 180); home(-55, 119.5, 3.6, 180); home(53, 114, 2.8, 180)

  // --- three rounds, each over its own part of town ---
  for (const round of [['a3', 'b3', 'b2', 'b1', 'a1', 'a2'], ['d3', 'e3', 'e2', 'd1', 'd2', 'c2'], ['c5', 'd5', 'e4', 'd4', 'b4', 'a4', 'b5'], ...(late ? [['b1', 'c2', 'c3', 'd3', 'd1'], ['a5', 'b4', 'c5', 'e5', 'd4'], ['e3', 'd4', 'c3', 'b3', 'a3', 'b2', 'd2']] : [])]) {
    w.patrols.push(round.map((n) => { const o = ROOFS[n]; return { x: (o.r0 + o.r1) / 2, y: o.y + 6.4, z: -(o.f0 + o.f1) / 2 } }))
  }
  dress(w, 41, 8, 2.4)
  return w
}
