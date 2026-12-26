// What can be put down, and which sizes of it can be changed.
import { plan, type Kind, type Piece } from '../sim/plan'
import { Plan } from '../sim/blocks'
import { World } from '../sim/world'

/** `up`: how far above what it is put on. `foot`: it leans on a building, which stands ahead of its middle. */
export interface Item { name: string; note: string; k: Kind; w: number; l: number; h: number; up?: number; set?: (p: Plan) => void; foot?: boolean }
const SET = { k: 'block' as const, w: 0, l: 0, h: 0 }
export const ITEMS: Item[] = [
  { name: 'Roof', note: 'To run on', k: 'roof', w: 12, l: 24, h: 0 },
  { name: 'Hurdle', note: 'To vault, 1 m', k: 'red', w: 8, l: 0.8, h: 1 },
  { name: 'Slide bar', note: 'To slide under', k: 'red', w: 8, l: 1.4, h: 1.45, up: 1.15 },
  { name: 'Run wall', note: 'To run along', k: 'red', w: 0.8, l: 16, h: 17, up: -9 },
  { name: 'Climb wall', note: 'To run up', k: 'red', w: 3.2, l: 0.4, h: 5 },
  { name: 'Beam', note: 'Narrow way', k: 'red', w: 1.4, l: 14, h: 0.5 },
  { name: 'Glass', note: 'To slide down', k: 'glass', w: 8, l: 26, h: 10 },
  { name: 'Cable', note: 'To ride', k: 'cable', w: 0, l: 40, h: 7, up: 3.3 },
  { name: 'Spring pad', note: 'Throws you up', k: 'pad', w: 3, l: 2, h: 0 },
  { name: 'Block', note: 'Anything else', k: 'block', w: 3, l: 3, h: 2 },
  { name: 'Post', note: 'Thin frame', k: 'frame', w: 0.3, l: 0.3, h: 4 },
  { name: 'Fence', note: 'Leave a gap in it', k: 'fence', w: 5, l: 0.12, h: 2.7 },
  { name: 'Checkpoint', note: 'Goes before the finish', k: 'check', w: 10, l: 0, h: 0 },
  { ...SET, name: 'Duct', note: 'To slide under, on its feet', set: (p) => p.duct(0, -0.75, 0) },
  { ...SET, name: 'Gate', note: 'A fence with a way through', set: (p) => { p.box(-6, -1.7, -0.06, 0.06, 0, 2.7, 'fence'); p.box(1.7, 6, -0.06, 0.06, 0, 2.7, 'fence'); for (const r of [-1.6, 1.6]) p.box(r - 0.12, r + 0.12, -0.12, 0.12, 0, 2.9, 'red'); p.box(-1.72, 1.72, -0.12, 0.12, 2.9, 3.15, 'red') } },
  { ...SET, foot: true, name: 'Chimney', note: 'Point it at a building. Takes you 10.6 m up', set: (p) => p.chimney('a', 'b') },
  { ...SET, foot: true, name: 'Ramp wall', note: 'Point it at a building. Takes you 5.4 m up', set: (p) => p.scale('a', 'b', 5.4) },
  { ...SET, name: 'Shelter', note: 'A roof on four legs', set: (p) => p.shelter(0, 0, 0, 2.4) },
  { ...SET, name: 'Water tower', note: 'To run round', set: (p) => p.butt(0, 0, 0) },
]
/** The pieces of an item, round its middle, standing at 0. */
export function make(it: Item): Piece[] {
  if (!it.set) return [{ k: it.k, x: 0, y: (it.up ?? 0) - (it.k === 'glass' ? it.h / 2 : 0), z: 0, turn: 0, w: it.w, l: it.l, h: it.h }]
  const w = new World(); it.set(new Plan(w, '', 0, 0, 0, 0)); return plan(w, '', '').pieces
}

type Size = 'w' | 'l' | 'h'
const WORDS: Record<Size, string> = { w: 'Width', l: 'Length', h: 'Height' }
/** The sizes worth changing, in words. */
export function sizes(p: Piece): [Size, string][] {
  const of = (...k: Size[]) => k.map((s) => [s, WORDS[s]] as [Size, string])
  if (p.k === 'roof' || p.k === 'pad') return of('w', 'l')
  if (p.k === 'glass') return [...of('w', 'l'), ['h', 'Falls by']]
  if (p.k === 'cable') return [['l', 'Length'], ['h', 'Falls by']]
  if (p.k === 'check') return of('w')
  return of('w', 'l', 'h')
}
export function title(p: Piece) {
  if (p.k === 'red') return p.h < 1.6 && p.h > 0.55 ? 'Red block' : p.h <= 0.55 ? 'Beam' : 'Red wall'
  return { roof: 'Roof', block: 'Block', frame: 'Post', fence: 'Fence', glass: 'Glass', cable: 'Cable', pad: 'Spring pad', check: p.l ? 'Checkpoint, any side' : 'Checkpoint' }[p.k]
}
/** How high its top is. */
export const topOf = (p: Piece) => p.k === 'roof' || p.k === 'cable' || p.k === 'glass' || p.k === 'check' ? p.y : p.y + p.h
