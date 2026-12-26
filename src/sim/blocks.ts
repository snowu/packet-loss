// The pieces the city is made of: blocks some 75 metres across, laid out by hand, and the ways over the avenues between them.
// Every block keeps the same promise: at the middle of each side a roof 20 wide and 15 deep, level with the block's own ground (0),
// with nothing in the way on it. The four corners are picked from a set of their own (`Corner`): yards to drop into, towers to climb,
// glass to slide down, walls to run round. So any block, turned or mirrored, joins any other, and what lies between is one of the `CROSSINGS`.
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
  /** corners with room for something tall on the outside of them */
  open = new Set<string>()
  private s: ReturnType<World['section']>
  constructor(public w: World, public key: string, public x: number, public y: number, public z: number, public deg: number, public m: 1 | -1 = 1) { this.s = w.section(x, y, z, deg) }

  /** The same plan, seen from another spot and heading: 90 is to the left. */
  from(r: number, f: number, deg: number, y = 0): Plan {
    const p = this.s.at(r * this.m, f), o = new Plan(this.w, this.key, p.x, this.y + y, p.z, this.deg + deg * this.m, this.m)
    o.roofs = this.roofs; o.spots = this.spots; o.rings = this.rings; o.ports = this.ports; o.open = this.open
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

  /** The way over the alley between two roofs that face each other, both ways. `at`: how far along the edge; `most`: how much room there is on the second. */
  join(an: string, bn: string, at: number, most = 14, turned = false) {
    const a = this.roofs.get(an)!, b = this.roofs.get(bn)!
    if (a.y > b.y) { this.join(bn, an, at, most, true); return } // a is the lower
    const side = b.r0 >= a.r1 || b.r1 <= a.r0, dir = side ? (b.r0 >= a.r1 ? 1 : -1) : b.f0 >= a.f1 ? 1 : -1
    const edge = side ? (dir > 0 ? a.r1 : a.r0) : dir > 0 ? a.f1 : a.f0, far = side ? (dir > 0 ? b.r0 : b.r1) : dir > 0 ? b.f0 : b.f1
    const g = Math.abs(far - edge), up = b.y - a.y, deep = side ? [a.r1 - a.r0, b.r1 - b.r0] : [a.f1 - a.f0, b.f1 - b.f0]
    const deg = side ? (dir > 0 ? -90 : 90) : dir > 0 ? 0 : 180
    const o = side ? this.from(edge, at, deg, a.y) : this.from(at, edge, deg, a.y), back = side ? this.from(far, at, deg + 180, b.y) : this.from(at, far, deg + 180, b.y)
    const tight = turned ? 0 : 1, run = (n: number) => -Math.min(n === tight ? most : 14, deep[n] - 2), on = Math.min(6, turned ? 6 : most - 1.6), home = turned ? Math.min(6, most - 1.6) : 6
    if (up > 6) throw new Error(`${an} ${bn}: ${up} is too high for a leap or a pad`)
    if (up > 1.5) o.box(-1.6, 1.6, g - 0.06, g + 0.1, up - 3, up - 0.1, 'red')
    if (up > 2.7) { o.pad(0, -2.6, 0); o.way(an, bn, [0, run(0)], [0, -3.2, 0, 'jump'], [0, g + 2.5, up], [0, g + on, up]) }
    else o.way(an, bn, [0, run(0)], [0, -0.7, 0, 'jump'], [0, g + 2.5, up], [0, g + on, up])
    back.way(bn, an, [0, run(1)], [0, -0.7, 0, 'jump'], [0, g + (up > 3.2 ? 4 : 2.5), -up, up > 3.2 ? 'roll' : 'run'], [0, g + Math.min(-run(0), up > 3.2 ? 9 : home), -up])
  }

  /** Up between two faces, kicking from one to the other: 10.6 to the top. From the foot of the building ahead. */
  chimney(a: string, b: string) {
    this.box(-1.6, 1.6, -0.08, 0.1, 0, 10.4, 'red'); this.box(-2.4, 2.4, -5.2, -4.4, 3.2, 10, 'wall'); this.box(-1.6, 1.6, -4.5, -4.32, 3.3, 9.8, 'red')
    for (const k of [-2.4, 2]) this.box(k, k + 0.4, -5.2, -4.4, 0, 3.2, 'duct')
    this.tip(0, -13, 0, 'chimney', 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again')
    this.way(a, b, [0, -12], [0, -1.6, 0, 'kick'], [0, -4, 5, 'again'], [0, 3, 10.6], [0, 6, 10.6])
  }
  /** Up a building of 10.6, from its foot, in one of the ways there are. They all fit the same place. */
  rise(kind: Rise, a: string, b: string) { this[kind](a, b) }
  /** On a hoist: jump for the line, and it winches you up over the edge. */
  hoist(a: string, b: string) {
    this.zip(0, -11, 2.9, 0, 1.9, 14.7); this.post(0, -11.3, 0, 3.2); this.box(-0.55, 0.55, -11.5, -10.8, 3.2, 3.9, 'duct'); this.post(0, 2, 10.6, 15)
    this.tip(0, -17, 0, 'hoist', 'Jump at the hoist: it pulls you up', 'Jump at the hoist: it pulls you up')
    this.way(a, b, [0, -17], [0, -11.6, 0, 'jump'], [0, 3, 10.6], [0, 6, 10.6])
  }
  /** On the air of a great fan in the roof. */
  blower(a: string, b: string) {
    this.s.fan(0, -2.5, 0.3, 2.3, 12.9)
    this.box(-2.3, 2.3, -4.8, -0.2, 0, 0.3)
    this.tip(0, -12, 0, 'fan', 'Run on to the fan and keep going: the air carries you up', 'Run on to the fan and keep going: the air carries you up')
    this.way(a, b, [0, -12], [0, -2.4, 0.3], [0, 3, 10.6], [0, 6, 10.6])
  }
  /** On springs, with a ledge half way. */
  springs(a: string, b: string) {
    this.box(-2.8, 2.8, -6, 0.05, -0.02, 5.2, 'tower'); this.pad(0, -8.6, 0); this.pad(0, -2.4, 5.2)
    this.box(-1.6, 1.6, -6.06, -5.9, 2.2, 5.1, 'red'); this.box(-1.6, 1.6, -0.06, 0.1, 7.6, 10.5, 'red')
    this.way(a, b, [0, -16], [0, -9.2, 0, 'jump'], [0, -4.6, 5.2], [0, -2.6, 5.2, 'jump'], [0, 3, 10.6], [0, 6, 10.6])
  }
  /** A wall to run straight up. */
  climb(a: string, b: string, up: number) {
    this.box(-1.4, 1.4, -0.06, 0.1, 0, up - 0.1, 'red'); this.way(a, b, [0, -11], [0, -1.4, 0, 'jump'], [0, 3, up], [0, 6, up])
  }
  /** Off the edge of a tall one: a long way down, and only a roll saves your speed. */
  dive(a: string, b: string, g: number, down: number) {
    this.box(-3, 3, 0.02, 0.2, -2.5, -0.1, 'red'); this.way(a, b, [0, -12], [0, -0.7, 0, 'jump'], [0, 13, -down, 'roll'], [0, Math.max(g + 8, 16), -down])
  }
  cable(a: string, b: string, l: number, y0: number, y1: number, down: number, run = 13) {
    this.zip(0, -6, y0, 0, l, y1); this.post(0, -6.2, 0, y0 + 0.3); this.post(0, l + 0.3, down, y1 + 0.3)
    this.way(a, b, [0, -run], [0, -2.4, 0, 'jump'], [0, l - 1, down], [0, l + 4, down])
  }
  /** Up on to the next storey, where one building stands against another: 2 to 3.6. And back down. */
  storey(a: string, b: string, up: number, run = 6, on = 4) {
    this.box(-1.5, 1.5, -0.06, 0.1, Math.max(0, up - 3), up - 0.1, 'red')
    this.way(a, b, [0, -run], [0, -1.2, 0, 'jump'], [0, 1.6, up], [0, on, up]); this.way(b, a, [0, on, up], [0, 0.6, up], [0, -2.6, 0], [0, -run, 0])
  }
  /** A wall too high for that, with a ramp at its foot: 4.4 to 6. */
  scale(a: string, b: string, up: number, run = 10) {
    this.box(-2.4, 2.4, -5, 0, -0.5, 0.7, 'slope', 1.4); this.box(-1.4, 1.4, -0.06, 0.1, 1.4, up - 0.1, 'red')
    this.way(a, b, [0, -run], [0, -1.4, 1, 'jump'], [0, 3, up], [0, 6, up])
  }
  /** Off an edge and down, rolling out of it. */
  plunge(a: string, b: string, down: number, run = 8, at = 9, on = 14) { this.way(a, b, [0, -run], [0, -0.7, 0, 'jump'], [0, at, -down, 'roll'], [0, on, -down]) }
  /** A pitched roof of tiles, its ridge running across: up one side, and it slides you down the other. */
  tiled(name: string, r0: number, r1: number, f0: number, f1: number, eave: number, ridge: number) {
    const mid = (f0 + f1) / 2, rise = ridge - eave
    this.roofs.set(name, { r0, r1, f0, f1, y: eave }); this.box(r0, r1, f0, f1, -60 - this.y, eave - 0.01, 'tower')
    this.box(r0 - 0.3, r1 + 0.3, f0, mid, eave - 0.2, eave + rise / 2, 'tiles', rise); this.box(r0 - 0.3, r1 + 0.3, mid, f1, eave - 0.2, eave + rise / 2, 'tiles', -rise)
  }
  /** A round tank, near enough: eight sides, `a` from the middle to each. */
  tank(name: string, r: number, f: number, a: number, y: number) {
    for (let k = 0; k < 4; k++) { const o = this.from(r, f, k * 45); o.box(-a * 0.4142, a * 0.4142, -a, a, -60 - this.y, y - k * 0.004, 'wall') }
    this.roofs.set(name, { r0: r - a, r1: r + a, f0: f - a, f1: f + a, y })
  }
  /** A water butt up on legs, as old roofs have. */
  butt(r: number, f: number, y: number) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(r + a * 0.95 - 0.1, r + a * 0.95 + 0.1, f + b * 0.95 - 0.1, f + b * 0.95 + 0.1, y, y + 2.4, 'duct')
    for (let k = 0; k < 4; k++) { const o = this.from(r, f, k * 45, y); o.box(-0.62, 0.62, -1.5, 1.5, 2.4, 5 - k * 0.004, 'prop') }
    for (let k = 0; k < 4; k++) { const o = this.from(r, f, k * 45, y); o.box(-0.42, 0.42, -1, 1, 5, 5.5 - k * 0.004, 'duct') }
  }
}

/** The four roofs of the promise. How far in they reach is up to the block. */
function ports(p: Plan, n = 22, w = 22, s = 22, e = 22) {
  for (const r of [p.roof('n', -10, 10, n, HALF), p.roof('w', -HALF, -w, -10, 10), p.roof('s', -10, 10, -HALF, -s), p.roof('e', e, HALF, -10, 10)]) p.ports.add(r.id)
}
/** What a corner of a block can be. All but `low` and `high` belong to whoever knows a move: no corner is only another roof to hop on to. */
type Rise = 'chimney' | 'hoist' | 'blower' | 'springs'
type Corner = 'well' | 'well2' | 'tower2' | 'tower' | 'slide' | 'slide2' | 'bend' | 'bend2' | 'low' | 'high' | 'low*' | 'high*' // *: with a delivery ring
/** The four corners, from the north west round by the south. Each joins the two sides next to it. */
function corners(p: Plan, ...kinds: [Corner, Corner, Corner, Corner]) {
  const names = ['nw', 'sw', 'se', 'ne'], from = ['w', 's', 'e', 'n'], to = ['n', 'w', 's', 'e']
  kinds.forEach((kind, k) => corner(p.from(0, 0, 90 * (k + 1)), kind, names[k], from[k], to[k], p))
}
/** One of them, seen as the one to the north east: `a` is the side to the west of it, `b` the one to the south. */
function corner(p: Plan, kind: Corner, name: string, a: string, b: string, whole: Plan) {
  const set = (y: number) => p.roofs.set(name, { ...at, y }), n = name, at = { nw: { r0: -HALF, r1: -15, f0: 15, f1: HALF }, sw: { r0: -HALF, r1: -15, f0: -HALF, f1: -15 }, se: { r0: 15, r1: HALF, f0: -HALF, f1: -15 }, ne: { r0: 15, r1: HALF, f0: 15, f1: HALF } }[name]!
  // the same from either side: a lane out of `a`, and its mirror image out of `b`
  const lanes = (go: (o: Plan, side: string, s: 1 | -1) => void, d: number) => { go(p.from(10 + d, 30, -90), a, 1); go(p.from(30, 10 + d, 0), b, -1) }
  const L = (o: Plan, r: number, s: 1 | -1) => o.from(r * s, 0, 0) // r: towards the outside of town is minus
  const [up1, up2]: [Rise, Rise] = kind === 'well' ? ['hoist', 'blower'] : kind === 'well2' ? ['springs', 'chimney'] : kind === 'tower' ? ['blower', 'springs'] : ['chimney', 'hoist']
  if (kind === 'well' || kind === 'well2') { // a yard ten metres down: drop in, and climb out by either chimney
    set(-10.5); p.box(10, HALF, 15, HALF, -60 - p.y, -10.5, 'tower'); p.box(15, HALF, 10, 15, -60 - p.y, -10.5, 'tower')
    lanes((o, side, s) => { L(o, -4.6, s).dive(side, n, 6, 10.5); o.from(2.6 * s, 0, 180, -10.5).rise(s > 0 ? up1 : up2, n, side) }, 0)
    p.packet(33, 33, -10.5)
  } else if (kind === 'tower' || kind === 'tower2') { // ten metres up by a chimney, and a dive off it
    set(10.6); p.box(10, 24, 22.5, HALF, -60 - p.y, 0, 'tower'); p.box(22.5, HALF, 10, 24, -60 - p.y, 0, 'tower'); p.box(24, HALF, 24, HALF, -60 - p.y, 10.6, 'tower')
    lanes((o, side, s) => { L(o, 2, s).rise(s > 0 ? up1 : up2, side, n); L(o, -4.6, s).from(0, 0, 180, 10.6).plunge(n, side, 10.6, 9.6, 12, 17) }, 14)
    p.packet(28, 28, 10.6)
  } else if (kind === 'slide' || kind === 'slide2') { // up a chimney on one side, and the whole height of it down a glass roof on the other
    set(10.6); const o = kind === 'slide' ? p : new Mirrored(p), [x, y] = kind === 'slide' ? [a, b] : [b, a]
    o.box(10, 24, 22.5, HALF, -60 - p.y, 0, 'tower'); o.box(24, HALF, 30, HALF, -60 - p.y, 10.6, 'tower')
    o.from(24, 33.4, -90).rise(kind === 'slide' ? 'hoist' : 'blower', x, n)
    const g = o.from(30.4, 30, 180, 10.6); g.box(-4.6, 4.6, 0, 20, -10.7, -5.3, 'slope', -10.6); g.box(-4.6, 4.6, 0, 20, -70.6 - p.y, -10.65, 'tower')
    g.way(n, y, [-2, -5], [0, -1, 0, 'slide'], [0, 10, -5.3], [0, 21, -10.6], [0, 28, -10.6])
    o.packet(27, 36, 10.6)
  } else if (kind === 'bend' || kind === 'bend2') { // out along the side of a tall building, and round the corner of it
    set(17); const o = kind === 'bend' ? p : new Mirrored(p), [x, y] = kind === 'bend' ? [a, b] : [b, a]
    o.box(10.1, 21, 17, 28.4, -60 - p.y, 17, 'tower'); o.box(25, HALF, 10, 24, -60 - p.y, 0, 'tower')
    const g = o.from(10, 31, -90); g.box(2.45, 2.62, 0.1, 11, -8, 8, 'red'); g.box(2.6, 14, 10.98, 11.15, -8, 8, 'red')
    g.tip(0, -7, 0, 'corner', 'Run along the wall and look round the corner as you reach it to run on. <kbd>Space</kbd> to kick off', 'Run along the wall and look round the corner as you reach it to run on. <b>Jump</b> to kick off')
    g.way(x, y, [0, -14], [1.5, -1, 0, 'jump'], [2.4, 4, 1], [2.3, 10.4, 1], [4.6, 11.5, 1], [8.6, 11.5, 1, 'jump'], [14, 19], [17, 23])
    o.packet(35, 21, 0)
  } else {
    const y = kind[0] === 'l' ? -5.4 : 5.4; whole.roof(n, at.r0, at.r1, at.f0, at.f1, y)
    const c = (v: string) => (v === 'n' || v === 's' ? (n[0] === 'n' ? 30 : -30) : n[1] === 'e' ? 30 : -30)
    whole.join(a, n, c(a)); whole.join(b, n, c(b))
    if (kind.endsWith('*')) p.ring(33, 33, y, 180); else { whole.open.add(n); p.packet(20, 34, y) }
  }
}
/** The same corner with its two sides swapped over. */
class Mirrored extends Plan {
  constructor(p: Plan) { super(p.w, p.key, p.x, p.y, p.z, p.deg - 90 * p.m, -p.m as 1 | -1); this.roofs = p.roofs; this.spots = p.spots; this.rings = p.rings; this.ports = p.ports; this.open = p.open }
}

export interface Block { name: string; at: 'old' | 'core' | 'works'; make(p: Plan): void }
export const BLOCKS: Block[] = [
  { name: 'Four courts', at: 'old', make(p) { // small roofs, two up and two down
    ports(p); corners(p, 'well', 'high*', 'slide', 'tower')
    p.roof('a', -17, -2.2, 2.2, 17, 3); p.roof('b', 2.2, 17, 2.2, 17, -2.6); p.roof('c', -17, -2.2, -17, -2.2, -2.6); p.roof('d', 2.2, 17, -17, -2.2, 3)
    p.join('a', 'b', 9); p.join('c', 'd', -9); p.join('a', 'c', -9); p.join('b', 'd', 9)
    p.join('n', 'a', -6); p.join('n', 'b', 6); p.join('w', 'a', 6); p.join('w', 'c', -6); p.join('s', 'c', -6); p.join('s', 'd', 6); p.join('e', 'b', 6); p.join('e', 'd', -6)
    p.box(-16.6, -14, 14, 16.6, 3, 5.6); p.box(14, 16.6, -16.6, -13.6, 3, 5.6)
   
    p.packet(-4.4, 4.4, 3); p.packet(15.4, -4.6, 3);
  } },
  { name: 'The garden', at: 'old', make(p) { // a sunken court: easy to drop into, springs to get out
    ports(p); corners(p, 'tower2', 'low', 'bend', 'high*')
    p.roof('g', -17, 17, -17, 17, -4.4)
    p.join('n', 'g', -5); p.join('s', 'g', 5); p.join('e', 'g', 5); p.join('w', 'g', -5)
    for (const [r, f] of [[-12.5, 7], [8, 10], [-8.5, -10.5]]) p.box(r - 2.5, r + 2.5, f - 1.5, f + 1.5, -4.4, -3.4) // planters
    p.shelter(12.6, -11, -4.4, 2)
    p.packet(0, 0, -4.4); p.packet(12.6, -11, -4.4);
  } },
  { name: 'The beacon', at: 'core', make(p) { // one tower. Two climbs from the east, or the chimney from the west
    ports(p, 16, 9, 16, 19); corners(p, 'bend', 'low*', 'well2', 'high')
    p.roof('t', -9, 9, -9, 9, 10.6); p.roof('m', 9, 19, -9, 9, 6)
    p.from(-9, 0, -90).hoist('w', 't')
    for (const [f, up, to, a, b] of [[4, 19, 0, 'e', 'm'], [-4, 9, 6, 'm', 't']] as const) { // a ramp at the foot of each, to start from higher up
      const o = p.from(up, f, 90, to), rise = 1.4
      o.box(-2.4, 2.4, -5, 0, -0.5, rise / 2, 'slope', rise); o.box(-1.4, 1.4, -0.06, 0.1, rise, (b === 't' ? 4.6 : 6) - 0.1, 'red')
      o.way(a, b, [0, b === 't' ? -9.4 : -14], [0, -1.4, 1, 'jump'], [0, 3, b === 't' ? 4.6 : 6], [0, 6, b === 't' ? 4.6 : 6])
    }
    p.from(0, 9, 0, 10.6).dive('t', 'n', 7, 10.6); p.from(0, -9, 180, 10.6).dive('t', 's', 7, 10.6)
    p.from(16.8, 9, 0, 6).way('m', 'ne', [0, -12], [0, -0.7, 0, 'jump'], [0, 10.5, -0.6, 'roll'], [0, 17, -0.6])
    p.box(-8.6, -6, 5.6, 8.6, 10.6, 13); p.box(-1.2, 1.2, -1.2, 1.2, 10.6, 11.6)
    p.packet(5.6, 5.6, 10.6); p.packet(17.4, -7.4, 6);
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
    p.packet(-17, 6, 2.6); p.packet(8, 8.4, 0);
  } },
  { name: 'Screen row', at: 'core', make(p) { // nothing in the middle but the backs of screens
    ports(p, 16.5, 22, 16.5, 22); corners(p, 'slide', 'well', 'high*', 'low')
    p.box(2.4, 3.2, -14, 1.5, -10, 8, 'red'); p.box(-3.2, -2.4, -1.5, 14, -10, 8, 'red')
    for (const [d, a, b] of [[0, 's', 'n'], [180, 'n', 's']] as const) p.from(0, 0, d).way(a, b, [0, -28], [0.9, -17, 0, 'jump'], [2.1, -10.5, 1], [2, -1.8, 1, 'jump'], [-2.1, 6.5, 1], [-1.8, 12.6, 1, 'jump'], [0, 21, 0], [0, 25, 0])
    p.tip(0, -22, 0, 'walls', 'Run along one screen, then <kbd>Space</kbd> to kick over to the next', 'Run along one screen, then <b>Jump</b> to kick over to the next')
   
   
  } },
  { name: 'The site', at: 'works', make(p) { // four girders to a slab with nothing round it
    ports(p); corners(p, 'tower', 'bend', 'low*', 'slide2')
    p.box(-5, 5, -5, 5, -60 - p.y, -0.3, 'tower'); p.roofs.set('c', { r0: -5, r1: 5, f0: -5, f1: 5, y: -0.3 })
    for (const [i, a] of SIDES.entries()) {
      const o = p.from(0, 0, i * 90) // out from the slab
      o.box(-0.75, 0.75, 4.5, 11.6, -0.82, -0.28, 'red'); o.box(-0.75, 0.75, 15, 22.5, -0.5, 0.02, 'red')
      o.way('c', a, [0, -4], [0, 10.9, -0.3, 'jump'], [0, 18, 0], [0, 25, 0], [0, 28, 0])
      p.from(0, 0, i * 90 + 180).way(a, 'c', [0, -33], [0, -23], [0, -15.7, 0, 'jump'], [0, -8.4, -0.3], [0, 0, -0.3])
    }
    // a crane standing in the corner of it, and its cable
    p.box(-14.4, -13, 13, 14.4, -60 - p.y, 21, 'duct'); p.box(-14.2, 13, 13.3, 14.1, 19, 19.8, 'duct'); p.box(-19, -14, 12.8, 14.6, 18.2, 20, 'prop')
    p.box(1.6, 3.4, -3.4, -1.6, -0.3, 0.7);
    p.packet(-3.4, 3.4, -0.3);
  } },
  { name: 'The twins', at: 'core', make(p) { // two towers, a chimney up the side of each, and a leap between the tops
    ports(p, 16, 17, 16, 17); corners(p, 'low*', 'bend', 'slide2', 'well2')
    p.roof('a', -17, -3, -9, 9, 10.6); p.roof('b', 3, 17, -9, 9, 10.6)
    p.from(-17, 2, -90).springs('w', 'a'); p.from(17, -2, 90).chimney('e', 'b')
    p.join('a', 'b', -4)
    p.from(-7, 9, 0, 10.6).dive('a', 'n', 7, 10.6); p.from(7, 9, 0, 10.6).dive('b', 'n', 7, 10.6); p.from(-7, -9, 180, 10.6).dive('a', 's', 7, 10.6); p.from(7, -9, 180, 10.6).dive('b', 's', 7, 10.6)
    p.box(-16.6, -14, 6, 8.6, 10.6, 13); p.box(14, 16.6, -8.6, -6, 10.6, 13)
    p.packet(-14.5, -6.5, 10.6); p.packet(14.5, 6.5, 10.6);
  } },
  { name: 'The freight yard', at: 'works', make(p) { // over the tops of the containers, or round between them
    ports(p); corners(p, 'slide2', 'low*', 'tower2', 'bend')
    p.roof('c', -17, 17, -17, 17, -2.4)
    p.join('n', 'c', -8); p.join('w', 'c', -8); p.join('s', 'c', 8); p.join('e', 'c', 8)
    p.box(-1.5, 1.5, -14.6, -2.5, -2.4, 0.2, 'wall'); p.box(-1.5, 1.5, 2.5, 14.6, -2.4, 0.2, 'wall')
    for (const d of [0, 180]) p.from(0, 0, d).way(d ? 'n' : 's', d ? 's' : 'n', [0, -34], [0, -22.7, 0, 'jump'], [0, -10], [0, -3.2, 0.2, 'jump'], [0, 5, 0.2], [0, 13.9, 0.2, 'jump'], [0, 25, 0], [0, 29, 0])
    p.box(-13.5, -11, -2, 9, -2.4, 0.2, 'wall'); p.box(11, 13.5, -9, 2, -2.4, 0.2, 'wall')
    for (const r of [-15.6, 15]) for (const f of [-15.6, 15]) p.box(r, r + 0.6, f, f + 0.6, -2.4, 9, 'duct') // the gantry
    for (const f of [-15.6, 15]) p.box(-15.6, 15.6, f, f + 0.6, 9, 9.8, 'duct')
    p.box(-1.4, 1.4, -15.6, 15.6, 9.8, 10.6, 'duct')
    p.packet(-12.2, 3, 0.2); p.packet(0, 7, 0.2);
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
    p.packet(-14.4, 14.4, 1); p.packet(10, 14, -0.4);
  } },
  { name: 'The long hall', at: 'old', make(p) { // two clean vaults for the speed, and a gap that wants it
    ports(p, 9.8, 15, 0, 15); corners(p, 'bend2', 'high', 'low*', 'well')
    for (const f of [-16.6, -7.6]) p.box(-4, 4, f, f + 0.8, 0, 1, 'red')
    p.fast(0, -9, 0, 12, 10.8); p.box(-3, 3, 9.74, 9.9, -2.6, -0.1, 'red')
    p.way('s', 'n', [0, -34], [0, -18.9, 0, 'hop'], [0, -9.9, 0, 'hop'], [0, -0.4, 0, 'jump'], [0, 16, 0], [0, 21, 0])
    p.join('s', 'w', -5); p.join('s', 'e', -5)
    p.box(-9.6, -7, -3, -0.4, 0, 2.4);
    p.packet(8, -2, 0);
  } },
  { name: 'The spire', at: 'core', make(p) { // the tallest there is: two chimneys up, and one very long way down
    ports(p, 16, 19, 16, 22); corners(p, 'high*', 'slide', 'bend', 'low')
    p.roof('d', -19, -4, -9, 9, 10.6); p.roof('t', -4, 10, -9, 9, 21.2)
    p.from(-19, 0, -90).blower('w', 'd'); p.from(-4, 0, -90, 10.6).chimney('d', 't')
    p.from(10, 0, -90, 21.2).dive('t', 'e', 12, 21.2); p.from(-4, -5.4, 90, 21.2).plunge('t', 'd', 10.6, 12, 11, 13)
    p.from(-7.3, 9, 0, 10.6).dive('d', 'n', 7, 10.6); p.from(-7.3, -9, 180, 10.6).dive('d', 's', 7, 10.6)
    p.box(6, 9, 5, 8.4, 21.2, 23.8); p.box(-16, -13, 5.6, 8.4, 10.6, 13)
    p.packet(5.6, -6.6, 21.2); p.packet(-16, -6.6, 10.6);
  } },
  { name: 'The pit', at: 'works', make(p) { // dug out for something that was never built: glass down one side, and a chimney up the other
    ports(p, 22, 22, 15, 22); corners(p, 'tower', 'slide2', 'high*', 'slide')
    p.roof('g', -12, 12, 2, 22, -10.6); p.roof('a', 12, 22, -2, 15, -5.3); p.roof('b', -22, -12, -2, 15, -5.3)
    const o = p.from(0, -15, 0); o.box(-4, 4, 0, 17, -46, -4, 'slope', -8)
    o.way('s', 'g', [0, -12], [0, -1, 0, 'slide'], [0, 15.6, -7.4], [0, 23, -10.6], [0, 28, -10.6])
    p.from(-3, 22, 0, -10.6).blower('g', 'n')
    p.from(12, 10, -90, -10.6).scale('g', 'a', 5.3); p.from(-12, 10, 90, -10.6).scale('g', 'b', 5.3)
    p.from(22, 4, -90, -5.3).scale('a', 'e', 5.3, 8); p.from(-22, 4, 90, -5.3).scale('b', 'w', 5.3, 8)
    p.from(22, 9, 90).plunge('e', 'a', 5.3, 9, 7, 9); p.from(-22, 9, -90).plunge('w', 'b', 5.3, 9, 7, 9)
    p.box(4.6, 7, 17.6, 20.6, -10.6, -8.2); p.box(17, 20, 11.6, 14, -5.3, -2.7)
    p.packet(8.6, 6, -10.6); p.packet(13.6, 0, -5.3); p.packet(-17, 13, -5.3);
  } },
  { name: 'The sawtooth', at: 'works', make(p) { // a factory lit from the north: up each tooth and off it, or over them one by one the other way
    ports(p); corners(p, 'bend', 'tower2', 'well2', 'high*')
    p.roof('c', -17, 17, -17, 17, -0.4)
    for (let k = 0; k < 4; k++) p.box(-7.4, 7.4, -12 + k * 6.6, -5.4 + k * 6.6, -0.5, 0.23, 'slope', 1.22)
    p.way('s', 'n', [0, -34], [0, -22.7, 0, 'jump'], [0, -10], [0, 0], [0, 9], [0, 13.8, 0.7, 'jump'], [0, 25], [0, 29])
    p.way('n', 's', [0, 34], [0, 22.7, 0, 'jump'], [0, 16.2, -0.4], [0, 16, -0.4, 'hop'], [0, 9.4, -0.4, 'hop'], [0, 2.8, -0.4, 'hop'], [0, -3.8, -0.4, 'hop'], [0, -11], [0, -16.3, -0.4, 'jump'], [0, -25], [0, -29])
    p.join('w', 'c', 0, 7); p.join('e', 'c', 0, 7)
    p.join('n', 'c', -8.9); p.join('s', 'c', 8.9)
    p.box(-16.4, -13.6, 12, 16.4, -0.4, 2.2)
    p.packet(-13, -14, -0.4); p.packet(13, -14.6, -0.4);
  } },
  { name: 'The ziggurat', at: 'core', make(p) { // up it from any side, storey by storey, and a cable off the top
    ports(p); corners(p, 'low', 'bend', 'well', 'slide2')
    p.roof('1', -17, 17, -17, 17, 2.4); p.roof('2', -11, 11, -11, 11, 4.9); p.roof('3', -5, 5, -5, 5, 7.4)
    SIDES.forEach((a, k) => { p.join(a, '1', k % 2 ? 5 : -5, 5.4); p.from(0, 0, k * 90 + 180).from(0, -17, 0, 2.4).from(0, 6, 0).storey('1', '2', 2.5, 5.4, 4.6); p.from(0, 0, k * 90).from(3, -11, 0, 4.9).from(0, 6, 0).storey('2', '3', 2.5, 5.4, 4) })
    p.from(0, 0, 45, 7.4).from(0, 5, 0).cable('3', 'nw', 31, 3.3, -6.1, -9.4, 9.6)
    p.packet(-3.4, -3.4, 7.4); p.packet(8, 8, 4.9); p.packet(-14.4, 14.4, 2.4);
  } },
  { name: 'The skyway', at: 'core', make(p) { // two slabs and a bridge between them, over a street with roofs of its own
    ports(p); corners(p, 'slide', 'low*', 'bend2', 'well2')
    p.roof('a', -17, -4, -17, 17, 4.9); p.roof('b', 4, 17, -17, 17, 4.9); p.roof('u', -4, 4, -17, 17, -4.8)
    p.box(-4.6, 4.6, -1.3, 1.3, 4.55, 4.9, 'roof'); p.walk('a', 'b', [-11, 0, 4.9], [-5, 0, 4.9], [5, 0, 4.9], [11, 0, 4.9])
    p.join('a', 'b', 12)
    p.join('n', 'a', -8); p.join('s', 'a', -8); p.join('n', 'b', 8); p.join('s', 'b', 8); p.join('n', 'u', 0); p.join('s', 'u', 0)
    p.join('w', 'a', -6); p.join('e', 'b', 6)
    p.box(-16.4, -13.6, 8, 11, 4.9, 7.5); p.box(13.6, 16.4, -11, -8, 4.9, 7.5); p.butt(-14.6, -14.6, 4.9)
    p.packet(14.4, 14.4, 4.9); p.packet(3.4, 0, -4.8);
  } },
  { name: 'The car park', at: 'works', make(p) { // round and up by the ramps, or straight up the inside of them
    ports(p); corners(p, 'well', 'bend2', 'low*', 'high')
    const q = [['1', -17, 0, -17, 0], ['2', 0, 17, -17, 0], ['3', 0, 17, 0, 17], ['4', -17, 0, 0, 17]] as const
    q.forEach(([n, r0, r1, f0, f1], k) => p.roof(n, r0, r1, f0, f1, k * 2.6))
    for (let k = 0; k < 3; k++) {
      const o = p.from(0, 0, -90 + 90 * k, k * 2.6), a = `${k + 1}`, b = `${k + 2}`
      o.box(5, 9, -11, 0, -0.1, 1.3, 'slope', 2.6); o.walk(a, b, [7, -13], [7, -10.8], [7, 0.4, 2.6], [7, 3.6, 2.6])
      o.from(13, 0, 0).storey(a, b, 2.6, 8, 5)
      o.box(1, 4.6, -16.4, -14.6, 0, 1.3); o.box(9.8, 13.2, -16.4, -14.6, 0, 1.3) // parked
    }
    p.join('w', '1', -8.5, 7); p.join('s', '1', -5, 7); p.join('s', '2', 8.5, 7); p.join('e', '2', -5, 7); p.join('n', '3', 5, 7); p.join('e', '3', 8.5, 7)
    p.from(-7, 17, 0, 7.8).plunge('4', 'n', 7.8, 12, 11, 16); p.from(-17, 6, 90, 7.8).plunge('4', 'w', 7.8, 12, 11, 16)
    p.box(-16.4, -13.6, 0.6, 3.6, 7.8, 10.4)
    p.packet(-14, 14.4, 7.8); p.packet(11, 14.4, 5.2);
  } },
  { name: 'The viaduct', at: 'works', make(p) { // a train that will not be leaving, over low roofs
    ports(p); corners(p, 'high*', 'well2', 'slide', 'tower')
    p.roof('u', -17, 17, -17, 17, -4.6)
    p.box(-19, 19, -2.6, 2.6, 3.8, 4.6, 'roof'); p.roofs.set('v', { r0: -19, r1: 19, f0: -2.6, f1: 2.6, y: 4.6 })
    for (const r of [-14, 0, 14]) { p.box(r - 0.8, r + 0.8, -1.6, 1.6, -4.6, 3.8, 'duct') }
    for (const r of [-12.4, -3.9, 4.6]) p.box(r, r + 7.8, -1.5, 1.5, 4.6, 7.2, 'wall')
    p.roofs.set('z', { r0: -12.4, r1: 12.4, f0: -1.5, f1: 1.5, y: 7.2 })
    p.join('n', 'u', -8.5); p.join('s', 'u', 8.5); p.join('w', 'u', 8); p.join('e', 'u', -8)
    p.join('w', 'v', 0, 6); p.join('e', 'v', 0, 6)
    for (const [d, a] of [[-90, 'e'], [90, 'w']] as const) {
      const o = p.from(0, 0, d, 4.6)
      o.box(-1.4, 1.4, -12.46, -12.3, 0, 2.5, 'red')
      o.way('v', 'z', [0, -18.4], [0, -13.7, 0, 'jump'], [0, -10.5, 2.6], [0, -8, 2.6]); o.way('z', a, [0, -11, 2.6], [0, -4.4, 2.6, 'jump'], [0, 0, 2.6], [0, 4, 2.6, 'jump'], [0, 8, 2.6], [0, 12, 2.6, 'jump'], [0, 24, -4.6, 'roll'], [0, 29, -4.6])
    }
    p.walk('v', 'v', [-18, 2.1, 4.6], [18, 2.1, 4.6])
    p.box(6, 10, 9, 13, -4.6, -3.4); p.box(-12, -8, -14, -10, -4.6, -2)
    p.packet(0, 0, 7.2); p.packet(-8, 8, -4.6); p.packet(8, -8, -4.6);
  } },
  { name: 'Tile row', at: 'old', make(p) { // over the old houses: up one side, down the other, and off the eaves
    ports(p); corners(p, 'slide', 'bend', 'tower2', 'low*')
    for (const [r, n] of [[-9.5, 'a'], [9.5, 'c']] as const) {
      p.tiled(n, r - 7, r + 7, -17.4, -2.4, -0.6, 1.9); p.tiled(n + '2', r - 7, r + 7, 2.4, 17.4, -0.6, 1.9)
      p.box(r + (r > 0 ? 3.6 : -5), r + (r > 0 ? 5 : -3.6), -10.8, -9, 0, 3.8); p.box(r + (r > 0 ? 3.6 : -5), r + (r > 0 ? 5 : -3.6), 9, 10.8, 0, 3.8) // chimneys
    }
    const lane = 5.6
    for (const [d, k] of [[0, 1], [0, -1], [180, 1], [180, -1]] as const) {
      const o = p.from(0, 0, d), row = (k > 0) === (d === 0) ? 'c' : 'a', first = row + (d ? '2' : ''), second = row + (d ? '' : '2')
      o.way(d ? 'n' : 's', first, [lane * k, -34], [lane * k, -22.7, 0, 'jump'], [lane * k, -13.6, 0.7], [lane * k, -9.9, 1.9])
      o.way(first, second, [lane * k, -16.6, -0.4], [lane * k, -9.9, 1.9], [lane * k, -3, -0.5, 'jump'], [lane * k, 6.6, 0.8], [lane * k, 9.9, 1.9])
      o.way(second, d ? 's' : 'n', [lane * k, 3.4, -0.4], [lane * k, 9.9, 1.9], [lane * k, 16.8, -0.5, 'jump'], [lane * k, 26, 0], [lane * k, 30, 0])
    }
    p.box(-2, 2, -17, -4, -60 - p.y, -4, 'tower'); p.box(-2, 2, 4, 17, -60 - p.y, -4, 'tower')
   
   
  } },
  { name: 'The church', at: 'old', make(p) { // over the nave from side to side, or along the ridge and up the bell tower
    ports(p, 20, 16, 20, 16); corners(p, 'well', 'high', 'slide2', 'low*')
    const o = p.from(0, 0, -90) // across it
    p.box(-10, 10, -16.4, 16, -60 - p.y, 0.39, 'tower')
    o.box(-16, 16.4, -10.3, -1, 0.2, 2.7, 'tiles', 4.6); o.box(-16, 16.4, 1, 10.3, 0.2, 2.7, 'tiles', -4.6)
    p.box(-1, 1, -16.4, 16, 0.4, 5, 'wall'); p.roofs.set('r', { r0: -1, r1: 1, f0: -16.4, f1: 8, y: 5 })
    for (const [d, a, b] of [[-90, 'w', 'e'], [90, 'e', 'w']] as const) p.from(0, 0, d).way(a, b, [-6, -30], [-6, -16.7, 0, 'jump'], [-6, -6, 2.5], [-6, 0, 5], [-6, 9.8, 0.7, 'jump'], [-6, 21, 0], [-6, 26, 0])
    p.join('s', 'r', 0); p.roof('t', -3.6, 3.6, 8, 16, 9.6)
    p.from(0, 8, 0, 5).climb('r', 't', 4.6); p.from(0, 16, 0, 9.6).plunge('t', 'n', 9.6, 6, 10, 16); p.from(0, 8, 180, 9.6).plunge('t', 'r', 4.6, 5, 6, 12)
    p.box(-2.8, -1.8, 9, 10, 9.6, 12.6, 'duct'); p.box(1.8, 2.8, 9, 10, 9.6, 12.6, 'duct'); p.box(-2.8, -1.8, 14, 15, 9.6, 12.6, 'duct'); p.box(1.8, 2.8, 14, 15, 9.6, 12.6, 'duct'); p.box(-3.1, 3.1, 8.7, 15.3, 12.6, 13, 'duct')
    p.packet(0, 12, 9.6); p.packet(0, -8, 5);
  } },
  { name: 'The arena', at: 'old', make(p) { // down the steps of the stands, over the floor, and up the other side
    ports(p); corners(p, 'tower', 'high*', 'bend2', 'slide')
    const tier = (n: string, a: number, b: number, y: number) => { p.box(-a, a, b, a, -60 - p.y, y, 'tower'); p.box(-a, a, -a, -b, -60 - p.y, y, 'tower'); p.box(-a, -b, -b, b, -60 - p.y, y, 'tower'); p.box(b, a, -b, b, -60 - p.y, y, 'tower'); p.roofs.set(n, { r0: -a, r1: a, f0: -a, f1: a, y }) }
    tier('1', 18, 13, -1); tier('2', 13, 8, -2.2); p.roof('0', -8, 8, -8, 8, -3.4)
    SIDES.forEach((a, k) => {
      const o = p.from(0, 0, k * 90 + 180), out = SIDES[(k + 2) % 4]
      o.way(a, '0', [0, -34], [0, -22.7, 0, 'jump'], [0, -11, -2.2], [0, -5, -3.4], [0, 0, -3.4])
      o.way('0', out, [0, -7, -3.4], [0, 6.6, -3.4, 'hop'], [0, 11.7, -2.2, 'hop'], [0, 17.3, -1, 'jump'], [0, 25, 0], [0, 29, 0])
    })
    p.box(-2.6, 2.6, 3, 6, -3.4, -2.2); for (const r of [-3.4, 3]) p.box(r, r + 0.4, 5.4, 5.8, -3.4, 2.6, 'duct'); p.box(-3.4, 3.4, 5.4, 5.8, 2.6, 3, 'duct') // the stage
    p.packet(0, 4.4, -2.2); p.packet(-5, -5, -3.4);
  } },
  { name: 'The diagonal', at: 'core', make(p) { // one slab laid askew, from corner to corner
    ports(p); corners(p, 'well2', 'low', 'tower2', 'low')
    const o = p.from(0, 0, -45); o.box(-4.4, 4.4, -17, 17, -60 - p.y, -0.2, 'tower'); p.roofs.set('d', { r0: -4, r1: 4, f0: -4, f1: 4, y: -0.2 })
    for (const [d, a, b] of [[-45, 'sw', 'ne'], [135, 'ne', 'sw']] as const) { // sprung up on to it, and a long drop off the other end
      const k = p.from(0, 0, d); k.pad(0, -23.8, -5.4); k.box(-1.6, 1.6, -17.06, -16.9, -3.2, -0.3, 'red')
      k.way(a, 'd', [0, -36, -5.4], [0, -24.4, -5.4, 'jump'], [0, -12, -0.2], [0, -6, -0.2]); k.way('d', b, [0, -8, -0.2], [3, 16.2, -0.2, 'jump'], [4, 28, -5.4, 'roll'], [4, 34, -5.4])
    }
    p.roof('a', -17, -5.4, 5.4, 17, 4.8); p.roof('b', 5.4, 17, -17, -5.4, -4)
    p.join('n', 'a', -8.5, 10); p.join('w', 'a', 8.5, 10); p.join('s', 'b', 8.5, 9); p.join('e', 'b', -8.5, 9)
    p.box(-16.4, -13.8, 13.8, 16.4, 4.8, 7.4); p.butt(14.6, -14.6, -4)
    p.packet(-7.4, 14.4, 4.8); p.packet(8, -14, -4);
  } },
  { name: 'The tanks', at: 'works', make(p) { // round ones, of all heights, from one to the next
    ports(p); corners(p, 'bend', 'high*', 'well', 'low')
    p.tank('a', -9, -9.6, 7, 1.2); p.tank('b', 9.4, -9, 6.6, 3); p.tank('c', 9, 9.4, 7, 4.2); p.tank('d', -9, 9, 6.6, -0.6)
    p.join('a', 'b', -9.3); p.join('b', 'c', 9.2); p.join('c', 'd', 9.2, 9) ; p.join('a', 'd', -9)
    p.join('s', 'a', -8.6); p.join('w', 'a', -8.6); p.join('s', 'b', 9); p.join('e', 'c', 9); p.join('n', 'd', -8.6); p.join('w', 'd', 8.6)
    p.box(-1.4, 1.4, -1.4, 1.4, -60 - p.y, 12, 'duct'); p.box(-1.9, 1.9, -1.9, 1.9, 11, 12.4, 'prop') // a flue
    p.packet(9, 13, 4.2); p.packet(12, -12, 3); p.packet(-12, 12, -0.6);
  } },
  { name: 'The glasshouse', at: 'core', make(p) { // up the back of it, and one long slide down the front
    ports(p, 22, 22, 25, 22); corners(p, 'low*', 'tower', 'bend', 'well2')
    p.roof('m', -15, 15, 11, 18, 5); p.roof('t', -15, 15, 2, 11, 8.6)
    p.join('n', 'm', 5); p.from(-5, 11, 180, 5).storey('m', 't', 3.6, 6, 5)
    const o = p.from(0, 2, 180, 8.6); o.box(-9, 9, 0, 21, -46, -3.6, 'slope', -7.2)
    o.way('t', 's', [5, -7], [5, -1, 0, 'slide'], [5, 20.4, -7, 'jump'], [5, 33, -8.6], [5, 37, -8.6])
    for (const k of [-1, 1]) { const e = p.from(k * 15, 6, k > 0 ? -90 : 90, 8.6); e.plunge('t', k > 0 ? 'e' : 'w', 8.6, 12, 11, 15) }
    p.roof('l', -21.8, -15.2, -12, -1, -2.6); p.roof('k', 15.2, 21.8, -12, -1, -2.6)
    p.packet(-12, 14, 5); p.packet(12, 4, 8.6);
  } },
  { name: 'The hillside', at: 'old', make(p) { // three rows, each looking over the last
    ports(p); corners(p, 'bend2', 'low*', 'slide', 'well')
    p.roof('1', -17, 17, -18, -9, 1.8); p.roof('2', -17, 17, -5.6, 3.4, 4.8); p.roof('3', -17, 17, 6.8, 16.6, 7.8)
    p.join('s', '1', -5, 7); p.join('1', '2', 5, 7); p.join('2', '3', -5, 7)
    p.from(6, 16.6, 0, 7.8).plunge('3', 'n', 7.8, 8, 11, 16)
    p.join('w', '2', 0); p.join('e', '2', 0)
    p.box(12, 15, -17.6, -15, 1.8, 4.4); p.box(-16, -13, -5, -2.4, 4.8, 7.4); p.butt(14.6, 14, 7.8)
    p.packet(-14, 14, 7.8); p.packet(14, 1.6, 4.8); p.packet(-14, -12, 1.8);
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
  { name: 'springs', up: [6, 9], main: true, make(p, up, lo, hi) {
    const y = up / 2; p.box(-4, 4, -3.6, 3.6, -60 - p.y, y, 'tower'); p.pad(0, -A - 1.6, 0); p.pad(0, 1.6, y)
    if (up > 6) p.box(-1.6, 1.6, -3.66, -3.5, y - 3, y - 0.1, 'red')
    p.box(-1.6, 1.6, A - 0.06, A + 0.1, up - 3, up - 0.1, 'red')
    p.way(lo, hi, [0, -A - 13], [0, -A - 2.2, 0, 'jump'], [0, -1, y], [0, 1, y, 'jump'], [0, A + 3, up], [0, A + 7, up])
    if (up > 6) p.way(hi, lo, [2.8, A + 13, up], [2.8, A + 0.7, up, 'jump'], [2.8, 0, y, 'roll'], [2.8, -A - 4, 0], [2.8, -A - 9, 0]) // and just run off the far side
    else p.way(hi, lo, [0, A + 13, up], [0, A + 0.7, up, 'jump'], [0, 0, y], [0, -2.9, y, 'jump'], [0, -A - 3, 0], [0, -A - 7, 0])
  } },
  { name: 'screen', up: [0], main: true, make(p, _up, lo, hi) { // a hoarding to run along
    p.box(0, 0.8, -A - 2, A + 2, -11, 7, 'red')
    for (const [d, a, b] of [[0, lo, hi], [180, hi, lo]] as const) { const o = p.from(d ? 0.8 : 0, 0, d); o.way(a, b, [-1.2, -A - 13], [-0.9, -A - 0.7, 0, 'jump'], [-0.4, 0, 1], [-0.6, A - 2.6, 1, 'jump'], [-1, A + 5, 0], [-1, A + 9, 0]) }
  } },
  { name: 'sunken', up: [0, 3], main: true, make(p, up, lo, hi) { // a low roof in the road: run off the edge, and spring out
    const y = up - 5; p.box(-4, 4, -5, 5, -60 - p.y, y, 'tower')
    for (const [d, a, b, from, to] of [[0, lo, hi, 0, up], [180, hi, lo, up, 0]] as const) {
      const o = p.from(0, 0, d); o.pad(0, 2.6, y); o.box(-1.6, 1.6, A - 0.06, A + 0.1, to - 3, to - 0.1, 'red')
      o.way(a, b, [0, -A - 13, from], [0, -2, y], [0, 2, y, 'jump'], [0, A + 3, to], [0, A + 7, to])
    }
  } },
  { name: 'cable', up: [3, 6, 9], make(p, up, lo, hi) { // only ever down
    const y0 = up + 3.3, y1 = up > 7 ? 6 : up > 4 ? 5 : 3.2, l = A + 4.6 // its foot stands clear of the ways out to the corners
    p.zip(0, A + 3, y0, 0, -l, y1); p.post(0, A + 3.2, up, y0 + 0.3); p.post(0, -l - 0.6, 0, y1 + 0.3)
    p.way(hi, lo, [0, A + 13, up], [0, A + 1.4, up, 'jump'], [0, -l + 1, 0], [0, -l - 3, 0])
  } },
  { name: 'glass', up: [6, 9], make(p, up, lo, hi) { // slide down, and leap off the end
    const drop = up > 6 ? 6.6 : 4, end = up > 6 ? -2.5 : -1.5; p.box(-2.2, 2.2, end, A, -46, up - drop / 2, 'slope', drop); p.way(hi, lo, [0, A + 13, up], [0, A + 1, up, 'slide'], [0, end + 0.5, up - drop, 'jump'], [0, -A - 5, 0], [0, -A - 9, 0])
  } },
]
