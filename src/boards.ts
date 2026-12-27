// The leaderboards there are, for the game and for the server that keeps them (worker/). Scores are whole numbers:
// thousandths of a second on the courses, where less is better, and metres, pay or packets elsewhere, where more is.
import { NIGHTS } from './sim/config'
import { MEDALS } from './sim/medals'

export interface Board { low: boolean; min: number; max: number }
/** How many a board shows, and so how good a run must be before we ask for a name. */
export const PLACES = 20
/** Where a course's times are kept. The number goes up when a course changes, so old times, ghosts and boards retire. */
export const slot = (course: string) => `${course}-${course === 'four' ? 2 : 3}`
export const FAR = 'far-1', FREE = 'free-1', night = (tier: number) => `night-${tier}-1`
export const BOARDS: Record<string, Board> = {
  // well under gold is no longer a run
  ...Object.fromEntries(Object.entries(MEDALS).map(([id, m]) => [slot(id), { low: true, min: Math.round(m[0] * 600), max: 3600_000 }])),
  [FAR]: { low: false, min: 1, max: 100_000 }, [FREE]: { low: false, min: 1, max: 5000 },
  ...Object.fromEntries(NIGHTS.map((_, i) => [night(i), { low: false, min: 1, max: 100_000 }])),
}
export const beats = (board: string, a: number, b: number) => (BOARDS[board].low ? a < b : a > b)

/** A name as it will stand, or nothing if it will not do: 2 to 14 letters, digits, spaces, - or _. */
export function tidy(name: unknown) {
  const n = String(name ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
  return /^[\p{Script=Latin}0-9 _-]{2,14}$/u.test(n) && /[\p{Script=Latin}0-9]/u.test(n) ? n : ''
}
export interface Row { rank: number; name: string; score: number }
export interface Standing { total: number; top: Row[]; me: Row | null; /** whether an email can be used, the client id if a Google account can, and whether you have given either */ mail?: boolean; google?: string; linked?: boolean }
