// The spiral: one tower, and the only way is up. The plain way winds round it four times. Anyone who can see it goes straight up instead:
// every lap has a way through to the one above, and a checkpoint further up counts for all those below, however you got there.
import { World } from './world'

export function spiral(): World {
  const w = new World()
  w.climb = true
  /** One side of the tower: r out from the middle of it, f along the side, the tower on your left. Heights are heights. */
  const side = (k: number) => w.section(0, 0, 0, 90 * k)
  const s = Array.from({ length: 18 }, (_, k) => side(k))
  /** a walkway hung on the tower */
  const deck = (k: number, r0: number, r1: number, f0: number, f1: number, y: number) => s[k].box(r0, r1, f0, f1, y - 0.6, y, 'roof')
  /** a block built up from below */
  const block = (k: number, r0: number, r1: number, f0: number, f1: number, y0: number, y1: number, mark = [r0 + 0.8, r1 - 0.8]) => {
    s[k].box(r0, r1, f0, f1, y0, y1, 'roof'); s[k].box(mark[0], mark[1], f0 - 0.06, f0 + 0.1, y0 + 0.1, y1 - 0.1, 'red')
  }

  /** the end of a walkway that you leap for: deep enough to catch hold of */
  const lip = (k: number, r0: number, r1: number, f: number, y: number) => { s[k].box(r0, r1, f, f + 0.4, y - 2.8, y, 'roof'); s[k].box(r0 + 0.8, r1 - 0.8, f - 0.06, f + 0.1, y - 2.7, y - 0.1, 'red') }

  // the three blocks of it, each narrower than the last
  const A = 15, B = 9.5, C = 4.5, a = 14, b = 35.2, c = 45.8
  w.add(0, -60, 0, A * 2, A * 2, 60 + a, 0, 'tower'); w.add(0, a, 0, B * 2, B * 2, b - a, 0, 'tower'); w.add(0, b, 0, C * 2, C * 2, c - b, 0, 'tower')

  // --- first lap, hung on the lowest block ---
  const D = 17.75
  w.start = { ...s[0].at(D, -72), y: 0, yaw: 0 }
  s[0].roof(12, 24, -78, -35, 0); s[0].box(12, 24, -53, -52.2, 0, 1, 'red')
  s[0].gate(D, -76, 0, 12, -12, 'Start')
  s[0].tip(D, -70, 0, 8, 'spiral', 'Up, any way you like. The walkway goes round; look up for quicker ways', 'Up, any way you like. The walkway goes round; look up for quicker ways')
  s[0].go(D, -55.4, 'hop'); s[0].go(D, -35.4, 'jump')
  deck(0, A, 21, -27.5, 21, 0); lip(0, A, 21, -27.5, 0)
  s[0].box(A, 21, -8, -7.2, 0, 1, 'red'); s[0].go(D, -10.4, 'hop')
  block(0, A, 21, 6, 21, 0, 3.2); s[0].go(D, 4, 'jump'); s[0].go(D, 14, 'run', 3.2); s[1].go(D, -14, 'run', 3.2)
  deck(1, A, 21, -15, -10, 3.2); s[1].box(A - 0.1, A + 0.06, -10, 8, 1.5, a - 0.2, 'red'); deck(1, A, 21, 6, 21, 3.2); lip(1, A, 21, 6, 3.2)
  // off this wall run is the first way up: turn, kick to the back of the billboard, and on from face to face to the terrace
  s[1].box(20.2, 21, -2, 14, 4.4, a + 3.4, 'red'); s[1].go(16.4, -10.4, 'jump', 3.2)
  w.way = 'main'
  s[1].go(15.6, -4, 'run', 4); s[1].go(15.8, 4.6, 'jump', 4); s[1].go(D, 13, 'run', 3.2); s[2].go(D, -14, 'run', 3.2)
  deck(2, A, 21, -15, 2, 3.2); s[2].go(D, -1.6, 'jump', 3.2)
  s[1].gate(18, 15, 3.2, 8, -8, 'The first side')
  block(2, A, 21, 2, 21, -1, 8.2)
  w.way = 'main'
  s[2].go(D, 13, 'run', 8.2); s[2].gate(D, 9, 8.2, 8, -8, 'The step'); s[3].go(D, -14, 'run', 8.2)
  block(3, A, 21, -15, -4, 7.8, 8.2, [A + 1, A + 1.2]); block(3, A, 21, -4, 6, 7.8, 11.2); block(3, A, 21, 6, 21, 7.8, a)
  s[3].go(D, -6, 'jump', 8.2); s[3].go(17, 3.6, 'jump', 11.2)

  // --- second lap, round the terrace: flat and fast, then up ---
  const E = 12.25
  s[4].go(E, -11.4, 'run', a); s[4].gate(E, -8, a, 14, 6, 'The terrace')
  s[4].box(B, A, -1, -0.2, a, a + 1, 'red'); s[4].go(E, -3.4, 'hop', a)
  s[4].box(B, A, 9, 10.4, a + 1.15, a + 2.6, 'red'); s[4].go(E, 6, 'slide', a)
  s[4].go(E, 11.6, 'run', a); s[5].go(E, -10, 'run', a)
  s[5].box(B, A, -1, -0.2, a, a + 1, 'red'); s[5].go(E, -3.4, 'hop', a)
  w.way = 'short'
  s[1].go(15.6, -6, 'run', 4); s[1].go(15.8, -3, 'turn', 4); s[1].go(23, -0.6, 'again', 6); s[1].go(12, 0.6, 'again', 9); s[1].go(23, 1.8, 'again', 12); s[1].go(12.6, 3, 'run', a)
  w.way = 'both'
  s[5].go(E, 11, 'run', a); s[6].go(E, -11, 'run', a)
  s[6].gate(E, -11, a, 12, 6, 'The shaft')
  // side six: past the pillar, or up it, through the gap in the walkway above
  const up = 24.6, P = 12.4
  s[6].box(B, P, 7, 9, a, up, 'wall'); s[6].box(B + 0.4, P - 0.4, 6.94, 7.1, a + 0.2, up - 0.2, 'red')
  s[6].box(B, P, 1.8, 2.6, a + 3.2, up - 0.8, 'wall'); s[6].box(B + 0.4, P - 0.4, 2.5, 2.68, a + 3.3, up - 1, 'red')
  w.way = 'main'
  s[6].go(13.7, -2, 'run', a); s[6].go(13.7, 10, 'run', a); s[7].go(E, -10, 'run', a)
  const h7 = 19, h8 = 21.8
  block(7, B, A, -2, 3, a, h7); deck(7, B, A, 3, 15, h7); s[7].go(E, -5.6, 'jump', a); s[7].go(E, 11, 'run', h7); s[8].go(E, -10, 'run', h7)
  s[8].gate(E, -10, h7, 12, a + 1.5, 'The high side')
  deck(8, B, A, -9.5, -2, h7); block(8, B, A, -2, 9.5, h7 - 0.6, h8); s[8].go(E, -4, 'jump', h7); s[8].go(E, 8, 'run', h8)
  deck(8, B, A, 9.5, 15, h8); s[9].go(E, -10, 'run', h8)
  deck(9, B, A, -9.5, 0, h8); block(9, B, A, 0, 15, h8 - 0.6, up); s[9].go(E, -2, 'jump', h8); s[9].go(E, 10, 'run', up); s[10].go(E, -10.6, 'run', up); deck(10, B, A, -9.5, -5, up)
  s[10].box(B - 0.1, B + 0.06, -5, 7, up - 1.6, up + 5, 'red')
  s[10].go(10.9, -5.4, 'jump', up); s[10].go(10.1, -1, 'run', up + 1); s[10].go(10.4, 2.6, 'jump', up + 1)
  w.way = 'short'
  s[6].go(10.95, -3, 'run', a); s[6].go(10.95, 5.4, 'kick', a); s[6].go(10.95, 3, 'again', a + 5)
  w.way = 'both'

  // --- third lap, hung on the middle block ---
  deck(10, B, A, 7, 15, up); lip(10, P, A, 7, up); s[10].go(E, 11, 'run', up); s[11].go(E, -10, 'run', up); s[11].gate(E, -10, up, 12, a + 3, 'The gap')
  const h11 = 29.6, h12 = 32.4
  deck(11, B, A, -9.5, 0, up); block(11, B, A, 0, 15, up - 0.6, h11); s[11].go(E, -3.4, 'jump', up); s[11].go(E, 11, 'run', h11)
  s[12].go(E, -11, 'run', h11); s[12].gate(E, -12, h11, 12, up - 3, 'The billboard')
  deck(12, B, A, -9.5, 6, h11)
  s[12].box(B, 11.9, 6, 9.5, h11 - 0.6, b, 'wall'); s[12].box(B + 0.3, 11.6, 5.94, 6.1, h11 + 0.2, b - 0.2, 'red'); s[12].pad(10.8, 1.6, h11)
  w.way = 'main'
  s[12].go(13.5, -4, 'run', h11); s[12].go(13.5, 3.6, 'jump', h11); block(12, B, A, 6, 15, h11 - 0.6, h12); s[12].go(13.2, 11, 'run', h12); s[13].go(E, -10, 'run', h12)
  deck(13, B, A, -9.5, 0, h12); block(13, B, A, 0, 15, h12 - 0.6, b); s[13].go(E, -2, 'jump', h12)
  s[13].go(11, 6, 'run', b); s[14].go(7, -8.4, 'run', b)
  w.way = 'short'
  s[12].go(10.8, -5, 'run', h11); s[12].go(10.8, 1.4, 'jump', h11); s[12].go(10, 8, 'run', b); s[13].go(7.4, -6, 'run', b); s[13].go(7.4, 6, 'run', b)
  w.way = 'both'

  // --- last lap, round the mast ---
  const h14 = 38.1, h15 = 41, h16 = 43.4
  s[14].gate(7, -6.4, b, 12, h12 - 3, 'The mast')
  w.way = 'main'
  block(14, C, B, 3, 9.5, b, h14); s[14].go(8.4, -3, 'run', b); s[14].go(8.4, 0.8, 'jump', b); s[14].go(7.6, 5.6, 'run', h14)
  s[15].go(7, -5, 'run', h14); block(15, C, B, -4.5, 0, b, h14, [C + 1, C + 1.2]); block(15, C, B, 0, 9.5, b, h15); s[15].go(7, -2, 'jump', h14)
  s[15].go(7, 5.6, 'run', h15); s[16].go(7, -5, 'run', h15); s[16].gate(7, -5, h15, 10, b - 3, 'The last side')
  deck(16, C, B, -4.5, 2, h15); block(16, C, B, 2, 9.5, h15 - 0.6, h16); s[16].go(7, 0.2, 'jump', h15); s[16].go(7, 5.6, 'run', h16)
  s[17].go(7, -5, 'run', h16); deck(17, C, B, -4.5, 0, h16); block(17, C, B, 0, 6.5, h16 - 0.6, c)
  s[17].go(6.8, -2, 'jump', h16); s[17].go(3, 3, 'run', c); s[17].go(0, 0, 'run', c); s[17].go(-2, -2, 'run', c)
  // or straight up the mast, from where the last lap begins
  const M = 6.7
  s[14].box(C, M, 1, 3, b, c, 'wall'); s[14].box(C + 0.3, M - 0.3, 0.94, 1.1, b + 0.2, c - 0.2, 'red')
  s[14].box(C, M, -4.2, -3.4, b + 3.2, c - 0.8, 'wall'); s[14].box(C + 0.3, M - 0.3, -3.5, -3.32, b + 3.3, c - 1, 'red')
  w.way = 'short'
  s[14].go(5.8, -4.8, 'run', b); s[14].go(5.6, -0.6, 'kick', b); s[14].go(5.6, -3, 'again', b + 5); s[14].go(4.6, 2.2, 'run', c); s[14].go(-2, 1, 'run', c)
  w.way = 'both'
  w.gates.push({ x: 0, y: c, z: 0, yaw: 0, w: 7, low: h15, name: 'The top', round: true })
  return w
}
