import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { down } from '../src/sim/down'
import { DT } from '../src/sim/config'
import { course, spire, stack } from '../src/sim/levels'
import { needle } from '../src/sim/needle'
import { relay } from '../src/sim/relay'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { works } from '../src/sim/works'
import { blank, compile, plan, read, write } from '../src/sim/plan'
import { idle } from '../src/sim/player'
import { Run } from '../src/sim/run'

test('a course opened in the editor, written out and read back, still runs as it did', () => {
  for (const make of [down, course, works, spire, stack, spiral, beacon, relay, needle, deadair]) {
    const w = make(), text = write(plan(w, 'a', 'Copy')), back = read(text, 'b')!, again = compile(back).world
    const run = new Run(again, true), was = new Run(make(), true), b = new Bot(again, w.route), c = new Bot(was.world)
    for (let t = 0; t < 100 && !run.done && !run.fell; t += DT) { run.step(b.step(run.player)); run.player.events.length = 0 }
    for (let t = 0; t < 100 && !was.done; t += DT) was.step(c.step(was.player))
    expect(run.done, make.name).toBe(true); expect(run.falls).toBe(0)
    expect(Math.abs(run.time - was.time), make.name).toBeLessThan(0.3)
    expect(write(read(text, 'c')!)).toBe(text)
  }
})

test('nothing pasted can do harm', () => {
  for (const bad of ['', 'hello', '{}', '[]', 'null', '{"course":1}', '{"course":1,"start":1,"pieces":[]}']) expect(read(bad, 'x')).toBeNull()
  const p = read('{"course":1,"name":"<img src=x onerror=alert(1)>","start":["a",null,1e999,720],"pieces":[["roof",1,2,3,4,-5,1e9,"x"],["bomb",1],5,null,["red"]]}', 'x')!
  expect(p.name).not.toMatch(/[<>&"=]/); expect(p.pieces.length).toBe(2)
  for (const q of p.pieces) for (const v of [q.x, q.y, q.z, q.turn, q.w, q.l, q.h]) expect(Number.isFinite(v)).toBe(true)
  expect(read(JSON.stringify({ course: 1, start: [0, 0, 0, 0], pieces: Array(5000).fill(['roof', 0, 0, 0, 0, 1, 1, 0]) }), 'x')!.pieces.length).toBe(600)
})

test('a new course can be finished, and a fall ends as soon as there is nothing left to land on', () => {
  const run = new Run(compile(blank('a', 'New')).world, true), p = run.player
  for (let t = 0; t < 12 && !run.done; t += DT) { const go: boolean = p.grounded && -p.pos.z > 26.2 && -p.pos.z < 27; run.step({ ...idle(), y: 1, jump: -p.pos.z > 26, jumpHit: go }) }
  expect(run.done).toBe(true)
  const off = new Run(compile(blank('a', 'New')).world, true)
  off.player.spawn(0, -3, -60, Math.PI / 2, 10); let t = 0
  for (; t < 9 && !off.fell; t += DT) off.step({ ...idle(), y: 1 })
  expect(t).toBeLessThan(1.6)
  // but not while there is still a roof far below
  const deep = blank('a', 'New'); deep.pieces.push({ k: 'roof', x: 0, y: -40, z: -75, turn: 0, w: 60, l: 60, h: 0 })
  const dive = new Run(compile(deep).world, true); dive.player.spawn(0, -3, -60, 0, 10)
  for (let t = 0; t < 4 && (t < 0.5 || !dive.player.grounded); t += DT) { dive.step({ ...idle(), y: 1 }); expect(dive.fell).toBe(false) }
  expect(dive.player.pos.y).toBeCloseTo(-40, 1)
})
