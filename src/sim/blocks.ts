// The pieces the city is made of: blocks some 75 metres across, laid out by hand, and the ways over the avenues between them.
// Every block keeps the same promise: at the middle of each side a roof 20 wide and 15 deep, level with the block's own ground (0),
// with nothing in the way on it. So any block, turned or mirrored, joins any other, and what lies between is one of the `CROSSINGS`.
import type { Do, Look, Node, World } from './world'

/** From the middle of a block to its edge, and the width of the avenues between. */
export const HALF = 37.5, AVENUE = 15, PITCH = HALF * 2 + AVENUE
export const SIDES = ['n', 'w', 's', 'e'] as const // each a quarter turn to the left of the last
type Rect = { r0: number; r1: number; f0: number; f1: number; y: number }
type At = [r: number, f: number, y?: number, act?: Do]

/** A place to build from: r to the right, f ahead, heights from the ground of the block. `flip` mirrors all of it. */
export class Plan {
  roofs = new Map<string, Rect>()
  spots: { x: number; y: number; z: number; via?: Node[] }[] = [] // where a packet can lie
  rings: { x: number; y: number; z: number; yaw: number }[] = [] // where a delivery ring can be
  /** the roofs you cross the avenues from: kept clear */
  ports = new Set<number>()
  private s: ReturnType<World['section']>
  constructor(public w: World, public key: string, public x: number, public y: number, public z: number, public deg: number, public m: 1 | -1 = 1) { this.s = w.section(x, y, z, deg) }

  /** The same plan, seen from another spot and heading: 90 is to the left. */
  from(r: number, f: number, deg: number, y = 0): Plan {
    const p = this.s.at(r * this.m, f), o = new Plan(this.w, this.key, p.x, this.y + y, p.z, this.deg + deg * this.m, this.m)
    o.roofs = this.roofs; o.spots = this.spots; o.rings = this.rings; o.ports = this.ports
    return o
  }

  box(r0: number, r1: number, f0: number, f1: number, y0: number, y1: number, look: Look = 'prop', rise = 0) {
    return this.m > 0 ? this.s.box(r0, r1, f0, f1, y0, y1, look, rise) : this.s.box(-r1, -r0, f0, f1, y0, y1, look, rise)
  }
  /** A building, by name. */
  roof(name: string, r0: number, r1: number, f0: number, f1: number, y = 0) {
    this.roofs.set(name, { r0, r1, f0, f1, y }); return this.box(r0, r1, f0, f1, -60 - this.y, y, 'tower')
  }
  zip(r0: number, f0: number, y0: number, r1: number, f1: number, y1: number) { this.s.zip(r0 * this.m, f0, y0, r1 * this.m, f1, y1) }
  pad(r: number, f: number, y: number, wide = 3) { this.s.pad(r * this.m, f, y, wide) }
  tip(r: number, f: number, y: number, id: string, keys: string, thumbs: string) { this.s.tip(r * this.m, f, y, 8, id, keys, thumbs) }
  fast(r: number, f: number, y: number, reach: number, speed: number) { this.s.fast(r * this.m, f, y, reach, speed) }
  node([r, f, y = 0, act = 'run']: At): Node { const p = this.s.at(r * this.m, f); return { x: p.x, y: this.y + y, z: p.z, act } }
  /** One way from a roof to another, press by press. */
  way(a: string, b: string, ...at: At[]) { this.w.links.push({ name: [a, b].map((o) => o.includes(':') ? o : `${this.key}:${o}`).join(' '), nodes: at.map((k) => this.node(k)) }) }
  /** Both ways along the same line, where nothing needs pressing. */
  walk(a: string, b: string, ...at: At[]) { this.way(a, b, ...at); this.way(b, a, ...at.slice().reverse()) }
  packet(r: number, f: number, y = 0) { const n = this.node([r, f, y]); this.spots.push({ x: n.x, y: n.y, z: n.z }) }
  ring(r: number, f: number, y: number, deg: number) {
    const n = this.node([r, f, y]); this.shelter(r, f, y, 2.4)
    this.rings.push({ x: n.x, y: n.y, z: n.z, yaw: ((this.deg + deg * this.m) * Math.PI) / 180 })
  }

  post(r: number, f: number, y0: number, y1: number) {
    for (const k of [-1, 1]) this.box(r + k * 2.35 - 0.15, r + k * 2.35 + 0.15, f, f + 0.3, y0, y1, 'duct')
    this.box(r - 2.5, r + 2.5, f, f + 0.3, y1 - 0.3, y1, 'duct')
  }
  shelter(r: number, f: number, y: number, half: number) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(r + a * half - 0.12, r + a * half + 0.12, f + b * half - 0.12, f + b * half + 0.12, y, y + 2.7, 'duct')
    this.box(r - half - 0.3, r + half + 0.3, f - half - 0.3, f + half + 0.3, y + 2.7, y + 2.95, 'duct')
  }
  /** A duct to go under, on its two feet. */
  duct(r: number, f: number, y: number, half = 3) {
    this.box(r - half, r + half, f, f + 1.5, y + 1.15, y + 2.6, 'red')
    for (const k of [-1, 1]) this.box(k > 0 ? r + half : r - half - 1.4, k > 0 ? r + half + 1.4 : r - half, f, f + 1.5, y, y + 2.6)
  }

  /** The way over the alley between two roofs that face each other, both ways. `at`: how far along the edge. */
  join(an: string, bn: string, at: number) {
    const a = this.roofs.get(an)!, b = this.roofs.get(bn)!
    if (a.y > b.y) { this.join(bn, an, at); return } // a is the lower
    const side = b.r0 >= a.r1 || b.r1 <= a.r0, dir = side ? (b.r0 >= a.r1 ? 1 : -1) : b.f0 >= a.f1 ? 1 : -1
    const edge = side ? (dir > 0 ? a.r1 : a.r0) : dir > 0 ? a.f1 : a.f0, far = side ? (dir > 0 ? b.r0 : b.r1) : dir > 0 ? b.f0 : b.f1
    const g = Math.abs(far - edge), up = b.y - a.y, deep = side ? [a.r1 - a.r0, b.r1 - b.r0] : [a.f1 - a.f0, b.f1 - b.f0]
    const deg = side ? (dir > 0 ? -90 : 90) : dir > 0 ? 0 : 180
    const o = side ? this.from(edge, at, deg, a.y) : this.from(at, edge, deg, a.y), back = side ? this.from(far, at, deg + 180, b.y) : this.from(at, far, deg + 180, b.y)
    const run = (n: number) => -Math.min(14, deep[n] - 2)
    if (up > 6) throw new Error(`${an} ${bn}: ${up} is too high for a leap or a pad`)
    if (up > 1.5) o.box(-1.6, 1.6, g - 0.06, g + 0.1, up - 3, up - 0.1, 'red')
    if (up > 2.7) { o.pad(0, -2.6, 0); o.way(an, bn, [0, run(0)], [0, -3.2, 0, 'jump'], [0, g + 2.5, up], [0, g + 6, up]) }
    else o.way(an, bn, [0, run(0)], [0, -0.7, 0, 'jump'], [0, g + 2.5, up], [0, g + 6, up])
    back.way(bn, an, [0, run(1)], [0, -0.7, 0, 'jump'], [0, g + (up > 3.2 ? 4 : 2.5), -up, up > 3.2 ? 'roll' : 'run'], [0, g + Math.min(-run(0), up > 3.2 ? 9 : 6), -up])
  }

  /** Up between two faces, kicking from one to the other: 10.6 to the top. From the foot of the building ahead. */
  chimney(a: string, b: string) {
    this.box(-1.6, 1.6, -0.08, 0.1, 0, 10.4, 'red'); this.box(-2.4, 2.4, -5.2, -4.4, 3.2, 10, 'wall'); this.box(-1.6, 1.6, -4.5, -4.32, 3.3, 9.8, 'red')
    for (const k of [-2.4, 2]) this.box(k, k + 0.4, -5.2, -4.4, 0, 3.2, 'duct')
    this.tip(0, -13, 0, 'chimney', 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again')
    this.way(a, b, [0, -12], [0, -1.6, 0, 'kick'], [0, -4, 5, 'again'], [0, 3, 10.6], [0, 6, 10.6])
  }
  /** A wall to run straight up. */
  climb(a: string, b: string, up: number) {
    this.box(-1.4, 1.4, -0.06, 0.1, 0, up - 0.1, 'red'); this.way(a, b, [0, -11], [0, -1.4, 0, 'jump'], [0, 3, up], [0, 6, up])
  }
  /** Off the edge of a tall one: a long way down, and only a roll saves your speed. */
  dive(a: string, b: string, g: number, down: number) {
    this.box(-3, 3, 0.02, 0.2, -2.5, -0.1, 'red'); this.way(a, b, [0, -12], [0, -0.7, 0, 'jump'], [0, 13, -down, 'roll'], [0, Math.max(g + 8, 16), -down])
  }
  cable(a: string, b: string, l: number, y0: number, y1: number, down: number) {
    this.zip(0, -6, y0, 0, l, y1); this.post(0, -6.2, 0, y0 + 0.3); this.post(0, l + 0.3, down, y1 + 0.3)
    this.way(a, b, [0, -13], [0, -2.4, 0, 'jump'], [0, l - 1, down], [0, l + 4, down])
  }
}

/** The four roofs of the promise. How far in they reach is up to the block. */
function ports(p: Plan, n = 22, w = 22, s = 22, e = 22) {
  for (const r of [p.roof('n', -10, 10, n, HALF), p.roof('w', -HALF, -w, -10, 10), p.roof('s', -10, 10, -HALF, -s), p.roof('e', e, HALF, -10, 10)]) p.ports.add(r.id)
}
/** The four corners, and the way round by them: always there, never the quickest. */
function corners(p: Plan, nw: number, sw: number, se: number, ne: number) {
  p.roof('nw', -HALF, -15, 15, HALF, nw); p.roof('sw', -HALF, -15, -HALF, -15, sw); p.roof('se', 15, HALF, -HALF, -15, se); p.roof('ne', 15, HALF, 15, HALF, ne)
  p.join('n', 'nw', 30); p.join('w', 'nw', -30); p.join('w', 'sw', -30); p.join('s', 'sw', -30); p.join('s', 'se', -30); p.join('e', 'se', 30); p.join('e', 'ne', 30); p.join('n', 'ne', 30)
}

export interface Block { name: string; at: 'old' | 'core' | 'works'; make(p: Plan): void }
export const BLOCKS: Block[] = [
  { name: 'Four courts', at: 'old', make(p) { // small roofs and narrow alleys: any line through them works
    ports(p); corners(p, -1.6, 1.8, -2.2, 1.2)
    p.roof('a', -17, -2.2, 2.2, 17, 1); p.roof('b', 2.2, 17, 2.2, 17, -0.8); p.roof('c', -17, -2.2, -17, -2.2, -1); p.roof('d', 2.2, 17, -17, -2.2, 1.6)
    p.join('a', 'b', 9); p.join('c', 'd', -9); p.join('a', 'c', -9); p.join('b', 'd', 9)
    p.join('n', 'a', -6); p.join('n', 'b', 6); p.join('w', 'a', 6); p.join('w', 'c', -6); p.join('s', 'c', -6); p.join('s', 'd', 6); p.join('e', 'b', 6); p.join('e', 'd', -6)
    p.box(-16.6, -14, 14, 16.6, 1, 3.4); p.box(14, 16.6, -16.6, -13.6, 1.6, 4)
    p.shelter(-34, 34, -1.6, 1.8); p.box(33, 36, -36, -32, -2.2, 0.6)
    p.packet(-4.4, 4.4, 1); p.packet(15.4, -4.6, 1.6); p.packet(-34, -34, 1.8); p.packet(34, 34, 1.2); p.ring(-20, 34, -1.6, 180)
  } },
  { name: 'The garden', at: 'old', make(p) { // a sunken court: easy to drop into, springs to get out
    ports(p); corners(p, 1, -2, 1.4, 4)
    p.roof('g', -17, 17, -17, 17, -4.4)
    p.join('n', 'g', -5); p.join('s', 'g', 5); p.join('e', 'g', 5); p.join('w', 'g', -5)
    for (const [r, f] of [[-12.5, 7], [8, 10], [-8.5, -10.5]]) p.box(r - 2.5, r + 2.5, f - 1.5, f + 1.5, -4.4, -3.4) // planters
    p.shelter(12.6, -11, -4.4, 2)
    p.packet(0, 0, -4.4); p.packet(12.6, -11, -4.4); p.packet(34, 34, 4); p.packet(-33, -33, -2); p.ring(-33, 33, 1, 180)
  } },
  { name: 'The beacon', at: 'core', make(p) { // one tower. Two climbs from the east, or the chimney from the west
    ports(p, 16, 9, 16, 19); corners(p, 1.4, -1, 1.2, 2)
    p.roof('t', -9, 9, -9, 9, 10.6); p.roof('m', 9, 19, -9, 9, 6)
    p.from(-9, 0, -90).chimney('w', 't')
    for (const [f, up, to, a, b] of [[4, 19, 0, 'e', 'm'], [-4, 9, 6, 'm', 't']] as const) { // a ramp at the foot of each, to start from higher up
      const o = p.from(up, f, 90, to), rise = 1.4
      o.box(-2.4, 2.4, -5, 0, -0.5, rise / 2, 'slope', rise); o.box(-1.4, 1.4, -0.06, 0.1, rise, (b === 't' ? 4.6 : 6) - 0.1, 'red')
      o.way(a, b, [0, b === 't' ? -9.4 : -14], [0, -1.4, 1, 'jump'], [0, 3, b === 't' ? 4.6 : 6], [0, 6, b === 't' ? 4.6 : 6])
    }
    p.from(0, 9, 0, 10.6).dive('t', 'n', 7, 10.6); p.from(0, -9, 180, 10.6).dive('t', 's', 7, 10.6)
    p.from(16.8, 9, 0, 6).way('m', 'ne', [0, -12], [0, -0.7, 0, 'jump'], [0, 10.5, -4, 'roll'], [0, 17, -4])
    p.box(-8.6, -6, 5.6, 8.6, 10.6, 13); p.box(-1.2, 1.2, -1.2, 1.2, 10.6, 11.6)
    p.packet(5.6, 5.6, 10.6); p.packet(17.4, -7.4, 6); p.packet(-34, 34, 1.4); p.packet(34, -34, 1.2); p.ring(-33, -33, -1, 0)
  } },
  { name: 'The works', at: 'works', make(p) { // one long hall under its plant. North off the top of it is the quick way up
    const h = p.roof('w', -HALF, HALF, -10, 10); p.roofs.set('e', p.roofs.get('w')!); p.ports.add(h.id)
    p.ports.add(p.roof('n', -10, 10, 15, HALF).id).add(p.roof('s', -10, 10, -HALF, -15).id)
    p.box(-24, -10.5, -19.5, -10, -60 - p.y, 0, 'tower') // the hall's annexe
    p.roof('nw', -HALF, -14.5, 16.8, HALF, 4.9); p.roof('sw', -HALF, -24.5, -HALF, -15, 1); p.roof('se', 15, HALF, -HALF, -15, -2); p.roof('ne', 15, HALF, 15, HALF, 1.6)
    p.join('n', 'nw', 32); p.join('n', 'ne', 30); p.join('e', 'ne', 30); p.join('e', 'se', 30); p.join('s', 'se', -30); p.join('w', 'sw', -31)
    p.join('w', 'n', 5); p.join('w', 's', -5)
    const o = p.from(-17, 10, 0)
    o.duct(0, -19, 0, 2.2); o.box(-1.9, 1.9, -12, -9.2, 0, 1.3, 'red'); o.box(-1.9, 1.9, -9, 0, 0, 2.6, 'red'); o.box(-1.8, 1.8, 6.74, 6.9, 2.2, 4.8, 'red')
    o.way('w', 'nw', [0, -28.8], [0, -21.7, 0, 'slide'], [0, -14.4, 0, 'hop'], [0, -10.6, 1.3, 'hop'], [0, -0.6, 2.6, 'jump'], [0, 9.5, 4.9], [0, 14, 4.9])
    const l = p.from(0, -3, -90) // east along the hall
    l.duct(0, 9, 0, 3); l.box(-3.4, 3.4, 18.6, 19.4, 0, 1, 'red')
    l.way('w', 'e', [0, -8], [0, 6.4, 0, 'slide'], [0, 16.2, 0, 'hop'], [0, 23], [0, 27])
    p.walk('w', 'e', [-26, -4], [-21.5, -12.4], [-13.6, -12.4], [-9.5, -7.4], [5, 4.4], [16, 4.4], [27, 0])
    p.packet(-17, 6, 2.6); p.packet(-34, 34, 4.9); p.packet(34, -34, -2); p.packet(8, 8.4, 0); p.ring(32, 33, 1.6, 180)
  } },
  { name: 'Screen row', at: 'core', make(p) { // nothing in the middle but the backs of screens
    ports(p, 16.5, 22, 16.5, 22); corners(p, 1.4, -1.8, 1, -1.2)
    p.box(2.4, 3.2, -14, 1.5, -10, 8, 'red'); p.box(-3.2, -2.4, -1.5, 14, -10, 8, 'red')
    for (const [d, a, b] of [[0, 's', 'n'], [180, 'n', 's']] as const) p.from(0, 0, d).way(a, b, [0, -28], [0.9, -17, 0, 'jump'], [2.1, -10.5, 1], [2, -1.8, 1, 'jump'], [-2.1, 6.5, 1], [-1.8, 12.6, 1, 'jump'], [0, 21, 0], [0, 25, 0])
    p.tip(0, -22, 0, 'walls', 'Run along one screen, then <kbd>Space</kbd> to kick over to the next', 'Run along one screen, then <b>Jump</b> to kick over to the next')
    p.box(-36, -32, -36, -33, -1.8, 0.6); p.shelter(33, 33, -1.2, 1.8)
    p.packet(-33, 33, 1.4); p.packet(33, 33, -1.2); p.packet(20, -34, 1); p.ring(-20, -20, -1.8, 45)
  } },
  { name: 'The site', at: 'works', make(p) { // four girders to a slab with nothing round it
    ports(p); corners(p, 4.4, -1, -3, 1)
    p.box(-5, 5, -5, 5, -60 - p.y, -0.3, 'tower'); p.roofs.set('c', { r0: -5, r1: 5, f0: -5, f1: 5, y: -0.3 })
    for (const [i, a] of SIDES.entries()) {
      const o = p.from(0, 0, i * 90) // out from the slab
      o.box(-0.75, 0.75, 4.5, 11.6, -0.82, -0.28, 'red'); o.box(-0.75, 0.75, 15, 22.5, -0.5, 0.02, 'red')
      o.way('c', a, [0, -4], [0, 10.9, -0.3, 'jump'], [0, 18, 0], [0, 25, 0], [0, 28, 0])
      p.from(0, 0, i * 90 + 180).way(a, 'c', [0, -33], [0, -23], [0, -15.7, 0, 'jump'], [0, -8.4, -0.3], [0, 0, -0.3])
    }
    // a crane standing in the corner of it, and its cable
    p.box(-14.4, -13, 13, 14.4, -60 - p.y, 21, 'duct'); p.box(-14.2, 13, 13.3, 14.1, 19, 19.8, 'duct'); p.box(-19, -14, 12.8, 14.6, 18.2, 20, 'prop')
    p.box(1.6, 3.4, -3.4, -1.6, -0.3, 0.7); p.box(-36, -31, 32, 36, 4.4, 6.8)
    p.packet(-3.4, 3.4, -0.3); p.packet(-20, 20, 4.4); p.packet(34, -34, -3); p.packet(34, 34, 1); p.ring(-33, -33, -1, 0)
  } },
  { name: 'The twins', at: 'core', make(p) { // two towers, a chimney up the side of each, and a leap between the tops
    ports(p, 16, 17, 16, 17); corners(p, 1, 1.6, -1.4, -2)
    p.roof('a', -17, -3, -9, 9, 10.6); p.roof('b', 3, 17, -9, 9, 10.6)
    p.from(-17, 2, -90).chimney('w', 'a'); p.from(17, -2, 90).chimney('e', 'b')
    p.join('a', 'b', -4)
    p.from(-7, 9, 0, 10.6).dive('a', 'n', 7, 10.6); p.from(7, 9, 0, 10.6).dive('b', 'n', 7, 10.6); p.from(-7, -9, 180, 10.6).dive('a', 's', 7, 10.6); p.from(7, -9, 180, 10.6).dive('b', 's', 7, 10.6)
    p.box(-16.6, -14, 6, 8.6, 10.6, 13); p.box(14, 16.6, -8.6, -6, 10.6, 13)
    p.packet(-14.5, -6.5, 10.6); p.packet(14.5, 6.5, 10.6); p.packet(-34, 34, 1); p.packet(34, -34, -1.4); p.ring(33, 33, -2, 180)
  } },
  { name: 'The steps', at: 'old', make(p) { // up from one corner to the other, spring by spring
    ports(p); corners(p, 3.2, -4, 3.2, 4.6)
    p.roof('c', -17, 17, -17, 17, 3.2)
    p.join('n', 'c', 5); p.join('w', 'c', 5); p.join('s', 'c', -5); p.join('e', 'c', -5)
    p.box(-6, 6, -6, 6, 3.2, 4.4); p.box(-3.4, 3.4, -3.4, 3.4, 4.4, 7, 'wall')
    p.shelter(-33, -33, -4, 1.8)
    p.packet(-13.5, 13.5, 3.2); p.packet(5, 5, 4.4); p.packet(34, 34, 4.6); p.packet(-33, -33, -4); p.ring(33, -33, 3.2, 0)
  } },
  { name: 'The freight yard', at: 'works', make(p) { // over the tops of the containers, or round between them
    ports(p); corners(p, -2, 1, 2, -1)
    p.roof('c', -17, 17, -17, 17, -2.4)
    p.join('n', 'c', -8); p.join('w', 'c', -8); p.join('s', 'c', 8); p.join('e', 'c', 8)
    p.box(-1.5, 1.5, -14.6, -2.5, -2.4, 0.2, 'wall'); p.box(-1.5, 1.5, 2.5, 14.6, -2.4, 0.2, 'wall')
    for (const d of [0, 180]) p.from(0, 0, d).way(d ? 'n' : 's', d ? 's' : 'n', [0, -34], [0, -22.7, 0, 'jump'], [0, -10], [0, -3.2, 0.2, 'jump'], [0, 5, 0.2], [0, 13.9, 0.2, 'jump'], [0, 25, 0], [0, 29, 0])
    p.box(-13.5, -11, -2, 9, -2.4, 0.2, 'wall'); p.box(11, 13.5, -9, 2, -2.4, 0.2, 'wall')
    for (const r of [-15.6, 15]) for (const f of [-15.6, 15]) p.box(r, r + 0.6, f, f + 0.6, -2.4, 9, 'duct') // the gantry
    for (const f of [-15.6, 15]) p.box(-15.6, 15.6, f, f + 0.6, 9, 9.8, 'duct')
    p.box(-1.4, 1.4, -15.6, 15.6, 9.8, 10.6, 'duct')
    p.packet(-12.2, 3, 0.2); p.packet(0, 7, 0.2); p.packet(34, -34, 2); p.packet(-34, 34, -2); p.ring(-33, -33, 1, 0)
  } },
  { name: 'Round the corner', at: 'core', make(p) { // the quick way is along the side of a tall building, and round it
    const s = p.roof('s', -10, 10, -HALF, -11), n = p.roof('n', -10, 20, 22, HALF), w = p.roof('w', -HALF, -22, -10, 10), e = p.roof('e', 26, HALF, -10, 10)
    for (const o of [n, s, e, w]) p.ports.add(o.id)
    p.roof('q', 7, 26, 4, 17, -0.4); p.box(2.6, 14, -13, 0, -60 - p.y, 17, 'tower'); p.box(2.45, 2.62, -13, 0, -8, 8, 'red'); p.box(2.6, 14, -0.02, 0.15, -8, 8, 'red')
    p.from(0, -11, 0).way('s', 'q', [0, -14], [1.5, -1, 0, 'jump'], [2.4, 4, 1], [2.3, 10.4, 1], [4.6, 11.5, 1], [8.6, 11.5, 1, 'jump'], [14, 19, -0.4], [17, 23, -0.4])
    p.tip(0, -18, 0, 'corner', 'Run along the wall and look round the corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round the corner as you reach it to run on. <b>Jump</b> to kick off')
    p.walk('q', 'e', [17, 8], [29, 7], [31, 3]); p.join('n', 'q', 13)
    p.roof('d', -17, -3, -6, 17, 1); p.join('d', 'w', 3); p.join('d', 'n', -7); p.join('d', 's', -8)
    p.roof('nw', -HALF, -15, 15, HALF, 2); p.roof('sw', -HALF, -15, -HALF, -15, -1); p.roof('se', 15, HALF, -HALF, -15, 1.2); p.roof('ne', 25, HALF, 15, HALF, 1)
    p.join('n', 'nw', 30); p.join('w', 'nw', -30); p.join('w', 'sw', -30); p.join('s', 'sw', -30); p.join('s', 'se', -30); p.join('e', 'se', 32); p.join('e', 'ne', 31); p.join('n', 'ne', 30)
    p.packet(-14.4, 14.4, 1); p.packet(10, 14, -0.4); p.packet(-34, 34, 2); p.packet(34, -34, 1.2); p.ring(-33, -33, -1, 0)
  } },
  { name: 'The long hall', at: 'old', make(p) { // two clean vaults for the speed, and a gap that wants it
    ports(p, 9.8, 15, 0, 15); corners(p, -2, 1.2, 1.6, -1)
    for (const f of [-16.6, -7.6]) p.box(-4, 4, f, f + 0.8, 0, 1, 'red')
    p.fast(0, -9, 0, 12, 10.8); p.box(-3, 3, 9.74, 9.9, -2.6, -0.1, 'red')
    p.way('s', 'n', [0, -34], [0, -18.9, 0, 'hop'], [0, -9.9, 0, 'hop'], [0, -0.4, 0, 'jump'], [0, 16, 0], [0, 21, 0])
    p.join('s', 'w', -5); p.join('s', 'e', -5)
    p.box(-9.6, -7, -3, -0.4, 0, 2.4); p.box(-36, -33, -36, -32, 1.2, 3.6)
    p.packet(8, -2, 0); p.packet(-20, 20, -2); p.packet(34, 34, -1); p.packet(20, -33, 1.6); p.ring(-20, -33, 1.2, 0)
  } },
]

/** What stands in an avenue. Built from the lower side, f = 0 in the middle, `up` metres to climb. `o`: how far to the side. */
export interface Crossing { name: string; up: number[]; main?: boolean; make(p: Plan, up: number, lo: string, hi: string): void }
const A = AVENUE / 2
export const CROSSINGS: Crossing[] = [
  { name: 'pier', up: [0, 3], main: true, make(p, up, lo, hi) { // a building in the middle of the road
    const y = up * 0.44; p.box(-4, 4, -2.7, 2.7, -60 - p.y, y, 'tower')
    if (up) for (const [f, t] of [[-2.7, y], [A, up]]) p.box(-1.6, 1.6, f - 0.06, f + 0.1, t - 2, t - 0.1, 'red')
    p.way(lo, hi, [0, -A - 13], [0, -A - 0.7, 0, 'jump'], [0, 0, y], [0, 2, y, 'jump'], [0, A + 3, up], [0, A + 7, up])
    p.way(hi, lo, [0, A + 13, up], [0, A + 0.7, up, 'jump'], [0, 0, y], [0, -2, y, 'jump'], [0, -A - 3, 0], [0, -A - 7, 0])
  } },
  { name: 'springs', up: [6], main: true, make(p, up, lo, hi) {
    p.box(-4, 4, -3.6, 3.6, -60 - p.y, 3, 'tower'); p.pad(0, -A - 1.6, 0); p.pad(0, 1.6, 3)
    p.box(-1.6, 1.6, A - 0.06, A + 0.1, up - 3, up - 0.1, 'red')
    p.way(lo, hi, [0, -A - 13], [0, -A - 2.2, 0, 'jump'], [0, -1, 3], [0, 1, 3, 'jump'], [0, A + 3, up], [0, A + 7, up])
    p.way(hi, lo, [0, A + 13, up], [0, A + 0.7, up, 'jump'], [0, 0, 3], [0, -2.9, 3, 'jump'], [0, -A - 3, 0], [0, -A - 7, 0])
  } },
  { name: 'screen', up: [0], main: true, make(p, _up, lo, hi) { // a hoarding to run along
    p.box(0, 0.8, -A - 2, A + 2, -11, 7, 'red')
    for (const [d, a, b] of [[0, lo, hi], [180, hi, lo]] as const) { const o = p.from(d ? 0.8 : 0, 0, d); o.way(a, b, [-1.2, -A - 13], [-0.9, -A - 0.7, 0, 'jump'], [-0.4, 0, 1], [-0.6, A - 2.6, 1, 'jump'], [-1, A + 5, 0], [-1, A + 9, 0]) }
  } },
  { name: 'pipe', up: [0], make(p, _up, lo, hi) { p.box(-0.7, 0.7, -A - 0.4, A + 0.4, -0.6, 0.3, 'duct'); p.walk(lo, hi, [0, -A - 11], [0, -A, 0.3], [0, A, 0.3], [0, A + 7]) } },
  { name: 'cable', up: [3, 6], make(p, up, lo, hi) { // only ever down
    const y0 = up + 3.3, y1 = up > 4 ? 5 : 3.2, l = A + 6.5
    p.zip(0, A + 3, y0, 0, -l, y1); p.post(0, A + 3.2, up, y0 + 0.3); p.post(0, -l - 0.6, 0, y1 + 0.3)
    p.way(hi, lo, [0, A + 13, up], [0, A + 1.4, up, 'jump'], [0, -l + 1, 0], [0, -l - 3, 0])
  } },
  { name: 'glass', up: [6], make(p, up, lo, hi) { // slide down, and leap off the end
    p.box(-2.2, 2.2, -1.5, A, -46, up - 2, 'slope', 4); p.way(hi, lo, [0, A + 13, up], [0, A + 1, up, 'slide'], [0, -1, 2, 'jump'], [0, -A - 5, 0], [0, -A - 9, 0])
  } },
]
