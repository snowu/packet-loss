// A course as plain data: what the editor makes, saves and copies, and what becomes a world to run in.
import { World } from './world'

/** `roof` is a building, known by its top. `glass` slopes. `cable` runs from where it starts. `check` is a checkpoint; the last is the finish. */
export type Kind = 'roof' | 'block' | 'frame' | 'red' | 'glass' | 'cable' | 'pad' | 'check' | 'fence'
export const KINDS: Kind[] = ['roof', 'block', 'frame', 'red', 'glass', 'cable', 'pad', 'check', 'fence']
/** x and z: the middle (for a cable, where it starts). y: the underside (for a roof, the top; for glass, the top of its middle).
 * A checkpoint is a line to cross going its way, w wide; with l at 1 it is a round patch to land on, from any side.
 * turn: degrees to the left of north. w across, l along, h high (for glass and a cable, how far it falls going forward). */
export interface Piece { k: Kind; x: number; y: number; z: number; turn: number; w: number; l: number; h: number }
export interface Spot { x: number; y: number; z: number; turn: number }
export interface Plan { id: string; name: string; start: Spot; pieces: Piece[] }

export const MOST = 600 // pieces
const DEEP = 60, THICK = 40
const rad = (d: number) => (d * Math.PI) / 180

export function compile(plan: Plan, from?: Spot) {
  const w = new World(), owner: number[] = []
  w.open = true
  plan.pieces.forEach((p, i) => {
    const yaw = rad(p.turn)
    if (p.k === 'cable') {
      const b = { x: p.x - Math.sin(yaw) * p.l, y: p.y - p.h, z: p.z - Math.cos(yaw) * p.l }, len = Math.hypot(p.l, p.h)
      w.zips.push({ a: { x: p.x, y: p.y, z: p.z }, b, dir: { x: (b.x - p.x) / len, y: -p.h / len, z: (b.z - p.z) / len }, len }); return
    }
    if (p.k === 'pad') { w.pads.push({ x: p.x, y: p.y, z: p.z, yaw, w: p.w, d: p.l }); return }
    if (p.k === 'check') return
    owner.push(i)
    if (p.k === 'roof') { const y = Math.min(-DEEP, p.y - DEEP); w.add(p.x, y, p.z, p.w, p.l, p.y - y, yaw, 'tower') }
    else if (p.k === 'glass') w.add(p.x, p.y - THICK, p.z, p.w, p.l, THICK, yaw, 'slope', p.h) // local z points backwards, so a fall going forward is a rise
    else w.add(p.x, p.y, p.z, p.w, p.l, p.h, yaw, p.k === 'red' || p.k === 'fence' ? p.k : p.k === 'frame' ? 'duct' : 'prop')
  })
  const s = from ?? plan.start, low = Math.min(s.y, ...plan.pieces.map((p) => p.k === 'glass' || p.k === 'cable' ? p.y - Math.abs(p.h) : p.y)) - 8
  w.start = { x: s.x, y: s.y, z: s.z, yaw: rad(s.turn) }
  w.gates.push({ ...w.start, w: 8, low, name: 'Start' })
  const checks = from ? [] : plan.pieces.filter((p) => p.k === 'check')
  checks.forEach((p, i) => w.gates.push({ x: p.x, y: p.y, z: p.z, yaw: rad(p.turn), w: p.w, low, round: !!p.l, name: i === checks.length - 1 ? 'Finish' : `Checkpoint ${i + 1}` }))
  return { world: w, owner }
}

/** An existing course, as pieces to change. */
export function plan(w: World, id: string, name: string): Plan {
  const deg = (yaw: number) => tidy(yaw * 180 / Math.PI, 100), pieces: Piece[] = []
  for (const s of w.solids.slice(0, Math.min(w.laid, w.solids.length))) {
    const at = { x: s.x, z: s.z, turn: deg(s.yaw), w: s.hx * 2, l: s.hz * 2 }
    if (s.look === 'tower' || s.look === 'roof') pieces.push({ k: 'roof', ...at, y: s.y + s.h, h: 0 })
    else if (s.slope) pieces.push({ k: 'glass', ...at, y: s.y + s.h, h: s.slope * s.hz * 2 })
    else pieces.push({ k: s.look === 'red' || s.look === 'fence' ? s.look : s.look === 'duct' ? 'frame' : 'block', ...at, y: s.y, h: s.h })
  }
  for (const z of w.zips) { const l = Math.hypot(z.b.x - z.a.x, z.b.z - z.a.z); pieces.push({ k: 'cable', x: z.a.x, y: z.a.y, z: z.a.z, turn: deg(Math.atan2(z.a.x - z.b.x, z.a.z - z.b.z)), w: 0, l, h: z.a.y - z.b.y }) }
  for (const p of w.pads) pieces.push({ k: 'pad', x: p.x, y: p.y, z: p.z, turn: deg(p.yaw), w: p.w, l: p.d, h: 0 })
  for (const g of w.gates.slice(1)) pieces.push({ k: 'check', x: g.x, y: g.y, z: g.z, turn: deg(g.yaw), w: g.w, l: g.round ? 1 : 0, h: 0 })
  return { id, name, start: { x: w.start.x, y: w.start.y, z: w.start.z, turn: deg(w.start.yaw) }, pieces: pieces.map(clean) }
}

const tidy = (n: number, by = 1000) => Math.round(n * by) / by + 0
const within = (n: unknown, lo: number, hi: number, or: number) => typeof n === 'number' && Number.isFinite(n) ? tidy(Math.max(lo, Math.min(hi, n))) : or
export const around = (d: number) => tidy(((d + 180) % 360 + 360) % 360 - 180)

/** Keep a piece to sizes that make sense. */
export function clean(p: Piece): Piece {
  const flat = p.k === 'pad' || p.k === 'check' || p.k === 'roof'
  return {
    k: p.k, x: within(p.x, -5000, 5000, 0), y: within(p.y, -500, 500, 0), z: within(p.z, -5000, 5000, 0), turn: around(within(p.turn, -3600, 3600, 0)),
    w: p.k === 'cable' ? 0 : within(p.w, p.k === 'check' ? 2 : 0.1, 400, 4), l: p.k === 'check' ? (p.l ? 1 : 0) : within(p.l, p.k === 'cable' ? 4 : 0.1, 400, 4),
    h: flat ? 0 : p.k === 'glass' ? within(p.h, -60, 60, 0) : p.k === 'cable' ? within(p.h, -100, 100, 0) : within(p.h, 0.05, 200, 1),
  }
}
/** A name is shown on the page: letters, numbers and plain punctuation only. */
export const called = (s: unknown) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} .,!?'’:()#+-]/gu, '').trim().slice(0, 40) : '') || 'Untitled'

export const write = (p: Plan) => JSON.stringify({ course: 1, name: p.name, start: [p.start.x, p.start.y, p.start.z, p.start.turn], pieces: p.pieces.map((q) => [q.k, q.x, q.y, q.z, q.turn, q.w, q.l, q.h]) })
/** Read a course someone pasted. It could be anything, so nothing in it is taken on trust. */
export function read(text: string, id: string): Plan | null {
  try {
    const o = JSON.parse(text)
    if (o?.course !== 1 || !Array.isArray(o.pieces) || !Array.isArray(o.start)) return null
    const n = (v: unknown) => within(v, -5000, 5000, 0), pieces: Piece[] = []
    for (const q of o.pieces.slice(0, MOST)) if (Array.isArray(q) && KINDS.includes(q[0])) pieces.push(clean({ k: q[0], x: q[1], y: q[2], z: q[3], turn: q[4], w: q[5], l: q[6], h: q[7] }))
    return { id, name: called(o.name), start: { x: n(o.start[0]), y: n(o.start[1]), z: n(o.start[2]), turn: around(n(o.start[3])) }, pieces }
  } catch { return null }
}

/** Something to stand on, and somewhere to go. */
export const blank = (id: string, name: string): Plan => ({ id, name, start: { x: 0, y: 0, z: 0, turn: 0 }, pieces: [
  { k: 'roof', x: 0, y: 0, z: -11, turn: 0, w: 12, l: 32, h: 0 }, { k: 'roof', x: 0, y: -0.5, z: -45, turn: 0, w: 12, l: 24, h: 0 }, { k: 'check', x: 0, y: -0.5, z: -48, turn: 0, w: 12, l: 0, h: 0 },
] })
