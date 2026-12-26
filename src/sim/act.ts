// What a runner is doing at a moment, small enough to write down beside where they are.
import type { Player } from './player'

export const ACTS = ['run', 'air', 'tuck', 'slide', 'vault', 'grab', 'climb', 'wall', 'zip', 'roll'] as const
export type Act = typeof ACTS[number]
/** `side`: which hand is to the wall */
export interface Doing { act: Act; side: number; yaw: number }

const TURN = 256
export function note(p: Player): number {
  const act: Act = p.rollT > 0 ? 'roll' : p.mode === 'ground' ? 'run' : p.mode === 'air' ? (p.tuck ? 'tuck' : 'air') : p.mode
  const yaw = Math.round((p.yaw / (Math.PI * 2)) * TURN) % TURN
  return (yaw < 0 ? yaw + TURN : yaw) * 32 + (act === 'wall' && p.wall!.side > 0 ? 16 : 0) + ACTS.indexOf(act)
}
export const reading = (n: number): Doing => ({ act: ACTS[n & 15] ?? 'run', side: n & 16 ? 1 : -1, yaw: ((n >> 5) / TURN) * Math.PI * 2 })
