// What a courier can buy with the pay from the heist. It works in the heist alone, so times and distances elsewhere stay fair.
// Nothing here changes how far you jump or how fast you run: a leap you have learnt stays the same leap.
import { HEIST, LAND, WALL } from './config'

export interface Kit {
  wall: number // seconds a wall run lasts
  sink: number // how fast it sinks, as a share of the usual
  hard: number // the fall speed that hurts
  ping: number // seconds more between the package's calls
  seen: number // how fast the trace fills, as a share of the usual
  shake: number // how long a drone looks for you, as a share of the usual
  strikes: number // how often they can catch you
}
export const PLAIN: Kit = { wall: WALL.time, sink: 1, hard: LAND.hard, ping: 0, seen: 1, shake: 1, strikes: HEIST.strikes }

export type Item = 'soles' | 'joints' | 'case' | 'coat' | 'jammer' | 'papers'
/** By item: how many levels of it you have. */
export type Owned = Partial<Record<Item, number>>
interface Upgrade { id: Item; name: string; levels: { price: number; what: string; gives: Partial<Kit> }[] }

export const UPGRADES: Upgrade[] = [
  { id: 'case', name: 'Quiet case', levels: [
    { price: 600, what: 'The package waits 2 seconds longer between beeps', gives: { ping: 2 } },
    { price: 1800, what: 'The package waits 4 seconds longer between beeps', gives: { ping: 4 } } ] },
  { id: 'soles', name: 'Grip soles', levels: [
    { price: 800, what: 'Wall runs carry you a third further', gives: { wall: WALL.time * 1.33, sink: 0.68 } },
    { price: 2200, what: 'Wall runs carry you two thirds further', gives: { wall: WALL.time * 1.67, sink: 0.5 } } ] },
  { id: 'joints', name: 'Shock joints', levels: [
    { price: 900, what: 'Drop a third further without needing to roll', gives: { hard: LAND.hard * Math.sqrt(1.35) } },
    { price: 2400, what: 'Drop three quarters further without needing to roll', gives: { hard: LAND.hard * Math.sqrt(1.75) } } ] },
  { id: 'coat', name: 'Dark coat', levels: [
    { price: 1200, what: 'The trace fills a fifth slower', gives: { seen: 0.8 } },
    { price: 3000, what: 'The trace fills two fifths slower', gives: { seen: 0.6 } } ] },
  { id: 'jammer', name: 'Jammer', levels: [
    { price: 1500, what: 'Drones that lose you give up a third sooner', gives: { shake: 0.67 } },
    { price: 3400, what: 'Drones that lose you give up in half the time', gives: { shake: 0.5 } } ] },
  { id: 'papers', name: 'Fake papers', levels: [
    { price: 4000, what: 'They have to catch you three times, not twice', gives: { strikes: HEIST.strikes + 1 } } ] },
]

const level = (o: Owned, u: Upgrade) => Math.max(0, Math.min(u.levels.length, Math.floor(Number(o[u.id]) || 0)))
/** The next level of an item, or null when there is no more to buy. */
export const next = (o: Owned, u: Upgrade) => u.levels[level(o, u)] ?? null
export const has = level

export function kit(o: Owned): Kit {
  const k = { ...PLAIN }
  for (const u of UPGRADES) { const n = level(o, u); if (n) Object.assign(k, u.levels[n - 1].gives) }
  return k
}

/** Buy the next level: what is left of the money, and what you then have. Null if you cannot. */
export function buy(money: number, o: Owned, id: string): { money: number; owned: Owned } | null {
  const u = UPGRADES.find((q) => q.id === id), n = u && next(o, u)
  return u && n && money >= n.price ? { money: money - n.price, owned: { ...o, [u.id]: level(o, u) + 1 } } : null
}
