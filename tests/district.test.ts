import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { district, PACKETS } from '../src/sim/district'
import { Run } from '../src/sim/run'
import type { Node } from '../src/sim/world'

/** Run one link from a standing start. */
function cross(run: Run, nodes: Node[], early = 0, each?: () => void) {
  const p = run.player, [a, b] = nodes, log: string[] = []
  p.spawn(a.x, a.y, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z)))
  const bot = new Bot(run.world, nodes); bot.resume(a.x, a.z); bot.n = 1; bot.early = early
  for (let t = 0; t < 14 && bot.n < nodes.length; t += DT) {
    p.step(bot.step(p)); each?.()
    for (const e of p.events.splice(0)) log.push(`${t.toFixed(2)} ${e.type} ${e.n.toFixed(1)} v${p.speed.toFixed(1)} @${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${(-p.pos.z).toFixed(1)}`)
    if (p.pos.y < -11) { log.push('FELL'); break }
  }
  if (bot.n < nodes.length) log.push(`STUCK n${bot.n} @${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${(-p.pos.z).toFixed(1)}`)
  return log
}

test('every way across every street works, from a standing start', () => {
  const run = new Run(district(), false), bad: string[] = []
  for (const l of run.world.links) for (const early of [0, 0.06]) {
    const log = cross(run, l.nodes, early)
    if (log.some((e) => / (hard|bonk) |FELL|STUCK/.test(e))) bad.push(`${l.name} (${early}): ${log.join('; ')}`)
  }
  if (bad.length) throw new Error('\n' + bad.join('\n'))
})

test('every packet can be had, and taken home', () => {
  const run = new Run(district(), false), w = run.world, p = run.player, bad: string[] = []
  w.packets.forEach((k, n) => {
    let got = false
    const tries: Node[][] = k.via ? [k.via] : Array.from({ length: 16 }, (_, i) => [6, 0].map((d) => ({ x: k.x + Math.sin(i * Math.PI / 8) * d, y: k.y, z: k.z + Math.cos(i * Math.PI / 8) * d, act: 'run' as const })))
    for (const t of tries) {
      if (!k.via && (Math.abs((w.floor(t[0].x, t[0].z, k.y + 0.5, 0.3)?.y ?? 99) - k.y) > 0.01 || !w.clear(t[0].x, t[0].z, k.y + 0.1, k.y + 1.8, 0.4))) continue
      run.bag = []; run.found.clear()
      const log = cross(run, t, 0, () => { run.took = null; run['carry']() })
      if (run.bag.includes(n) && !log.some((e) => /hard|bonk|FELL/.test(e))) { got = true; break } else if (k.via) bad.push(`packet ${n}: ` + log.join('; '))
    }
    if (!got) bad.push(`packet ${n} at ${k.x},${k.y},${-k.z}`)
  })
  if (bad.length) throw new Error('\n' + bad.join('\n'))
  expect(w.packets.length).toBe(PACKETS)
  run.found.clear(); run.bag = [3, 5]; for (const h of w.homes) expect(w.floor(h.x, h.z, h.y + 0.3, 0.3)?.y).toBeCloseTo(h.y, 5)
  const h = w.homes[2]; p.spawn(h.x, h.y, h.z, 0); run.step({ ...p, x: 0, y: 0, jump: false, down: false, jumpHit: false, downHit: false, turnHit: false } as never)
  expect([[...run.found], run.bag, run.gave, run.home]).toEqual([[3, 5], [], 2, 2])
})

test('from any roof you can get to any other', () => {
  const { links, roofs } = district(), on = new Set(['c1']), back = new Set(['c1'])
  for (let i = 0; i < 25; i++) for (const l of links) { const [a, b] = l.name.split(' '); if (on.has(a)) on.add(b); if (back.has(b)) back.add(a) }
  expect(on.size).toBe(Object.keys(roofs).length); expect(back.size).toBe(on.size)
})

test('falling keeps what you carry; being caught does not', () => {
  const run = new Run(district(), false), p = run.player, still = { x: 0, y: 0, jump: false, down: false, jumpHit: false, downHit: false, turnHit: false }
  p.spawn(-26, -1, -9, 1); run.step(still); run.bag = [1]
  p.spawn(-13, -20, -9, 1); run.step(still); expect(run.fell).toBe(true); run.respawn()
  expect([run.bag, p.pos.x, p.pos.z]).toEqual([[1], -26, -9])
  run.caught = true; run.respawn(); expect([run.bag, p.pos.x, run.trace]).toEqual([[], 0, 0])
})
