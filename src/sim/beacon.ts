// The beacon: a tower half as tall again as the spiral, in three parts. At the bottom a canyon runs through the middle of it,
// above that it is an open frame with nothing inside but spring pads, and then there is only a mast. The plain way winds round the outside of all three.
// Each quick way lets go of you just where the next one starts, so they can be run as one.
import { World } from './world'

export function beacon(): World {
  const w = new World()
  w.climb = true
  /** One side of the tower: r out from the middle of it, f along the side, the tower on your left. Heights are heights. */
  const s = Array.from({ length: 20 }, (_, k) => w.section(0, 0, 0, 90 * k))
  const deck = (k: number, r0: number, r1: number, f0: number, f1: number, y: number) => s[k].box(r0, r1, f0, f1, y - 0.6, y, 'roof')
  /** a block to climb, standing on what is below it */
  const block = (k: number, r0: number, r1: number, f0: number, f1: number, y0: number, y1: number) => { s[k].box(r0, r1, f0, f1, y0, y1, 'roof'); s[k].box(r0 + 0.8, r1 - 0.8, f0 - 0.06, f0 + 0.1, y0 + 0.1, y1 - 0.1, 'red') }
  /** the end of a walkway that you leap for: deep enough to catch hold of */
  const lip = (k: number, r0: number, r1: number, f: number, y: number) => { s[k].box(r0, r1, f, f + 0.4, y - 2.8, y, 'roof'); s[k].box(r0 + 0.8, r1 - 0.8, f - 0.06, f + 0.1, y - 2.7, y - 0.1, 'red') }
  /** a wall across the way, to run up and kick off */
  const face = (k: number, r0: number, r1: number, f0: number, f1: number, y0: number, y1: number, back = false) => { s[k].box(r0, r1, f0, f1, y0, y1, 'wall'); const f = back ? f1 : f0; s[k].box(r0 + 0.3, r1 - 0.3, f - 0.08, f + 0.08, y0 + 0.2, y1 - 0.2, 'red') }

  const A = 12, O = 17, D = 14.5, G = 2.6 // half the tower, out to the edge of the walkway, the middle of it, and half the canyon
  const h1 = 3.2, in1 = 12.2, a = 18.2, b = 39.4, C = 5, E = 3.2, c1 = 50, c = 60.8

  // --- the canyon block: two slabs with a floor between them, and a lid over most of it ---
  const q = s[2] // the way you run through it: r to the west, so what is on your left is east
  q.box(G, A, -A, A, -60, a, 'tower'); q.box(-A, -G, -A, A, -60, in1, 'tower'); q.box(-A, -7.1, -A, A, in1, a, 'tower'); q.box(-7.1, -G, -A, -2, in1, a, 'tower')
  q.box(-G, G, -A, A, -60, h1, 'tower'); q.box(-7.1, G, -A, 6.9, a - 1, a, 'roof'); q.box(-7.1, G, 6.5, 6.9, a - 2.8, a, 'roof'); q.box(-6.8, G - 0.3, 6.8, 6.96, a - 2.7, a - 0.1, 'red')
  face(2, -7.1, G, 10.5, A, in1 - 0.6, a + 4)

  // --- first lap ---
  w.start = { ...s[0].at(D, -72), y: 0, yaw: 0 }
  s[0].roof(8.5, 20.5, -78, -32, 0); s[0].box(8.5, 20.5, -52, -51.2, 0, 1, 'red')
  s[0].gate(D, -76, 0, 12, -12, 'Start')
  s[0].tip(D, -70, 0, 8, 'beacon', 'All the way up. Every quick way ends where the next begins', 'All the way up. Every quick way ends where the next begins')
  s[0].go(D, -54.4, 'hop'); s[0].go(D, -32.4, 'jump')
  deck(0, A, O, -24.5, O, 0); lip(0, A, O, -24.5, 0)
  s[0].box(A, O, -10, -9.2, 0, 1, 'red'); s[0].go(D, -12.4, 'hop')
  block(0, A, O, 4, O, 0, h1); s[0].go(D, 2, 'jump'); s[0].go(D, 12, 'run', h1)
  // past the mouth of the canyon, or into it
  deck(1, A, O, -A, O, h1); s[1].go(D, -11, 'run', h1); s[1].gate(D, -10.5, h1, 8, -8, 'The canyon')
  w.way = 'main'
  s[1].box(A, O, 5.4, 6.8, h1 + 1.15, h1 + 2.6, 'red'); s[1].go(D, 2.4, 'slide', h1); s[1].go(D, 9, 'run', h1); s[1].go(D, 13, 'run', h1)
  s[2].go(D, -13, 'run', h1); deck(2, A, O, -A, -7, h1); deck(2, A, O, 8, O, h1); lip(2, A, O, 8, h1); s[2].box(A - 0.1, A + 0.06, -7, 9, h1 - 1.6, h1 + 5.5, 'red')
  s[2].go(13.1, -7.4, 'jump', h1); s[2].go(12.6, -1, 'run', h1 + 1); s[2].go(12.8, 6.4, 'jump', h1 + 1); s[2].go(D, 13, 'run', h1)
  const h3 = 8.2, h4 = 11.3, h6 = 14.6
  s[3].go(D, -13, 'run', h1); s[3].gate(D, -9, h1, 12, -8, 'The far side'); deck(3, A, O, -A, 4, h1); block(3, A, O, 4, O, h1 - 0.6, h3); s[3].go(D, 0.4, 'jump', h1); s[3].go(D, 12, 'run', h3)
  // --- second lap ---
  s[4].go(D, -13, 'run', h3); deck(4, A, O, -A, 5, h3); s[4].box(A, O, -6, -5.2, h3, h3 + 1, 'red'); s[4].go(D, -8.4, 'hop', h3); block(4, A, O, 5, O, h3 - 0.6, h4); s[4].go(D, 3, 'jump', h3); s[4].go(D, 12, 'run', h4)
  s[5].go(D, -13, 'run', h4); s[5].gate(D, -11, h4, 8, h1 + 1, 'The long wall'); deck(5, A, O, -A, -6, h4); deck(5, A, O, 8, O, h4); lip(5, A, O, 8, h4); s[5].box(A - 0.9, A - 0.1, -7, 9, h4 - 1.6, h4 + 5.5, 'wall'); s[5].box(A - 0.1, A + 0.06, -7, 9, h4 - 1.6, h4 + 5.5, 'red')
  s[5].go(13.1, -7.4, 'jump', h4); s[5].go(12.6, -1, 'run', h4 + 1); s[5].go(12.8, 6.4, 'jump', h4 + 1); s[5].go(D, 13, 'run', h4)
  s[6].go(D, -13, 'run', h4); deck(6, A, O, -A, 3, h4); block(6, A, O, 3, O, h4 - 0.6, h6); s[6].go(D, -0.6, 'jump', h4); s[6].go(D, 12, 'run', h6)
  s[7].go(D, -13, 'run', h6); s[7].gate(D, -11, h6, 8, h3 + 1, 'The second lap'); deck(7, A, O, -A, 3, h6); block(7, A, O, 3, O, h6 - 0.6, a); s[7].go(D, -0.6, 'jump', h6); s[7].go(D, 12, 'run', a)
  // through the canyon: a wall run, a turn, kicks from side to side to the shelf, and one more kick back over your head on to the roof
  w.way = 'short'
  q.box(-G - 0.06, -G + 0.1, -10, 4, h1 + 0.6, in1 - 0.2, 'red'); q.box(G - 0.1, G + 0.06, -7, 5, h1 + 1.2, in1 + 3.4, 'red')
  s[1].go(13.4, -2.2, 'run', h1); q.go(-1.2, -9.8, 'jump', h1); q.go(-2, -6, 'run', h1 + 0.8); q.go(-1.8, -3, 'turn', h1 + 0.8); q.go(5.4, -0.6, 'again', h1 + 2.8); q.go(-4.4, 0.8, 'run', in1)
  q.go(-4.8, 8.9, 'kick', in1); q.go(-4.8, 4.6, 'run', a)
  w.way = 'both'
  w.gates.push({ ...s[0].at(D, -5.5), y: a, yaw: 0, w: 60, low: h6 + 1, name: 'The frame' })

  // --- the open frame: four corners, a roof, and pads up through the middle ---
  for (const k of [0, 1, 2, 3]) s[k].box(7, A, 7, A, a, b - 1, 'tower')
  w.add(0, b - 1, 0, A * 2, A * 2, 1, 0, 'roof')
  const d2 = 23.5, d3 = 28.8, d4 = 34.1, n = s[0]
  w.way = 'main'
  const h9 = 21.7, h11 = 25.2
  s[8].go(D, -13, 'run', a); deck(8, A, O, -A, O, a); s[8].box(A, O, 1, 1.8, a, a + 1, 'red'); s[8].go(D, -1.4, 'hop', a); s[8].box(A, O, 9, 10.4, a + 1.15, a + 2.6, 'red'); s[8].go(D, 6, 'slide', a); s[8].go(D, 12, 'run', a)
  s[9].go(D, -13, 'run', a); deck(9, A, O, -A, 0, a); block(9, A, O, 0, O, a - 0.6, h9); s[9].go(D, -2.2, 'jump', a); s[9].go(D, 12, 'run', h9)
  s[10].go(D, -13, 'run', h9); s[10].gate(D, -11, h9, 8, a + 1, 'The west wall'); deck(10, A, O, -A, -6, h9); deck(10, A, O, 8, O, h9); lip(10, A, O, 8, h9); s[10].box(A - 0.9, A - 0.1, -7, 9, h9 - 1.6, h9 + 5.5, 'wall'); s[10].box(A - 0.1, A + 0.06, -7, 9, h9 - 1.6, h9 + 5.5, 'red')
  s[10].go(13.1, -7.4, 'jump', h9); s[10].go(12.6, -1, 'run', h9 + 1); s[10].go(12.8, 6.4, 'jump', h9 + 1); s[10].go(D, 13, 'run', h9)
  s[11].go(D, -13, 'run', h9); deck(11, A, O, -A, 2, h9); block(11, A, O, 2, O, h9 - 0.6, h11); s[11].go(D, -0.2, 'jump', h9); s[11].go(D, 12, 'run', h11)
  s[12].go(D, -13, 'run', h11); deck(12, A, O, -A, 2, h11); block(12, A, O, 2, O, h11 - 0.6, d3); s[12].go(D, -0.2, 'jump', h11); s[12].go(D, 12, 'run', d3)
  s[13].go(D, -13, 'run', d3); s[13].go(15.8, 0, 'run', d3); s[13].go(15.8, 7, 'jump', d3)
  w.way = 'short'
  n.pad(4.8, 0, a); s[0].box(2.2, 6.9, 5, 5.4, d2 - 2.8, d2, 'roof'); s[0].box(2.6, 6.5, 4.94, 5.1, d2 - 2.7, d2 - 0.1, 'red'); deck(0, 2.2, 6.9, 5.4, 9, d2); n.pad(4.8, 7, d2)
  n.go(4.8, 0, 'jump', a); n.go(4.8, 7, 'jump', d2); s[13].go(13.2, -3.4, 'run', d3); s[13].go(13.4, 5, 'jump', d3)
  w.way = 'both'
  deck(13, A, O, -A, 10.5, d3); s[0].box(2, 7, A, A + 0.4, d3 - 2.8, d3, 'roof'); s[0].box(2.6, 6.5, A - 0.06, A + 0.1, d3 - 2.7, d3 - 0.1, 'red'); s[13].pad(13.4, 5, d3, 2.2)
  s[13].gate(D, -2, d3, 9, d2 + 1, 'The pads')
  block(13, A, O, 10.5, O, d3 - 0.6, d4)
  s[13].go(D, 13, 'run', d4); s[14].go(D, -11, 'run', d4); deck(14, A, O, -A, 3, d4); block(14, A, O, 3, O, d4 - 0.6, b); s[14].go(D, -0.6, 'jump', d4); s[14].go(12.5, 7, 'run', b)

  // --- the mast ---
  s[15].gate(9, -9.5, b, 14, d4 + 1, 'The mast')
  w.add(0, b, 0, C * 2, C * 2, c1 - b, 0, 'tower'); w.add(0, c1, 0, E * 2, E * 2, c - c1, 0, 'tower')
  const M = 10.5, L = 8.4, h15 = 43, h16 = 46.5, h18 = 55.4
  w.way = 'main'
  s[15].go(L, -7.5, 'run', b); block(15, C, M, 3, M, b, h15); s[15].go(8.6, 0.8, 'jump', b); s[15].go(L, 7, 'run', h15)
  s[16].go(L, -6.5, 'run', h15); deck(16, C, M, -C, 3, h15); block(16, C, M, 3, M, h15 - 0.6, h16); s[16].go(L, 0.8, 'jump', h15); s[16].go(L, 7, 'run', h16)
  s[17].go(L, -6.5, 'run', h16); s[17].gate(L, -6, h16, 9, b + 1.5, 'The shoulder'); deck(17, C, M, -C, 0, h16); block(17, E, M, 0, M, h16 - 0.6, c1); s[17].go(L, -2.2, 'jump', h16); s[17].go(6.4, 6, 'run', c1)
  s[18].go(6.4, -6, 'run', c1); deck(18, E, M, -M, 1, c1); block(18, E, 9, 1, 9, c1 - 0.6, h18); s[18].go(6, -2.6, 'jump', c1); s[18].go(5.6, 4.6, 'run', h18)
  deck(19, E, 9, -E, 1.4, h18); block(19, E, 8.5, 1.4, 6, h18 - 0.6, c); s[19].go(5.8, -2.2, 'jump', h18); s[19].go(4, 3, 'run', c); s[19].go(0, 0, 'run', c)
  // straight up it, twice, on two sides of it
  w.way = 'short'
  face(15, C, C + 1.8, 1, 3, b, c1); face(15, C, C + 1.8, -4.2, -3.4, b + 3.2, c1 - 0.8, true)
  s[15].go(5.9, -6, 'run', b); s[15].go(5.9, -0.6, 'kick', b); s[15].go(5.9, -3, 'again', b + 5); s[15].go(5.9, 3, 'run', c1)
  deck(15, E, 8, 3, 8, c1); deck(16, E, 8, -E, 1, c1)
  face(16, E, E + 2.4, 1, 3, c1 - 0.6, c); face(16, E, E + 2.4, -4.2, -3.4, c1 + 3.2, c - 0.8, true)
  s[15].go(5.4, 6, 'run', c1); s[16].go(4.4, -4.6, 'run', c1); s[16].go(4.4, -0.6, 'kick', c1); s[16].go(4.4, -3, 'again', c1 + 5); s[16].go(3, 2, 'run', c); s[16].go(0, 1, 'run', c)
  w.way = 'both'
  w.gates.push({ x: 0, y: c, z: 0, yaw: 0, w: 6, low: h18 + 1, name: 'The beacon', round: true })
  return w
}
