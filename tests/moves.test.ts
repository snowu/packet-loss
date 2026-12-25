import { expect, test } from 'vitest'
import { BODY, DT, RUN } from '../src/sim/config'
import { course, spire, yard } from '../src/sim/levels'
import { idle, Player, type Input } from '../src/sim/player'
import { World } from '../src/sim/world'

function flat(build?: (s: ReturnType<World['section']>) => void) {
  const w = new World(), s = w.section(0, 0, 0, 0)
  s.roof(-40, 40, -10, 200, 0)
  build?.(s)
  const p = new Player(w)
  p.spawn(0, 0, 0, 0)
  return p
}
/** Hold forward for a while; `at` presses things at given times. */
function run(p: Player, secs: number, at: Record<string, [number, number?]> = {}, each?: (t: number) => void) {
  const seen: string[] = []
  for (let n = 0; n < secs / DT; n++) {
    const t = n * DT, i: Input = { ...idle(), y: 1 }
    const on = (k: string) => at[k] && t >= at[k][0] && t < at[k][0] + (at[k][1] ?? 0.3)
    const hit = (k: string) => at[k] && t >= at[k][0] && t - DT < at[k][0]
    i.jump = !!on('jump') || !!on('jump2'); i.jumpHit = !!hit('jump') || !!hit('jump2')
    i.down = !!on('down'); i.downHit = !!hit('down'); i.turnHit = !!hit('turn')
    p.step(i); each?.(t)
    seen.push(...p.events.splice(0).map((e) => e.type))
  }
  return seen
}

test('speed comes quickly, then builds', () => {
  const p = flat()
  run(p, 0.3); expect(p.speed).toBeGreaterThan(5.5)
  run(p, 3); expect(p.speed).toBeGreaterThan(RUN.top - 0.4)
})

test('a tap hops and a hold leaps', () => {
  const peak = (hold: number) => { const p = flat(); let y = 0; run(p, 1.2, { jump: [0.1, hold] }, () => { y = Math.max(y, p.pos.y) }); return y }
  expect(peak(0.5)).toBeGreaterThan(1.4)
  expect(peak(0.05)).toBeLessThan(1)
})

test('a press just before a spring pad waits for it', () => {
  const p = flat((s) => s.pad(0, 20, 0))
  const seen: string[] = []
  for (let n = 0, hit = false; n < 400; n++) {
    const now: boolean = !hit && p.pos.z < -17.6
    hit ||= now
    p.step({ ...idle(), y: 1, jump: now, jumpHit: now }); seen.push(...p.events.splice(0).map((e) => e.type))
  }
  expect(seen).toContain('pad'); expect(seen).not.toContain('jump')
})

test('a late jump off an edge still counts', () => {
  const w = new World(), s = w.section(0, 0, 0, 0)
  s.roof(-5, 5, -5, 10, 0)
  const p = new Player(w); p.spawn(0, 0, 0, 0, 10)
  let left = 0
  for (let n = 0; n < 400 && left < 10; n++) { p.step({ ...idle(), y: 1 }); if (p.mode === 'air') left++ }
  p.step({ ...idle(), y: 1, jump: true, jumpHit: true })
  expect(p.vel.y).toBeGreaterThan(6)
})

test('waist-high things never stop you, and good timing pays', () => {
  const lazy = flat((s) => s.box(-5, 5, 30, 31, 0, 1.1)), sharp = flat((s) => s.box(-5, 5, 30, 31, 0, 1.1))
  let low = 99
  expect(run(lazy, 4.6, {}, (t) => { if (t > 3) low = Math.min(low, lazy.speed) })).toContain('vault')
  expect(low).toBeGreaterThan(8)
  let best = 0
  const seen: string[] = []
  for (let n = 0, hit = false; n < 552; n++) {
    const now: boolean = !hit && sharp.pos.z < -27.6
    hit ||= now
    sharp.step({ ...idle(), y: 1, jump: now, jumpHit: now })
    seen.push(...sharp.events.splice(0).map((e) => e.type)); best = Math.max(best, sharp.speed)
  }
  expect(seen).toContain('vault'); expect(seen).not.toContain('jump')
  expect(best).toBeGreaterThan(10.3)
})

test('wall run, then kick across to the other wall', () => {
  const p = flat((s) => { s.box(1.6, 2.2, 8, 24, 0, 8); s.box(-3.6, -3, 14, 60, 0, 8) })
  p.yaw = -0.12
  const seen = run(p, 1.5, { jump: [0.95, 0.4] })
  expect(seen).toContain('wall')
  p.yaw = 0.5
  expect(run(p, 1, { jump: [0, 0.3] })).toEqual(expect.arrayContaining(['walljump', 'wall']))
})

test('a skinny post is not a wall to run on', () => {
  const p = flat((s) => s.box(1, 1.3, 13, 13.3, 0, 6))
  expect(run(p, 2.4, { jump: [1.3, 0.4] })).not.toContain('wall')
})

test('up a wall, turn, and jump to the ledge behind', () => {
  const p = flat((s) => { s.box(-3, 3, 10, 11, 0, 11); s.box(-3, 3, 0, 4.4, 0, 5.2) })
  p.spawn(0, 0, -7, 0, 6)
  const seen = run(p, 2.4, { jump: [0.12, 0.5], turn: [0.62], jump2: [0.85, 0.4] })
  expect(seen).toEqual(expect.arrayContaining(['climb', 'turn', 'walljump']))
  expect(p.pos.y).toBeGreaterThan(5)
})

test('a tall wall can be climbed and topped', () => {
  const p = flat((s) => s.box(-3, 3, 10, 20, 0, 5))
  const seen = run(p, 3.2, { jump: [1.35, 1] })
  expect(seen).toContain('grab')
  expect(p.pos.y).toBeCloseTo(5, 1)
})

test('sliding goes under, and you never get stuck there', () => {
  const p = flat((s) => s.box(-5, 5, 20, 32, 1.1, 3))
  run(p, 6, { down: [2.05, 0.05] })
  expect(-p.pos.z).toBeGreaterThan(33)
  expect(p.height).toBe(BODY.height)
})

test('a roll keeps the speed a hard landing would cost', () => {
  const drop = (roll: boolean) => {
    const w = new World(), s = w.section(0, 0, 0, 0)
    s.roof(-5, 5, -5, 10, 8); s.roof(-5, 5, 10, 90, 0)
    const p = new Player(w); p.spawn(0, 8, 0, 0, 9)
    const seen: string[] = []
    for (let n = 0; n < 400; n++) {
      const press = roll && p.mode === 'air' && p.pos.y < 3 && p.prev.y >= 3 || (roll && p.pos.y < 3 && p.pos.y > 2.8)
      p.step({ ...idle(), y: 1, down: press, downHit: press })
      seen.push(...p.events.splice(0).map((e) => e.type))
      if (seen.includes('roll') || seen.includes('hard')) break
    }
    return { seen, v: p.speed }
  }
  expect(drop(true).seen).toContain('roll'); expect(drop(true).v).toBeGreaterThan(8.5)
  expect(drop(false).seen).toContain('hard'); expect(drop(false).v).toBeLessThan(4)
})

test('random mashing never breaks the body or buries it in a wall', () => {
  let seed = 5
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  for (const w of [yard(), course(), spire()]) {
    const p = new Player(w), s = w.start, i = idle()
    p.spawn(s.x, s.y, s.z, s.yaw)
    let buried = 0
    for (let n = 0; n < 120 * 300; n++) {
      if (n % 25 === 0) { i.x = Math.round(rnd() * 2 - 1); i.y = rnd() < 0.85 ? 1 : -1 }
      i.jumpHit = rnd() < 0.02; i.jump = i.jumpHit || (i.jump && rnd() > 0.03)
      i.downHit = rnd() < 0.008; i.down = i.downHit || (i.down && rnd() > 0.04)
      i.turnHit = rnd() < 0.002
      p.yaw += (rnd() - 0.5) * 0.12
      p.step(i); p.events.length = 0
      expect(Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.vel.x + p.vel.y + p.vel.z)).toBe(true)
      expect(p.speed).toBeLessThan(18)
      if (p.mode === 'ground' || p.mode === 'air') {
        buried = w.clear(p.pos.x, p.pos.z, p.pos.y + BODY.step + 0.01, p.pos.y + 0.85, 0.15) ? 0 : buried + 1
        expect(buried, `stuck at ${JSON.stringify(p.pos)} ${p.mode}`).toBeLessThan(12)
      }
      if (p.pos.y < -45) { const g = w.gates[Math.floor(rnd() * w.gates.length)]; p.spawn(g.x, g.y, g.z, g.yaw, 6) }
    }
  }
}, 60000)

test('E pulls the legs up too, but does not slide', () => {
  const p = flat(); let up = false; const seen: string[] = []
  for (let n = 0; n < 300; n++) { p.step({ ...idle(), y: 1, jump: n >= 100 && n < 160, jumpHit: n === 100, tuck: true }); up ||= p.tuck; seen.push(...p.events.splice(0).map((e) => e.type)) }
  expect(up).toBe(true); expect(seen).toEqual(['jump', 'land']); expect(p.mode).toBe('ground'); expect(p.speed).toBeGreaterThan(9)
})

test('Slide held in the air pulls your legs up: over things, onto things, and into a slide', () => {
  const over = (tuck: boolean) => { const p = flat((s) => s.box(-5, 5, 16.5, 17.3, 0, 1)); let hit = 0; const seen: string[] = []
    for (let n = 0; n < 700 && p.pos.z > -24; n++) {
      const jump = p.pos.z < -9.6 && p.pos.z > -14; const i: Input = { ...idle(), y: 1, jump, jumpHit: jump && !hit, down: tuck && p.pos.z < -11, downHit: false }
      if (jump) hit = 1
      p.step(i); seen.push(...p.events.splice(0).map((e) => e.type))
    } return { seen, p } }
  expect(over(false).seen).toContain('vault')
  const t = over(true)
  expect(t.seen).not.toContain('vault'); expect(t.seen).toContain('slide'); expect(t.seen).not.toContain('bonk'); expect(t.p.pos.y).toBe(0)
})
