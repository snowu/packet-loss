// A course that keeps building itself ahead of you. It is made of moves the other courses have proved,
// with the gaps, the roofs and the choice of moves all getting harder the further you are.
import { DT, ENDLESS, SWARM } from './config'
import type { Input } from './player'
import { Run } from './run'
import { World, type Do, type V3, type Zip } from './world'

type Section = ReturnType<World['section']>
/** Some 85 metres of it: a small world of its own, so it can be drawn and thrown away by itself. */
export class Part extends World {
  from = 0; to = 0
  /** the parts before and after it */
  kin: Part[] = []
  private known: World['solids'] = []
  constructor(public n: number) { super() }
  get all() { const n = this.kin.reduce((a, k) => a + k.solids.length, this.solids.length); return this.known.length === n ? this.known : (this.known = [...this.solids, ...this.kin.flatMap((k) => k.solids)]) }
  get lines(): V3[][] { return [this, ...this.kin].flatMap((k) => k.ways) }
  get cables(): Zip[] { return [this, ...this.kin].flatMap((k) => k.zips) }
}
/** Every move it can deal. `up`: metres gained; `from`: how far in before it turns up; `run`: extra clear roof it needs before it. */
const MOVES = {
  leap: { up: -1, from: 0, run: 0 }, ledge: { up: 2.2, from: 0, run: 0 }, spring: { up: 4, from: 0, run: 0 }, climb: { up: 4.4, from: 0, run: 0 },
  drop: { up: -6, from: 0, run: 0 }, wall: { up: 0, from: 0, run: 0 }, cable: { up: -5, from: 0, run: 0 }, slip: { up: -1, from: 60, run: 3 },
  glass: { up: -13, from: 60, run: 0 }, walls: { up: 0, from: 150, run: 0 }, hoist: { up: 9, from: 100, run: 3 }, stones: { up: 0, from: 150, run: 4 },
  dive: { up: -12, from: 200, run: 3 }, scale: { up: 6, from: 200, run: 6 }, beam: { up: 0, from: 250, run: 0 }, swing: { up: -6, from: 300, run: 10 },
  cables: { up: -11, from: 300, run: 0 }, back: { up: 9.3, from: 350, run: 9 }, zigzag: { up: -1, from: 400, run: 0 },
  corner: { up: 0, from: 150, run: 0 }, bends: { up: 0, from: 300, run: 0 }, across: { up: 1, from: 200, run: 0 }, chimney: { up: 10.6, from: 400, run: 6 }, sprint: { up: -3.5, from: 250, run: 26 },
  // several moves in one, each handing you to the next
  plant: { up: 4.9, from: 500, run: 22 }, bounce: { up: 6, from: 550, run: 0 }, whip: { up: -9, from: 550, run: 0 }, switch: { up: 6.3, from: 650, run: 7 },
  pillars: { up: -1, from: 800, run: 10 }, plunge: { up: -16, from: 900, run: 3 }, weave: { up: -1.6, from: 1000, run: 3 }, wire: { up: -16, from: 1100, run: 0 },
}
export type Move = keyof typeof MOVES
export const ALL = Object.keys(MOVES) as Move[]
/** `r`: how far to the side it comes out */
interface End { f: number; y: number; r?: number; long?: number }

export class Endless extends World {
  parts: Part[] = []
  /** distance along the way of each node of the route */
  miles: number[] = []
  length = 0
  /** every move so far, roughly how far along it is, and its first node on the route */
  dealt: { move: Move; at: number; node: number }[] = []
  private cur = { x: 0, y: 0, z: 0, yaw: 0 }
  private n: number
  private count = 0
  private now!: Part
  private next: Move = 'leap'
  /** how many moves ago each was dealt */
  private since = new Map<Move, number>()

  /** `deal`: only ever these moves, to try them out */
  constructor(public seed: number, private deal: Move[] = ALL) {
    super()
    this.n = seed & 0x7fffffff
    for (let i = 0; i < 5; i++) this.rnd()
    this.start = { x: 0, y: 0, z: 5, yaw: 0 }
    this.next = this.pick(0)
    this.grow(ENDLESS.ahead)
  }

  private rnd() { return (this.n = (this.n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff }
  private span(a: number, b: number) { return a + (b - a) * this.rnd() }

  /** Make sure there is this much of it. Returns true if anything was built: at most one part a call. */
  grow(to: number) {
    let any = false
    while (this.length < to) { this.build(); any = true; if (this.parts.length > 1 && this.length > ENDLESS.ahead) break }
    return any
  }

  /** Forget what is far behind. */
  drop(before: number) {
    while (this.parts.length > 2 && this.parts[0].to < before) {
      const p = this.parts.shift()!, gone = new Set(p.solids)
      this.tips = this.tips.filter((t) => !p.tips.includes(t)); this.fasts = this.fasts.filter((t) => !p.fasts.includes(t))
      this.parts[0].kin = this.parts[0].kin.filter((k) => k !== p)
      this.solids = this.solids.filter((s) => !gone.has(s)); this.zips = this.zips.filter((z) => !p.zips.includes(z)); this.pads = this.pads.filter((k) => !p.pads.includes(k))
    }
  }

  private build() {
    const p = this.now = new Part(this.count++), from = this.length
    p.from = from
    if (!p.n) {
      this.gates.push({ x: 0, y: 0, z: 4, yaw: 0, w: 14, low: -Infinity, name: 'Endless' })
      const s = p.section(0, 0, 0, 0)
      s.roof(-7, 7, -9, 34, 0); s.box(-7, 7, 17, 17.8, 0, 1, 'red')
      s.go(0, 14.9, 'hop')
      this.move(s, { f: 34, y: 0 })
    }
    let made = 0
    while (made < ENDLESS.part) {
      const at = this.cur, hard = Math.min(1, (from + made) / ENDLESS.hard)
      const deep = Math.max(0, Math.min(1, (from + made - ENDLESS.hard) / (ENDLESS.deep - ENDLESS.hard)))
      const s = p.section(at.x, at.y, at.z, (at.yaw * 180) / Math.PI), end = this.piece(s, hard, deep, from + made)
      made += end.f
      this.move(s, end)
      // on a short roof the corners of a turned one would stick out into the last gap
      if (end.long! > 24 - 6 * deep && this.rnd() < 0.7) made += this.turn(p)
    }
    dressing(p, () => this.rnd())
    const old = this.parts[this.parts.length - 1]
    if (old) { old.kin.push(p); p.kin.push(old) }
    for (const s of p.solids) { s.id = this.made++; this.solids.push(s) }
    this.zips.push(...p.zips); this.pads.push(...p.pads); this.tips.push(...p.tips); this.fasts.push(...p.fasts)
    for (const k of p.route) {
      const b = this.route[this.route.length - 1] ?? this.start
      this.length += Math.hypot(k.x - b.x, k.z - b.z, Math.max(0, k.y - b.y)); this.route.push(k); this.miles.push(this.length)
    }
    if (old) p.route.unshift(old.route[old.route.length - 1])
    p.start = { ...p.route[0], yaw: 0 }; p.short = []
    p.to = this.length; this.parts.push(p)
  }

  private move(s: Section, e: End) { this.cur = { ...s.at(e.r ?? 0, e.f), y: this.cur.y + e.y, yaw: s.yaw } }

  /** Swing the way round on a wide patch of roof. It never doubles back, so it can never cross itself. */
  private turn(p: Part) {
    const c = this.cur, most = (50 * Math.PI) / 180, side = c.yaw > 0.5 ? -1 : c.yaw < -0.5 ? 1 : this.rnd() < 0.5 ? -1 : 1
    const yaw = Math.max(-most, Math.min(most, c.yaw + side * this.span(0.3, 0.75))), back = 6
    const x = c.x + Math.sin(c.yaw) * back, z = c.z + Math.cos(c.yaw) * back
    const s = p.section(x, c.y, z, (yaw * 180) / Math.PI)
    const l = 20 + MOVES[this.next].run
    s.roof(-7, 7, -6, l, -0.08) // a hair lower, so the two roofs meet at a small lip
    s.go(0, 1); s.go(0, 9)
    this.cur = { ...s.at(0, l), y: c.y - 0.08, yaw }
    return l - back
  }

  /** What comes next. The longer ago a move was dealt the likelier it is, and the course is steered back to the middle heights. */
  private pick(dist: number): Move {
    const high = this.cur.y, tilt = Math.max(-1, Math.min(1, (high - 3) / 16)) // 1 far up, -1 far down
    const late = Math.min(1, dist / ENDLESS.deep) // the plain ones make room for the rest
    const open = this.deal.filter((k) => dist >= MOVES[k].from && (this.since.get(k) ?? 9) > Math.min(5, this.deal.length - 1) && (high + MOVES[k].up > -20 || MOVES[k].up > 0))
    const weigh = (k: Move) => Math.min(20, this.since.get(k) ?? 20) ** 1.6 * Math.exp((-tilt * MOVES[k].up) / 4) * (k === 'leap' || k === 'ledge' || k === 'back' ? 0.5 : 1) * (MOVES[k].from < 100 ? 1 - 0.8 * late : MOVES[k].from >= 400 ? 1 + 1.2 * late : 1)
    const list = open.length ? open : [this.deal[0]]
    let t = this.rnd() * list.reduce((n, k) => n + weigh(k), 0), got = list[list.length - 1]
    for (const k of list) if ((t -= weigh(k)) <= 0) { got = k; break }
    for (const k of this.deal) this.since.set(k, (this.since.get(k) ?? 20) + 1)
    this.since.set(got, 1)
    return got
  }

  /** Two posts and a bar, to hold up the end of a cable. */
  private post(s: Section, r: number, f: number, y0: number, y1: number) {
    for (const k of [-1, 1]) s.box(r + k * 2.35 - 0.15, r + k * 2.35 + 0.15, f, f + 0.3, y0, y1, 'duct')
    s.box(r - 2.5, r + 2.5, f, f + 0.3, y1 - 0.3, y1, 'duct')
  }

  private piece(s: Section, hard: number, deep: number, dist: number): End {
    this.dealt.push({ move: this.next, at: dist, node: this.route.length + this.now.route.length })
    const kind = this.next, side = this.rnd() < 0.5 ? -1 : 1
    /** a red board to run along; `k` says which side */
    const board = (k: number, f0: number, f1: number, y0 = -11, y1 = 7, r = 2.4) => s.box(k > 0 ? r : -r - 0.8, k > 0 ? r + 0.8 : -r, f0, f1, y0, y1, 'red')
    const roof = (f0: number, y: number, clear: number, land = 4) => { this.next = this.pick(dist); return this.roof(s, f0, y, clear, hard, deep, land, kind) }
    /** the same, but well over to one side */
    const beside = (r: number, f0: number, y: number, clear: number, land = 4): End => {
      const at = s.at(r, 0), o = this.now.section(at.x, this.cur.y, at.z, (s.yaw * 180) / Math.PI)
      this.next = this.pick(dist); return { ...this.roof(o, f0, y, clear, hard, deep, land, kind), r }
    }
    /** boxes and nodes for either hand: r runs towards the wall */
    const red = (r0: number, r1: number, f0: number, f1: number, y0: number, y1: number) => s.box(side > 0 ? r0 : -r1, side > 0 ? r1 : -r0, f0, f1, y0, y1, 'red')
    const go = (r: number, f: number, act: Do = 'run', y = 0) => s.go(r * side, f, act, y)

    switch (kind) {
      case 'ledge': { const g = this.span(3.8 + 1.5 * deep, 4.4 + 0.5 * hard + 1.8 * deep), y = this.span(1.8, 2.6); s.go(0, -0.7, 'jump'); s.box(-1.6, 1.6, g - 0.06, g + 0.1, y - 3, y - 0.1, 'red'); return roof(g, y, 13) }
      case 'spring': { const g = this.span(2.6, 4), y = this.span(3.4, 4.6); s.pad(0, -3.2, 0, 4); s.go(0, -3.7, 'jump'); return roof(g, y, 17) }
      case 'climb': { s.box(-1.4, 1.4, -0.06, 0.1, 0, 4.3, 'red'); s.go(0, -1.4, 'jump'); return roof(0, 4.4, 11) }
      case 'drop': { const g = this.span(4, 5.5), y = -this.span(5, 7.5); s.go(0, -0.7, 'jump'); s.go(0, g + 5.5, 'roll', y); return roof(g, y, 21, 9) }
      case 'dive': { // a long way down, and only a roll will save your speed
        const g = this.span(6, 8.5), y = -this.span(10.5, 13.5)
        s.box(-3, 3, 0.02, 0.2, -2.5, -0.1, 'red'); s.go(0, -0.7, 'jump'); s.go(0, 13, 'roll', y); return roof(g, y, 25, 15 - g + 2)
      }
      case 'wall': {
        const g = this.span(12.5 + deep, 14.5 + deep), a = side > 0 ? 2.6 : -3.4
        s.box(a, a + 0.8, -2, g + 1, -7, 7.1, 'red')
        s.go(1 * side, -1, 'jump'); s.go(2.3 * side, 5, 'run', 0.6); s.go(2 * side, g - 1.6, 'jump', 0.6)
        return roof(g, -0.4, 19)
      }
      case 'walls': {
        board(-side, -0.5, 14); board(side, 11, 26)
        s.go(-0.8 * side, -0.8, 'jump'); s.go(-2.1 * side, 5, 'run', 1); s.go(-2 * side, 11.2, 'jump', 1); s.go(2.1 * side, 18.5, 'run', 1); s.go(1.8 * side, 23.6, 'jump', 1)
        return roof(25, 0, 22)
      }
      case 'zigzag': { // three boards, side to side
        board(side, -0.5, 13); board(-side, 10, 25.5); board(side, 22.5, 37)
        s.go(0.6 * side, -1, 'jump'); s.go(2.1 * side, 5, 'run', 0.9); s.go(2 * side, 10.4, 'jump', 0.9); s.go(-2.1 * side, 17, 'run', 0.9); s.go(-2 * side, 22.8, 'jump', 0.9); s.go(2.1 * side, 29.5, 'run', 0.9); s.go(1.8 * side, 34.6, 'jump', 0.9)
        return roof(36, 0.3, 22)
      }
      case 'scale': { // along a board, then kick across and up the face
        s.box(side > 0 ? 1.7 : -2.5, side > 0 ? 2.5 : -1.7, -6, 6.5, -8, 8, 'red'); s.box(-1.6, 1.6, 6.94, 7.1, 0, 6, 'red')
        s.go(0.5 * side, -5.2, 'jump'); s.go(1.4 * side, -1.6); s.go(1.2 * side, 0.6); s.go(0.8 * side, 3.2, 'jump')
        return roof(7, 6.1, 14, 3)
      }
      case 'back': { // up the face, turn, kick to the shelf behind, and up again from there
        s.box(-2.4, 2.4, -9.6, -3.6, 3.5, 4.4, 'wall'); for (const k of [-2.4, 2.1]) for (const f of [-9.6, -3.9]) s.box(k, k + 0.3, f, f + 0.3, 0, 3.5, 'duct')
        s.box(-1.3, 1.3, -0.06, 0.1, 0, 9.2, 'red')
        s.go(0, -1.7, 'kick'); s.go(0, -6.2, 'run', 4.4); s.go(0, -7.9, 'run', 4.4); s.go(0, -4.4, 'jump', 4.4)
        this.now.tips.push({ ...s.at(0, -14), y: this.cur.y, r: 9, id: 'kick', keys: 'Run up the wall, <kbd>Q</kbd> to turn, <kbd>Space</kbd> to kick off to the shelf behind. Turn again and climb', thumbs: 'Run up the wall, <b>Turn</b>, then <b>Jump</b> to kick off to the shelf behind. Turn again and climb' })
        return roof(0, 9.3, 14, 6)
      }
      case 'corner': { // along the side of a building, round its corner, and kick off to the roof beyond
        red(2.6, 14, -2, 11, -11, 8)
        go(1.5, -1, 'jump'); go(2.5, 4, 'run', 1); go(2.4, 10.4, 'run', 1); go(4.6, 11.4, 'run', 1); go(8.6, 11.4, 'jump', 1)
        s.roof(side > 0 ? 7 : -23, side > 0 ? 23 : -7, 15, 28, -0.68) // you arrive going sideways: room to swing round
        return beside(14 * side, 15, -0.6, 24, 8)
      }
      case 'bends': { // into one corner and out round the next
        red(2.6, 3.4, -2, 11, -11, 8); red(-6, 3.4, 11, 20, -11, 8)
        go(1.5, -1, 'jump'); go(2.5, 4, 'run', 1); go(1.6, 9.8, 'run', 1); go(-5.6, 10.5, 'run', 1); go(-6.5, 12.4, 'run', 1); go(-6.4, 18.4, 'jump', 1)
        return beside(-7.5 * side, 20.5, -0.4, 21, 5)
      }
      case 'across': { // along a wall, then turn and kick straight over to the roof beside it
        red(2.6, 3.4, -2, 19, -9, 8)
        go(1.5, -1, 'jump'); go(2.5, 4, 'run', 1); go(2.2, 13.6, 'turn', 1); go(-6, 15, 'run', 0.6); go(-8.4, 17, 'run', 0.6)
        red(-3.5, -3.34, 12, 19, -1.9, 0.5)
        this.now.tips.push({ ...s.at(0, -8), y: this.cur.y, r: 8, id: 'turnkick', keys: 'Run along the wall, then <kbd>Q</kbd> and <kbd>Space</kbd> to kick straight across', thumbs: 'Run along the wall, then <b>Turn</b> and <b>Jump</b> to kick straight across' })
        s.roof(side > 0 ? -14 : 3.4, side > 0 ? -3.4 : 14, 11, 21, 0.6)
        return beside(-8.7 * side, 20.9, 0.52, 17, 5)
      }
      case 'chimney': { // up between two faces, kicking from one to the other
        s.box(-1.6, 1.6, -0.08, 0.1, 0, 10.4, 'red'); s.box(-2.4, 2.4, -5.2, -4.4, 3.2, 10, 'wall'); s.box(-1.6, 1.6, -4.5, -4.32, 3.3, 9.8, 'red')
        for (const k of [-2.4, 2]) s.box(k, k + 0.4, -5.2, -4.4, 0, 3.2, 'duct')
        s.go(0, -10); s.go(0, -1.6, 'kick'); s.go(0, -4, 'again', 5)
        this.now.tips.push({ ...s.at(0, -13), y: this.cur.y, r: 9, id: 'chimney', keys: 'Run up the wall, <kbd>Q</kbd>, <kbd>Space</kbd>, and hold <kbd>Space</kbd> to climb the next. Then again', thumbs: 'Run up the wall, <b>Turn</b>, <b>Jump</b> and hold it to climb the next. Then again' })
        return roof(0, 10.6, 14, 3)
      }
      case 'sprint': { // too far for a plain run: vault, vault, slide and leap
        for (const f of [-23.6, -14.6]) s.box(-7, 7, f, f + 0.8, 0, 1, 'red')
        s.box(-3.3, 3.3, -3.2, -1.8, 1.15, 2.6, 'red'); for (const k of [-1, 1]) s.box(k > 0 ? 3.3 : -7, k > 0 ? 7 : -3.3, -3.2, -1.8, 0, 2.6)
        const c = s.at(0, -11); this.now.fasts.push({ ...c, y: this.cur.y, r: 13, speed: 11.1 })
        s.box(-3, 3, 13.14, 13.3, -5.6, -3.1, 'red')
        s.go(0, -25.9, 'hop'); s.go(0, -16.9, 'hop'); s.go(0, -4.6, 'slide'); s.go(0, -0.3, 'jump'); return roof(13.2, -3, 17, 3)
      }
      case 'cable': {
        const l = this.span(34, 54), end = 3.3 - 0.156 * (l + 6), y = end - 3.4
        s.zip(0, -6, 3.3, 0, l, end); this.post(s, 0, -6.2, 0, 3.6); this.post(s, 0, l + 0.3, y, end + 0.3)
        s.go(0, -2.4, 'jump'); s.go(0, l - 1, 'run', y)
        return roof(l - 7, y, 26, 12)
      }
      case 'cables': { // let go of one and take hold of the next
        const r = 0.7 * side, a = 30, e1 = -2.4, b0 = a + 3.5, b1 = b0 + this.span(30, 40), y0 = e1 + 1.2, y1 = y0 - 0.17 * (b1 - b0), y = y1 - 3.4
        s.zip(0, -6, 3.3, 0, a, e1); this.post(s, 0, -6.2, 0, 3.6)
        s.zip(r, b0, y0, r, b1, y1); this.post(s, r, b1 + 0.3, y, y1 + 0.3)
        s.box(-3, 3, b0 - 0.3, b0, y0 + 0.6, y0 + 0.9, 'duct'); for (const k of [-3, 2.7]) s.box(k, k + 0.3, b0 - 0.3, b0, -60 - this.cur.y, y0 + 0.9, 'duct') // a gantry between the two
        s.go(0, -2.4, 'jump'); s.go(0, a - 3, 'let', e1 - 2); s.go(r, b1 - 1, 'run', y)
        return roof(b1 - 7, y, 26, 12)
      }
      case 'swing': { // off the end of a board, onto a cable
        const l = 13 + this.span(28, 40), y0 = 3.2, y1 = y0 - 0.17 * (l - 12), y = y1 - 3.4
        board(side, -2, 12.5, -7, 7.1, 2.6)
        s.zip(0, 12, y0, 0, l, y1); this.post(s, 0, l + 0.3, y, y1 + 0.3)
        s.go(1 * side, -1, 'jump'); s.go(2.3 * side, 5, 'run', 0.6); s.go(2 * side, 10.4, 'jump', 0.6); s.go(0, l - 1, 'run', y)
        return roof(l - 7, y, 26, 12)
      }
      case 'hoist': { // a pad throws you up to a cable that climbs
        const l = this.span(46, 57), y1 = 5.1 + 0.12 * (l + 3), y = y1 - 3.3
        s.pad(0, -4.4, 0, 3); s.zip(0, -3, 5.1, 0, l, y1); this.post(s, 0, -3.4, 0, 5.4); this.post(s, 0, l + 0.2, y, y1 + 0.3)
        s.go(0, -4.6, 'jump'); s.go(0, l + 1, 'run', y)
        return roof(l - 6, y, 24, 10)
      }
      case 'slip': { // under a bar at the very edge, and off it still sliding
        const g = this.span(3 + 4.5 * deep, 3.8 + 0.6 * hard + 5 * deep), y = -this.span(0.4, 1.6)
        s.box(-3.3, 3.3, -3.4, -1.9, 1.15, 2.6, 'red'); for (const k of [-1, 1]) s.box(k > 0 ? 3.3 : -7, k > 0 ? 7 : -3.3, -3.4, -1.9, 0, 2.6)
        s.go(0, -5.9, 'slide'); s.go(0, -0.6, 'jump'); return roof(g, y, 17)
      }
      case 'stones': { // no time to think between them
        const n = 3 + Math.floor(this.rnd() * (1 + 2 * hard)); let e = 0, y = 0, x = 0
        for (let i = 0; i < n; i++) {
          s.go(x, e - 0.7, 'jump', y)
          const g = this.span(4.3 + 1.2 * deep, 5 + 1.2 * deep), x1 = x + (i % 2 ? -side : side) * this.span(0.4, 1.1), w = 2.3 - 0.4 * hard
          y += this.span(-0.6, 0.6); x = x1; s.go(x, e + g + 3.6, 'run', y); s.roof(x - w, x + w, e + g, e + g + 7.6, y); e += g + 7.6
        }
        s.go(x, e - 0.7, 'jump', y); return roof(e + 4, y - 0.3, 17)
      }
      case 'beam': { // two girders end to end, with a gap to clear
        const l = this.span(10, 14), g = this.span(3.2 + 2 * deep, 4 + 2.4 * deep), m = this.span(9, 13), x = side * this.span(0, 1), w = 0.75 - 0.15 * deep
        s.box(-w, w, -1, l, -0.5, 0.02, 'red'); s.box(x - w, x + w, l + g, l + g + m + 0.5, -0.8, -0.28, 'red')
        s.go(0, -1); s.go(0, l - 0.7, 'jump'); s.go(x, l + g + 3, 'run', -0.3); s.go(x, l + g + m, 'run', -0.3)
        return roof(l + g + m, -0.3, 16)
      }
      case 'glass': {
        s.box(-5, 5, 0, 26, -46, -5, 'slope', -10)
        s.go(0, -1, 'slide'); s.go(0, 25, 'jump', -10)
        return roof(34.2, -13, 20)
      }
      case 'plant': { // under the duct, up over the big unit, and off the top of it for a ledge
        s.box(-3.3, 3.3, -19, -17.5, 1.15, 2.6, 'red'); for (const k of [-1, 1]) s.box(k > 0 ? 3.3 : -5, k > 0 ? 5 : -3.3, -19, -17.5, 0, 2.6)
        s.box(-2.5, 2.5, -12, -9.2, 0, 1.3, 'red'); s.box(-2.5, 2.5, -9, 0, 0, 2.6, 'red')
        const g = this.span(6.4 + 0.2 * deep, 7.2 + 0.2 * deep)
        s.go(0, -21.7, 'slide'); s.go(0, -14.4, 'hop'); s.go(0, -10.6, 'hop', 1.3); s.go(0, -0.6, 'jump', 2.6)
        s.box(-2, 2, g - 0.06, g + 0.1, 2.2, 4.8, 'red'); return roof(g, 4.9, 17)
      }
      case 'bounce': { // one pad throws you up to the next
        s.pad(0, -3.2, 0, 4); s.go(0, -3.7, 'jump')
        s.roof(-2.6, 2.6, 2.6, 13.5, 3); s.pad(0, 11, 3, 4); s.go(0, 10.5, 'jump', 3)
        return roof(16.6, 6, 17)
      }
      case 'whip': { // down the glass, and all that speed along a wall
        s.box(-4, 4, 0, 22, -46, -4, 'slope', -8); s.roof(-4, 4, 22, 26, -8)
        s.go(0, -1, 'slide'); go(1, 25, 'jump', -8)
        red(2.6, 3.4, 29.5, 50, -18, 1); go(2.5, 33, 'run', -7); go(2.2, 48.6, 'jump', -7)
        return roof(this.span(58.4 + deep, 59.4 + 1.8 * deep), -9, 24)
      }
      case 'switch': { // along a wall, turn, kick, climb, turn, and kick back up on to the first
        red(2.52, 2.7, 1.5, 24, -8, 6.2); s.box(side > 0 ? -3.4 : 2.6, side > 0 ? -2.6 : 3.4, 4, 24, -9, 8, 'red')
        s.roof(side > 0 ? 2.6 : -14, side > 0 ? 14 : -2.6, 1.5, 26, 6.4)
        go(-0.4, -7); go(1.2, -0.4, 'jump'); go(2.4, 5.5, 'run', 1); go(2.2, 14.5, 'turn', 1); go(-5, 17, 'again', 3); go(6, 17, 'run', 6.4)
        this.now.tips.push({ ...s.at(0, -9), y: this.cur.y, r: 8, id: 'switch', keys: 'Along the wall, turn and kick across, climb, then turn and kick back', thumbs: 'Along the wall, <b>Turn</b> and <b>Jump</b> across, climb, then <b>Turn</b> and <b>Jump</b> back' })
        return beside(8.3 * side, 25.9, 6.32, 17, 4)
      }
      case 'pillars': { // off each one as you land on it
        const n = 3 + Math.floor(this.rnd() * (1 + 2 * deep)); let e = 0, y = 0
        s.go(0, -9); s.go(0, 0.1, 'jump')
        for (let i = 0; i < n; i++) {
          const g = this.span(6.8, 7.4 + 0.6 * deep), w = 2 - 0.3 * deep
          y -= 0.3; s.roof(-w, w, e + g, e + g + 3.6, y); e += g + 3.6; s.go(0, e - 0.3, 'jump', y)
        }
        return roof(e + 6.8 + 1.8 * deep, y - 0.2, 17)
      }
      case 'plunge': { // a dive, a roll, and straight into the next
        s.go(0, -0.3, 'jump'); s.roof(-3.4, 3.4, 7, 22.6, -8); s.go(0, 13.5, 'roll', -8); s.go(0, 22, 'jump', -8)
        return s.go(0, 35.5, 'roll', -16), roof(29.5, -16, 25, 13)
      }
      case 'weave': { // side to side down a row of walls, faster with every kick
        const n = 3 + (this.rnd() < 0.4 + 0.4 * deep ? 1 : 0), R = 2.9
        go(1.3, -0.4, 'jump')
        for (let i = 0; i < n; i++) {
          const k = i % 2 ? -1 : 1, at = 2 + i * 13
          if (k > 0) red(R, R + 0.8, at, at + 11, -10, 8); else s.box(side > 0 ? -R - 0.8 : R, side > 0 ? -R : R + 0.8, at, at + 11, -10, 8, 'red')
          go((R - 0.3) * k, at + 3.5, 'run', 1); go((R - 0.5) * k, at + 10.2, 'jump', 1)
        }
        return roof(2 + n * 13 + 4.8 + 0.6 * deep, -0.3, 26)
      }
      case 'wire': { // down the glass, and off it for a cable
        s.box(-4, 4, 0, 24, -46, -5, 'slope', -10); s.roof(-4, 4, 24, 27, -10)
        const a = 34, l = a + this.span(32, 42), y0 = -6.7, y1 = y0 - 0.17 * (l - a), y = y1 - 3.4
        s.go(0, -1, 'slide'); s.go(0, 26.6, 'jump', -10)
        s.zip(0, a, y0, 0, l, y1); this.post(s, 0, l + 0.3, y, y1 + 0.3)
        s.box(-3, 3, a - 0.3, a, y0 + 0.6, y0 + 0.9, 'duct'); for (const k of [-3, 2.7]) s.box(k, k + 0.3, a - 0.3, a, -60 - this.cur.y, y0 + 0.9, 'duct')
        s.go(0, l - 1, 'run', y); return roof(l - 7, y, 26, 12)
      }
      default: { const g = this.span(4.4 + 3.2 * deep, 5.6 + 0.6 * hard + 3 * deep), y = this.span(-2.4, g > 5.3 ? -0.4 : 0.8); s.go(0, -0.7, 'jump'); return roof(g, y, 17) }
    }
  }

  /** The roof you land on. `clear`: how much of it is left free, for the fastest landing. `land`: where along it the way picks up. */
  private roof(s: Section, f0: number, y: number, clear: number, hard: number, deep: number, land: number, kind: Move): End {
    const wide = 7.5 - 2.6 * hard, a = this.span(wide - 1.5, wide), b = this.span(wide - 1.5, wide)
    s.go(0, f0 + land, 'run', y)
    let f = f0 + (clear > 17 ? clear : Math.max(land + 8, clear * (1 - 0.3 * deep))) // further on there is less time to breathe, but never after a fast landing
    const over = () => { const h = this.span(0.8, 1.2), d = this.span(0.6, 1.8); s.go(0, f - 2.1, 'hop', y); s.box(-a, b, f, f + d, y, y + h, 'red'); f += d }
    const under = () => {
      s.go(0, f - 2.4, 'slide', y); s.box(-a, b, f, f + 1.5, y + 1.15, y + 2.6, 'red')
      for (const [x0, x1] of [[-a + 0.1, -a + 1.6], [b - 1.6, b - 0.1]]) s.box(x0, x1, f - 0.2, f + 1.7, y, y + 2.7)
      s.go(0, f + 4, 'run', y); f += 1.5
    }
    let n = Math.floor(this.rnd() * (1.7 + 1.3 * hard + 0.8 * deep))
    if (!n && kind === 'leap') n = 1 // a plain leap at least lands you in front of something
    for (let i = 0; i < n; i++) {
      const k = this.rnd()
      if (k < 0.3) { over(); f += 11 } else if (k < 0.52) { under(); f += 12 } else if (k < 0.76) { // over one, then straight under the next
        over(); f += 8.5; under(); f += 12
      } else { // weave between blocks that nearly close the roof
        const k0 = this.rnd() < 0.5 ? -1 : 1
        f += 4
        for (const q of [k0, -k0]) {
          const edge = q > 0 ? b : a, open = 0.35 // the block reaches this far past the middle
          s.box(q > 0 ? -open : -a, q > 0 ? b : open, f, f + 1.2, y, y + 2.5)
          s.go((-q * ((q > 0 ? a : b) + open)) / 2 - q * 0.1, f - 2.2, 'run', y); s.go((-q * ((q > 0 ? a : b) + open)) / 2 - q * 0.1, f + 3.4, 'run', y); f += edge > 0 ? 12.5 : 0
        }
        s.go(0, f - 5, 'run', y); f += 2
      }
    }
    if (!n) f += this.span(0, 4 - 3 * deep)
    f += MOVES[this.next].run
    s.roof(-a, b, f0, f, y)
    return { f, y, long: n ? 0 : f - f0 }
  }
}

/** Plant along the sides of the roofs, well clear of the way. */
function dressing(p: Part, rnd: () => number) {
  for (const s of p.solids.filter((o) => o.look === 'tower')) for (let i = 0; i < 5; i++) {
    const k = rnd(), [a, b, h] = k < 0.4 ? [1.2, 1.3, 1.1] : k < 0.65 ? [0.7, 0.7, 1.9] : k < 0.85 ? [1.2, 2.2, 0.7] : [1.5, 2.4, 2.3], r = Math.hypot(a, b) / 2
    const lx = (rnd() < 0.5 ? -1 : 1) * (s.hx - a / 2 - 0.2), lz = (rnd() * 2 - 1) * (s.hz - 1.6), x = s.x + lx * s.c + lz * s.s, z = s.z - lx * s.s + lz * s.c, top = s.y + s.h
    let d = Infinity
    for (let j = 1; j < p.route.length; j++) {
      const m = p.route[j - 1], n = p.route[j], dx = n.x - m.x, dz = n.z - m.z, t = Math.max(0, Math.min(1, ((x - m.x) * dx + (z - m.z) * dz) / (dx * dx + dz * dz || 1)))
      d = Math.min(d, Math.hypot(x - m.x - dx * t, z - m.z - dz * t))
    }
    if (d > 2.3 + a / 2 && p.clear(x, z, top + 0.12, top + 3, r + 0.6)) p.add(x, top, z, a, b, h, s.yaw, k > 0.65 && k < 0.85 ? 'glass' : 'prop')
  }
}

/** A run that ends when you do. */
export class Chase extends Run {
  dist = 0
  /** metres between you and the swarm */
  lead: number = SWARM.lead
  private i = 0
  private low = 0
  declare world: Endless

  constructor(seed: number, deal?: Move[]) { super(new Endless(seed, deal), false); this.begin() }
  restart() { super.restart(); this.begin() }
  private begin() { this.dist = 0; this.i = 0; this.lead = SWARM.lead; this.over = ''; this.low = -12 }

  /** The most room there can be, here. */
  get room() {
    const d = this.dist, deep = Math.max(0, Math.min(1, (d - ENDLESS.hard) / (ENDLESS.deep - ENDLESS.hard)))
    return SWARM.lead + (SWARM.tight - SWARM.lead) * Math.min(1, d / ENDLESS.hard) + (SWARM.last - SWARM.tight) * deep
  }

  step(i: Input) {
    if (this.over) { const t = this.time; super.step(i); this.time = t; return } // the score stands; the fall goes on
    super.step(i)
    const p = this.player, was = this.dist
    this.dist = Math.max(this.dist, this.along(p.pos.x, p.pos.y, p.pos.z))
    // straight up is slow going for anyone: it hangs back rather than take you off a wall
    const { route } = this.world, up = p.mode === 'climb' || p.mode === 'grab' || (p.mode !== 'ground' || p.speed > 2) && route.slice(Math.max(0, this.i - 3), this.i + 1).some((n) => n.act === 'kick' || n.act === 'again') ? SWARM.climb : 1
    if (this.time > SWARM.start) this.lead -= up * (SWARM.slow + (SWARM.fast - SWARM.slow) * Math.min(1, this.dist / ENDLESS.hard)) * DT
    this.lead = Math.min(this.room, this.lead + this.dist - was)
    if (p.pos.y < this.low) this.over = 'fall'
    else if (this.lead <= 0) this.over = 'swarm'
  }

  /** How far along the way a spot is. Looks only near where they were. */
  private along(x: number, y: number, z: number) {
    const { route, miles, start } = this.world
    let best = Infinity, at = this.dist, k = this.i
    for (let i = Math.max(0, this.i - 1); i < Math.min(route.length, this.i + 5); i++) {
      const a = i ? route[i - 1] : start, b = route[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 1
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) + Math.abs(y - a.y - (b.y - a.y) * t) * 0.5 // it may pass over itself
      if (d < best - 1e-6) { best = d; k = i; at = miles[i] - (miles[i] - (i ? miles[i - 1] : 0)) * (1 - t) }
    }
    this.i = k
    this.low = Math.min(...route.slice(Math.max(0, k - 1), k + 3).map((n) => n.y), k ? Infinity : 0) - 11
    return at
  }

  /** Build on ahead and forget what is behind. True if the way got longer. */
  tend() { this.world.drop(this.dist - ENDLESS.behind); return this.world.grow(this.dist + ENDLESS.ahead) }

  /** The spot this far along the way: where the swarm flies. */
  spotAt(d: number, to = { x: 0, y: 0, z: 0 }) {
    const { route, miles, start } = this.world
    let i = this.i
    while (i > 0 && miles[i - 1] > d) i--
    while (i < route.length - 1 && miles[i] < d) i++
    const a = i ? route[i - 1] : start, b = route[i], l = miles[i] - (i ? miles[i - 1] : 0), t = l ? (d - (i ? miles[i - 1] : 0)) / l : 0
    to.x = a.x + (b.x - a.x) * t; to.y = a.y + (b.y - a.y) * Math.max(0, t); to.z = a.z + (b.z - a.z) * t
    return to
  }
}
