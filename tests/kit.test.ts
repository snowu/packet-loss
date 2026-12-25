import { expect, test } from 'vitest'
import { DT, HEIST } from '../src/sim/config'
import { district } from '../src/sim/district'
import { Heist } from '../src/sim/heist'
import { buy, kit, next, PLAIN, UPGRADES, type Owned } from '../src/sim/kit'
import { idle, Player } from '../src/sim/player'
import { Run } from '../src/sim/run'
import { World } from '../src/sim/world'

const ALL: Owned = Object.fromEntries(UPGRADES.map((u) => [u.id, u.levels.length]))

test('buying takes the price, once for each level, and never more than you have', () => {
  let owned: Owned = {}, money = 600
  const one = buy(money, owned, 'case')!
  expect(one).toEqual({ money: 0, owned: { case: 1 } }); expect(owned).toEqual({})
  expect(buy(1799, one.owned, 'case')).toBeNull(); expect(buy(9999, owned, 'nothing')).toBeNull()
  money = 1e6; for (const u of UPGRADES) while (next(owned, u)) ({ money, owned } = buy(money, owned, u.id)!)
  expect(owned).toEqual(ALL); expect(buy(money, owned, 'case')).toBeNull()
  expect(1e6 - money).toBe(UPGRADES.flatMap((u) => u.levels).reduce((a, l) => a + l.price, 0))
})

test('odd or old saves do no harm', () => {
  expect(kit({})).toEqual(PLAIN); expect(kit({ case: 99, soles: -3, coat: 'x', gone: 2 } as never)).toEqual({ ...PLAIN, ping: 4 })
})

/** How far one wall run carries, and how high it leaves you. */
function wall(o: Owned) {
  const w = new World(), s = w.section(0, 0, 0, 0), p = new Player(w); s.roof(-9, 9, -20, 0, 0); s.box(1, 2, -5, 60, -30, 20, 'red')
  p.kit = kit(o); p.spawn(0.4, 0, 1, 0, 10); let on = 0, from = NaN, y = 0
  for (let t = 0; t < 6 && p.pos.y > -20; t += DT) { p.yaw = -0.1; p.step({ ...idle(), y: 1, jump: t < 0.4, jumpHit: t === 0 }); if (p.mode === 'wall') { if (from !== from) from = p.pos.z; on = from - p.pos.z; y = p.pos.y } else if (on) break }
  return { on, y }
}
test('soles: a wall run goes as much further as it says, and leaves you no lower', () => {
  const [a, b, c] = [wall({}), wall({ soles: 1 }), wall({ soles: 2 })]
  expect(b.on / a.on).toBeCloseTo(1.33, 1); expect(c.on / a.on).toBeCloseTo(1.67, 1)
  expect(b.y).toBeGreaterThan(a.y - 0.3); expect(c.y).toBeGreaterThan(a.y - 0.3)
})

/** The deepest drop that does not hurt. */
function drop(o: Owned) {
  for (let h = 2; h < 20; h += 0.1) {
    const w = new World(), s = w.section(0, 0, 0, 0), p = new Player(w); s.roof(-9, 9, -9, 9, 0); p.kit = kit(o); p.spawn(0, h, 0, 0)
    for (let t = 0; t < 4 && !(t > 0.1 && p.grounded); t += DT) p.step(idle())
    if (p.events.some((e) => e.type === 'hard')) return h
  }
  return 20
}
test('joints: higher drops, by as much as it says', () => {
  const [a, b, c] = [drop({}), drop({ joints: 1 }), drop({ joints: 2 })]
  expect(b / a).toBeGreaterThan(1.25); expect(b / a).toBeLessThan(1.5); expect(c / a).toBeGreaterThan(1.6); expect(c / a).toBeLessThan(1.95)
})

test('case, coat, jammer and papers do their part in a heist, and come off outside it', () => {
  const calls = (o: Owned) => { const r = new Heist(() => 0.3, o), k = r.world.packets[r.offers[0].n]; r.drones.length = 0; r.player.spawn(k.x, k.y, k.z, 0); const at: number[] = []; for (let t = 0; at.length < 3; t += DT) { r.step(idle()); if (r.pinged) at.push(t) } return at[2] - at[1] }
  expect(calls({ case: 2 }) - calls({})).toBeCloseTo(4, 1)
  const fill = (o: Owned) => { const r = new Heist(() => 0.3, o), d = r.drones[0]; for (const q of r.drones) q.step = () => { q.lit = true; q.mind = 'chase' }; void d; let t = 0; while (!r.caught) { r.step(idle()); t += DT } return t }
  expect(fill({}) / fill({ coat: 2 })).toBeCloseTo(0.6, 1)
  const r = new Heist(() => 0.3, ALL)
  expect(r.drones.every((d) => d.patience === 0.5)).toBe(true)
  for (let n = 1; n <= HEIST.strikes + 1; n++) { expect(r.over).toBe(''); expect(r.chances).toBe(HEIST.strikes + 2 - n); r.caught = true; r.respawn() }
  expect(r.over).toBe('caught')
  r.wear({}); expect([r.over, r.cash, r.chances, r.player.kit]).toEqual(['', 0, HEIST.strikes, PLAIN])
  expect(new Run(district(), false).player.kit).toEqual(PLAIN)
})
