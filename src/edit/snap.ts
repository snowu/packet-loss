// What makes pieces fall into place in the builder: lining up with their neighbours, taking along what stands on them,
// and saying whether a gap can be jumped.
import { AIR, BODY, GRAB, RUN } from '../sim/config'
import type { Piece, Spot } from '../sim/plan'

export interface Line { a: [number, number, number]; b: [number, number, number] }
interface Flat { x: number; z: number; turn: number; w: number; l: number }
const rad = (d: number) => (d * Math.PI) / 180
/** 0 when two turns are square to each other, else how far off, in degrees. */
export const askew = (a: number, b: number) => { const d = (((a - b) % 90) + 90) % 90; return Math.min(d, 90 - d) }

/** What a piece covers, seen from above. */
export function foot(p: Piece): Flat {
  if (p.k === 'cable') { const y = rad(p.turn); return { x: p.x - Math.sin(y) * p.l / 2, z: p.z - Math.cos(y) * p.l / 2, turn: p.turn, w: 0.1, l: p.l } }
  return { x: p.x, z: p.z, turn: p.turn, w: p.w, l: p.k === 'check' ? (p.l ? p.w : 0.3) : p.l }
}
/** Its two extents along the lines of a heading: across, then backwards. */
function spans(f: Flat, turn: number): [number, number][] {
  const c = Math.cos(rad(turn)), s = Math.sin(rad(turn)), side = Math.round((((f.turn - turn) % 180) + 180) / 90) % 2 === 1
  const u = f.x * c - f.z * s, v = f.x * s + f.z * c, hu = (side ? f.l : f.w) / 2, hv = (side ? f.w : f.l) / 2
  return [[u - hu, u + hu], [v - hv, v + hv]]
}
const back = (u: number, v: number, turn: number) => { const c = Math.cos(rad(turn)), s = Math.sin(rad(turn)); return { x: u * c + v * s, z: -u * s + v * c } }
const apart = (a: [number, number], b: [number, number]) => Math.max(a[0] - b[1], b[0] - a[1])

/** How far to nudge these so that an edge or the middle of them lines up with something near, at most `reach` each way. */
export function align(movers: Flat[], others: Flat[], reach: number, y: number, only?: 0 | 1) {
  const turn = movers[0].turn, all = movers.filter((m) => askew(m.turn, turn) < 0.5).map((m) => spans(m, turn))
  const me = [0, 1].map((k): [number, number] => [Math.min(...all.map((a) => a[k][0])), Math.max(...all.map((a) => a[k][1]))])
  const by = [0, 0], hit: ({ at: number; to: [number, number][] } | null)[] = [null, null]
  for (const k of [0, 1] as const) {
    if (only !== undefined && only !== k) continue
    let best = Infinity
    for (const o of others) {
      if (askew(o.turn, turn) > 0.5) continue
      const it = spans(o, turn), far = apart(me[1 - k], it[1 - k]); if (far > 14) continue
      const [a0, a1] = me[k], [b0, b1] = it[k]
      for (const [mine, theirs] of [[a0, b0], [a1, b1], [a0, b1], [a1, b0], [(a0 + a1) / 2, (b0 + b1) / 2]]) {
        const d = theirs - mine, cost = Math.abs(d) + Math.max(0, far) * 0.02
        if (Math.abs(d) <= reach && cost < best - 1e-6) { best = cost; by[k] = d; hit[k] = { at: theirs, to: it } }
      }
    }
  }
  const lines: Line[] = []
  for (const k of [0, 1]) {
    const h = hit[k]; if (!h) continue
    const o = 1 - k, lo = Math.min(me[o][0] + by[o], h.to[o][0]) - 0.6, hi = Math.max(me[o][1] + by[o], h.to[o][1]) + 0.6
    const at = (n: number): [number, number, number] => { const p = k ? back(n, h.at, turn) : back(h.at, n, turn); return [p.x, y + 0.06, p.z] }
    lines.push({ a: at(lo), b: at(hi) })
  }
  return { ...back(by[0], by[1], turn), lines, held: [!!hit[0], !!hit[1]] }
}

/** What stands on a roof, by number, -1 for the start: it goes where the roof goes. */
export function riders(pieces: Piece[], roof: Piece, start: Spot): number[] {
  const c = Math.cos(rad(roof.turn)), s = Math.sin(rad(roof.turn)), out: number[] = []
  const on = (x: number, y: number, z: number, top: number) => {
    const dx = x - roof.x, dz = z - roof.z
    return Math.abs(dx * c - dz * s) < roof.w / 2 + 0.3 && Math.abs(dx * s + dz * c) < roof.l / 2 + 0.3 && y < roof.y + 6 && y > roof.y - 10 && top > roof.y - 0.1
  }
  pieces.forEach((p, i) => { if (p !== roof && p.k !== 'roof' && on(p.x, p.y, p.z, p.k === 'glass' ? p.y + Math.abs(p.h) / 2 : p.k === 'cable' ? p.y : p.y + p.h)) out.push(i) })
  if (on(start.x, start.y, start.z, start.y)) out.push(-1)
  return out
}

export interface Gap { wide: number; up: number; side: number; a: Piece; b: Piece; line: Line }
/** The gaps between a roof and the nearest one on each side of it. `side`: 0 right, 1 left, 2 behind, 3 ahead, as the roof faces. */
export function gaps(roof: Piece, others: Piece[]): Gap[] {
  const best: (Gap | null)[] = [null, null, null, null], me = spans(foot(roof), roof.turn)
  for (const o of others) {
    if (o === roof || o.k !== 'roof' || askew(o.turn, roof.turn) > 0.5) continue
    const it = spans(foot(o), roof.turn)
    for (const k of [0, 1] as const) {
      const over: [number, number] = [Math.max(me[1 - k][0], it[1 - k][0]), Math.min(me[1 - k][1], it[1 - k][1])]; if (over[1] - over[0] < 1) continue
      for (const [n, wide, from, to] of [[0, it[k][0] - me[k][1], me[k][1], it[k][0]], [1, me[k][0] - it[k][1], me[k][0], it[k][1]]] as const) {
        const side = k * 2 + n
        if (wide < 0.05 || wide > 24 || (best[side] && best[side]!.wide <= wide)) continue
        const mid = (over[0] + over[1]) / 2, at = (e: number, y: number): [number, number, number] => { const p = k ? back(mid, e, roof.turn) : back(e, mid, roof.turn); return [p.x, y + 0.1, p.z] }
        best[side] = { wide, up: o.y - roof.y, side, a: roof, b: o, line: { a: at(from, roof.y), b: at(to, o.y) } }
      }
    }
  }
  return best.filter((g) => !!g)
}

/** How far a sprinting jump gets you, `up` metres higher or lower: on your feet, and at a stretch, by your hands. It leaves a little for a late or early press. */
export function reach(up: number) {
  const high = AIR.jump ** 2 / (2 * AIR.up), rise = AIR.jump / AIR.up
  const far = (to: number) => (to > high ? 0 : RUN.top * (rise + Math.sqrt((2 * (high - to)) / AIR.down) + AIR.coyote) + 0.1)
  return { feet: far(up), hands: Math.max(far(up), up > GRAB.reach + high - BODY.step ? 0 : far(up - GRAB.reach) + 0.15) }
}
/** A gap in words. */
export function verdict(wide: number, up: number) {
  const { feet, hands } = reach(up), size = `Gap ${Math.round(wide * 10) / 10} m${Math.abs(up) > 0.05 ? `, ${Math.round(Math.abs(up) * 10) / 10} m ${up > 0 ? 'up' : 'down'}` : ''}`
  const roll = up < -5.1 ? ', then roll' : ''
  if (!hands) return { ok: false, text: `${size}: too high to jump` }
  if (wide <= feet * 0.82) return { ok: true, text: `${size}: easy jump${roll}` }
  if (wide <= feet) return { ok: true, text: `${size}: needs a run-up${roll}` }
  if (wide <= hands) return { ok: true, text: `${size}: only by the ledge` }
  return { ok: false, text: `${size}: too far to jump` }
}
