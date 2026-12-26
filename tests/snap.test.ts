import { expect, test } from 'vitest'
import { align, foot, gaps, reach, riders, verdict } from '../src/edit/snap'
import { DT } from '../src/sim/config'
import { compile, type Piece } from '../src/sim/plan'
import { idle, Player } from '../src/sim/player'

const roof = (x: number, z: number, turn = 0, w = 12, l = 24, y = 0): Piece => ({ k: 'roof', x, y, z, turn, w, l, h: 0 })

test('a roof falls into line with its neighbour, whichever way they are turned', () => {
  for (const turn of [0, 30, -75]) for (const more of [0, 90, 180]) {
    const y = (turn * Math.PI) / 180, there = (r: number, f: number) => ({ x: r * Math.cos(y) - f * Math.sin(y), z: -r * Math.sin(y) - f * Math.cos(y) })
    const o = there(0.4, 24.5), side = more === 90, m = { ...roof(o.x, o.z, turn + more, side ? 24 : 12, side ? 12 : 24) }, by = align([foot(m)], [foot(roof(0, 0, turn))], 0.8, 0), want = there(0, 24)
    expect(m.x + by.x).toBeCloseTo(want.x); expect(m.z + by.z).toBeCloseTo(want.z); expect(by.lines).toHaveLength(2)
  }
  const none = align([foot(roof(3, 40))], [foot(roof(0, 0))], 0.8, 0)
  expect(Math.hypot(none.x, none.z)).toBe(0)
  expect(align([foot(roof(0.3, 24.3, 20))], [foot(roof(0, 0))], 0.8, 0).lines).toHaveLength(0) // askew: nothing to line up
})

test('what stands on a roof goes along with it, and nothing else', () => {
  const a = roof(0, 0), all: Piece[] = [a, roof(0, 31), { k: 'red', x: 0, y: 0, z: 3, turn: 0, w: 8, l: 0.8, h: 1 }, { k: 'red', x: 2, y: 1.15, z: -5, turn: 0, w: 8, l: 1.4, h: 1.45 },
    { k: 'check', x: 0, y: 0, z: 30, turn: 0, w: 10, l: 0, h: 0 }, { k: 'red', x: 0, y: -30, z: 0, turn: 0, w: 2, l: 2, h: 4 }, { k: 'cable', x: 1, y: 3.3, z: -8, turn: 0, w: 0, l: 40, h: 7 }]
  expect(riders(all, a, { x: 1, y: 0, z: 9, turn: 0 })).toEqual([2, 3, 6, -1])
})

test('it finds the gap to the next roof', () => {
  const a = roof(0, 0), g = gaps(a, [a, roof(2, -32, 0, 12, 24, -2), roof(0, -80), roof(40, 0)])
  expect(g).toHaveLength(1); expect(g[0].wide).toBeCloseTo(8); expect(g[0].up).toBe(-2); expect(g[0].side).toBe(3)
})

test('what it says of a gap is true: a sprinting jump makes it, and not one it calls too far', () => {
  const make = (wide: number, up: number, late: number) => {
    const w = compile({ id: 'a', name: 'a', start: { x: 0, y: 0, z: 0, turn: 0 }, pieces: [roof(0, 0, 0, 12, 40), roof(0, -20 - wide - 20, 0, 12, 40, up)] }).world, p = new Player(w)
    p.spawn(0, 0, 10, 0, 10); let hit = false
    for (let t = 0; t < 6; t += DT) { const go = !hit && -p.pos.z >= 20 + late; if (go) hit = true; p.step({ ...idle(), y: 1, jump: hit, jumpHit: go }); if (p.grounded && -p.pos.z > 20 + wide) return true; if (p.pos.y < up - 8) return false }
    return false
  }
  for (const up of [-4, -2, -1, 0, 1, 2]) {
    const { feet, hands } = reach(up)
    expect(make(hands - 0.1, up, 0.9), `${up}: ${hands}`).toBe(true); expect(make(hands + 1.6, up, 1), `${up} beyond`).toBe(false)
    if (feet) expect(make(feet, up, 0), `${up} feet`).toBe(true)
  }
  expect(verdict(7, 0).text).toContain('easy'); expect(verdict(14, 0).ok).toBe(false); expect(verdict(3, 5).text).toContain('too high')
})
