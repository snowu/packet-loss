// What can be put down, and which sizes of it can be changed.
import type { Kind, Piece } from '../sim/plan'

/** `up`: how far above what it is put on. */
export interface Item { name: string; note: string; k: Kind; w: number; l: number; h: number; up?: number }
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
]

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
