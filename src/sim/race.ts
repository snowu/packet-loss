// Races in the city: from a ring on one roof to a ring some blocks off, by any way you like. Nobody laid these out, so before one is
// offered the bot runs it, by the same rules the player has. What it needed is what the medals are set by.
import { note } from './act'
import { Bot } from './bot'
import type { Cell, City } from './city'
import { DT, RACE, RIVAL } from './config'
import { idle, Player } from './player'
import type { Trail } from './rival'
import type { Node, V3 } from './world'

type Link = { name: string; nodes: Node[] }
const flat = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z)
/** Through the hoop, on your feet or in the air. */
export const home = (p: V3, to: V3) => flat(p, to) < RACE.reach && p.y - to.y > -1.2 && p.y - to.y < 3.4
/** About how long a stretch takes: running, and more for going up. */
const cost = (a: V3, b: V3) => flat(a, b) / 9 + Math.max(0, b.y - a.y) / 4
const ends = (l: Link) => l.name.split(' ')

export interface Race {
  key: string
  start: V3 & { yaw: number }
  finish: V3
  /** what the bot needed, and the way it went */
  par: number
  way: Node[]
  /** that run, for the rival: `time` is when it was home, and the clock started at `off`, as it left the ring */
  trail: Trail
  off: number
  /** which side of you there is room for it to line up: 1 right, -1 left, 0 neither */
  side: number
  /** seconds for gold, silver and bronze */
  medals: [number, number, number]
  /** your best here, or 0 */
  best: number
}
export const MEDAL = ['Gold', 'Silver', 'Bronze']
/** Which medal a time gets: 0 to 2, or 3 for none. */
export const won = (r: Race, t: number) => { const i = r.medals.findIndex((m) => t <= m); return i < 0 ? 3 : i }

/** The quickest looking way from a roof to a spot, over the links there are. */
export function* route(links: Link[], from: V3, roof: string, to: Link, bad: Set<Link>): Generator<boolean, Link[] | null> {
  const out = new Map<string, Link[]>()
  for (const l of links) if (!bad.has(l)) { const [a] = ends(l), o = out.get(a); if (o) o.push(l); else out.set(a, [l]) }
  const best = new Map<Link, { t: number; by: Link | null }>(), open: Link[] = [], done = new Set<Link>()
  const reach = (at: V3, on: string, t: number, by: Link | null) => {
    for (const l of out.get(on) ?? []) {
      let k = t + cost(at, l.nodes[0]) + 0.4
      for (let i = 1; i < l.nodes.length; i++) k += cost(l.nodes[i - 1], l.nodes[i])
      const had = best.get(l)
      if (done.has(l) || (had && had.t <= k)) continue
      best.set(l, { t: k, by }); if (!had) open.push(l)
    }
  }
  reach(from, roof, 0, null)
  for (let k = 1; open.length; k++) {
    if (k % 12 === 0) yield false
    let i = 0; for (let k = 1; k < open.length; k++) if (best.get(open[k])!.t < best.get(open[i])!.t) i = k
    const l = open.splice(i, 1)[0]; done.add(l)
    if (l === to) { const way: Link[] = []; for (let q: Link | null = l; q; q = best.get(q)!.by) way.unshift(q); return way }
    reach(l.nodes[l.nodes.length - 1], ends(l)[1], best.get(l)!.t, l)
  }
  return null
}

/** The stretches as one run. Where one leads into the next, the steps back for a run-up are left out if there is room without them. */
export function join(way: Link[], careful: Set<Link>) {
  const list = way.map((l) => l.nodes.slice())
  for (let k = 1; k < list.length; k++) {
    const a = list[k - 1], b = list[k]; if (careful.has(way[k]) || b.length < 2) continue
    const fits = (at: V3) => { // from here straight at the edge, or near enough
      const go = b[1], next = b[2] ?? go, base = b[0], d = flat(at, go); if (Math.abs(at.y - go.y) > 1.2 || d < 5) return false
      const line = go.act === 'run' ? base : next, sx = go.act === 'run' ? go.x - line.x : line.x - go.x, sz = go.act === 'run' ? go.z - line.z : line.z - go.z, l = Math.hypot(sx, sz) || 1
      return ((go.x - at.x) * sx + (go.z - at.z) * sz) / (l * d) > 0.86
    }
    const turnsBack = (at: V3) => (b[0].x - at.x) * (b[1].x - b[0].x) + (b[0].z - at.z) * (b[1].z - b[0].z) < 0
    if (a.length > 2 && a[a.length - 1].act === 'run' && fits(a[a.length - 2])) { a.pop(); b.shift() }
    else if (fits(a[a.length - 1])) b.shift()
    else if (a.length > 2 && a[a.length - 1].act === 'run' && a[a.length - 2].act !== 'jump' && turnsBack(a[a.length - 1])) a.pop()
  }
  return list
}

const OFF = [[1, 1], [2, 0], [2, 1], [1, 2], [0, 2], [2, 2]]

/** Work out the race that begins on a block, a little at a time. Gives null when there is none to be had, and true while it waits for blocks that are not up yet. */
export function* lay(city: City, c: Cell): Generator<boolean, Race | null> {
  const say = (q: number) => city.dice(c.i, c.j, q), pick = <T>(l: T[], q: number) => l[Math.floor(say(q) * l.length)]
  const own = (o: Cell) => o.links.filter((l) => l.name.split(' ').every((n) => n.startsWith(o.key + ':')))
  // off a high roof as often as not: a race that begins with a drop is a good one
  const froms = own(c).filter((l) => flat(l.nodes[l.nodes.length - 1], city.start) > 12), high = froms.slice().sort((a, b) => b.nodes[b.nodes.length - 1].y - a.nodes[a.nodes.length - 1].y).slice(0, 4)
  const first = pick(say(70) < 0.5 ? high : froms, 71); if (!first) return null
  const from = first.nodes[first.nodes.length - 1], roof = ends(first)[1], stands = (o: V3) => city.clear(o.x, o.z, o.y + 0.4, o.y + 2.2, 0.5) && Math.abs((city.floor(o.x, o.z, o.y + 0.5, 0.1)?.y ?? -99) - o.y) < 0.2
  if (!stands(from)) return null
  for (let go = 0; go < 4; go++) {
    const [a, b] = pick(OFF, 72 + go), i = c.i + a * (say(76 + go) < 0.5 ? 1 : -1), j = c.j + b * (say(80 + go) < 0.5 ? 1 : -1)
    // the blocks between, and where they lie in one line, those beside them too
    const wi = i === c.i ? 1 : 0, wj = j === c.j ? 1 : 0, near = () => [...city.cells.values()].filter((o) => o.i >= Math.min(i, c.i) - wi && o.i <= Math.max(i, c.i) + wi && o.j >= Math.min(j, c.j) - wj && o.j <= Math.max(j, c.j) + wj)
    while (near().length < (Math.abs(i - c.i) + 1 + 2 * wi) * (Math.abs(j - c.j) + 1 + 2 * wj)) yield true
    const all = own(city.cells.get(`${i},${j}`)!), tops = all.slice().sort((p, q) => q.nodes[q.nodes.length - 1].y - p.nodes[p.nodes.length - 1].y).slice(0, 4)
    const last = pick(say(84 + go) < 0.6 ? tops : all, 88 + go), bad = new Set<Link>(), careful = new Set<Link>()
    if (!last || !stands(last.nodes[last.nodes.length - 1])) continue
    for (let tries = 0; tries < 8; tries++) {
      const links = near().flatMap((o) => o.links), way = yield* route(links, from, roof, last, bad)
      if (!way) break
      const list = join(way, careful), nodes = list.flat(), to = nodes[nodes.length - 1], trail: Trail = { pts: [], acts: [], rest: [], splits: [], time: 0 }, clean = yield* prove(city, from, nodes, 0, trail), r = clean.t ? yield* prove(city, from, nodes, 0.04) : clean // a hurried hand has to make it too
      if (r.t) {
        const t = Math.max(r.t, clean.t); if (t < RACE.least || t > RACE.most) break
        const m = RACE.medals.map((k) => Math.ceil(t * k)) as Race['medals'], n = nodes.find((o) => flat(o, from) > 4) ?? to
        const out = Math.max(1, trail.pts.findIndex((o) => flat(o, from) > RACE.ring)), a = trail.pts[out], d = flat(a, from), beside = (s: number) => ({ x: a.x - ((a.z - from.z) / d) * s * RIVAL.beside, y: a.y, z: a.z + ((a.x - from.x) / d) * s * RIVAL.beside })
        return { key: c.key, start: { x: from.x, y: from.y, z: from.z, yaw: Math.atan2(-(n.x - from.x), -(n.z - from.z)) }, finish: { x: to.x, y: to.y, z: to.z }, par: t, way: nodes, trail, off: out * RIVAL.every, side: [1, -1].find((s) => trail.rest[out] && stands(beside(s))) ?? 0, medals: m, best: 0 }
      }
      // it came to grief: that stretch with a proper run-up, or else another way
      let n = Math.min(r.n, nodes.length - 1), k = 0; while (n >= list[k].length) n -= list[k++].length
      const l = way[k], cut = [l, way[k - 1]].filter((o) => o && !careful.has(o))
      if (cut.length) for (const o of cut) careful.add(o)
      else bad.add(l === last ? way[k - 1] ?? last : l)
    }
  }
  return null
}

/** Run it. How long it took, or 0 and the press it went wrong at. With a trail, the run is written down, as far as coming to a stop past the hoop. */
export function* prove(city: City, from: V3, nodes: Node[], early: number, trail?: Trail): Generator<boolean, { t: number; n: number }> {
  const p = new Player(city), a = nodes.find((o) => flat(o, from) > 2) ?? nodes[0]
  p.spawn(from.x, from.y, from.z, Math.atan2(-(a.x - from.x), -(a.z - from.z)))
  const bot = new Bot(city, nodes); bot.resume(from.x, from.z); bot.n = 0; bot.early = early
  for (let k = 0; k < 40; k++) p.step(idle())
  const write = () => { trail?.pts.push({ ...p.pos }); trail?.acts.push(note(p)); trail?.rest.push(p.mode === 'ground') }, every = Math.round(RIVAL.every / DT)
  let since = 0, n = 0, over = 0
  write()
  for (let k = 1; k < 90 / DT; k++) {
    p.step(bot.step(p)); if (k % every === 0) write()
    if (home(p.pos, nodes[nodes.length - 1])) {
      if (trail) {
        trail.time = k * DT
        for (let j = k + 1; j < k + 3 / DT && !(p.grounded && p.speed < 0.3) && p.pos.y > nodes[nodes.length - 1].y - 3; j++) { p.step(idle()); if (j % every === 0) write() }
      }
      return { t: k * DT, n: bot.n }
    }
    if (bot.n >= nodes.length && ++over > 0.5 / DT) return { t: 0, n: bot.n }
    if (bot.n !== n) { n = bot.n; since = k }
    const low = Math.min(nodes[Math.min(n, nodes.length - 1)].y, nodes[Math.max(0, n - 1)].y) - 9
    if (p.pos.y < low || k - since > 9 / DT || p.events.some((e) => e.type === 'hard' || e.type === 'bonk')) return { t: 0, n }
    p.events.length = 0
    if (k % RACE.chunk === 0) yield false
  }
  return { t: 0, n }
}
