import { expect, test } from 'vitest'
import { DT } from '../src/sim/config'
import { idle, Player, type Ev } from '../src/sim/player'
import { World } from '../src/sim/world'

/** Run at something 1 m or 3 m high, or drop from a height and roll; press `key` a moment after `on` happens. */
function press(on: Ev['type'], key: 'jumpHit' | 'downHit', late: number) {
  const w = new World(), s = w.section(0, 0, 0, 0), p = new Player(w), said: { type: string; t: number }[] = []
  s.roof(-9, 9, -20, 60, 0); if (on === 'vault') s.box(-9, 9, 5, 5.8, 0, 1); if (on === 'grab') s.box(-9, 9, 5, 40, 0, 3)
  p.spawn(0, on === 'roll' ? 8 : 0, 0, 0, 10); let at = 0, end = 0
  for (let t = 0; t < 3; t += DT) {
    const go = at && t >= at + late && t - DT < at + late, near = on === 'grab' && -p.pos.z > 3.4 && !at && p.grounded
    p.step({ ...idle(), y: 1, jump: on === 'grab' || !!go, jumpHit: near || (!!go && key === 'jumpHit'), downHit: (on === 'roll' && !at && p.pos.y < 1.5) || (!!go && key === 'downHit') })
    for (const e of p.events.splice(0)) { if (e.type === on && !at) at = t; else if (at) said.push({ type: e.type, t: t - at }) }
    if (at && !end && p.mode === 'ground') end = t - at
  }
  return { said, end }
}
test('a press in the middle of a vault, a pull-up or a roll is kept for the end of it', () => {
  for (const on of ['vault', 'grab', 'roll'] as const) for (const [key, does] of [['jumpHit', 'jump'], ['downHit', 'slide']] as const) {
    const when = (on === 'vault' && key === 'jumpHit' ? [0.1, 0.12, 0.14] : [0.02, 0.06, 0.1, 0.14]).map((late) => { const { said } = press(on, key, late); expect(said[0]?.type, `${on} ${key} ${late}`).toBe(does); return said[0].t })
    expect(Math.max(...when) - Math.min(...when), `${on} ${key}`).toBeLessThan(0.02) // whenever it was pressed, it comes at the same moment
  }
})

test('turn and kick: however soon the kick follows the turn, it goes straight across', () => {
  const land = [0, 0.03, 0.06, 0.1, 0.2].map((gap) => {
    const w = new World(), s = w.section(0, 0, 0, 0), p = new Player(w); s.roof(-9, 9, -20, 0, 0); s.box(1, 2, -5, 40, -9, 9, 'red')
    p.spawn(0.4, 0, 2, -0.12, 10); let dir = 9
    for (let t = 0; t < 2 && dir === 9; t += DT) { const at = (q: number) => t >= q && t - DT < q; p.step({ ...idle(), y: 1, jump: t < 0.4, jumpHit: t === 0 || at(0.9 + gap), turnHit: at(0.9) }); if (p.events.splice(0).some((e) => e.type === 'walljump')) dir = Math.atan2(p.vel.z, -p.vel.x) }
    return dir
  })
  for (const d of land) expect(Math.abs(d)).toBeLessThan(0.25)
  expect(Math.max(...land) - Math.min(...land)).toBeLessThan(0.05)
})

test('a jump pressed just as a vault begins makes it a clean one, and no hop follows', () => {
  for (const late of [0.01, 0.04, 0.07]) {
    const { said } = press('vault', 'jumpHit', late)
    expect(said.map((e) => e.type), `${late}`).toEqual(['vault', 'land'])
  }
})
