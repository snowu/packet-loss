// The leaderboard server, on a real SQLite standing in for the one Cloudflare gives it.
// @ts-expect-error the project has no node types
import { createRequire } from 'node:module'
import { beforeEach, expect, test } from 'vitest'
import { BOARDS, FAR, PLACES, slot, tidy, type Standing } from '../src/boards'
import worker, { Leaderboard } from '../worker/index'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
const token = (n: number) => n.toString(16).padStart(32, '0'), HOME = 'https://snowu.github.io'
let call: (path: string, init?: RequestInit) => Promise<Response>
beforeEach(() => {
  const db = new DatabaseSync(':memory:'), sql = { exec: (q: string, ...a: (string | number)[]) => { const rows = db.prepare(q).all(...a); return { toArray: () => rows } } }
  const env = { ADMIN_KEY: 'k', BOARD: { idFromName: (s: string) => s, get: () => object } }, object = new Leaderboard({ storage: { sql } }, env)
  call = (path, init) => worker.fetch(new Request(`https://board.test${path}`, init), env)
})
let ip = 0
const post = (n: number, name: string, scores: Record<string, unknown>, origin = HOME) => call('/scores', { method: 'POST', headers: { origin, 'cf-connecting-ip': `${ip++}` }, body: JSON.stringify({ token: token(n), name, scores }) })
const board = async (id: string, n = 0) => await (await call(`/board/${id}`, { headers: n ? { 'x-runner': token(n) } : {} })).json() as Standing
const ONE = slot('one')

test('the quickest leads a course and the furthest leads Endless', async () => {
  await post(1, 'Ada', { [ONE]: 70000, [FAR]: 900 }); await post(2, 'Bo', { [ONE]: 65000, [FAR]: 400 })
  expect((await board(ONE)).top.map((r) => r.name)).toEqual(['Bo', 'Ada'])
  expect((await board(FAR, 2))).toEqual({ total: 2, top: [{ rank: 1, name: 'Ada', score: 900 }, { rank: 2, name: 'Bo', score: 400 }], me: { rank: 2, name: 'Bo', score: 400 } })
})
test('a worse run changes nothing, and whoever was first keeps the place', async () => {
  await post(1, 'Ada', { [ONE]: 70000 }); await post(1, 'Ada', { [ONE]: 80000 })
  await new Promise((r) => setTimeout(r, 3)); await post(2, 'Bo', { [ONE]: 70000 })
  expect((await board(ONE)).top).toEqual([{ rank: 1, name: 'Ada', score: 70000 }, { rank: 2, name: 'Bo', score: 70000 }])
})
test('a name is one browser’s, whatever its case, and can be changed', async () => {
  await post(1, 'Ada', { [ONE]: 70000 })
  expect((await post(2, 'ADA', { [ONE]: 60000 })).status).toBe(409)
  expect((await board(ONE)).total).toBe(1)
  await post(1, 'Eve', {})
  expect((await board(ONE)).top[0].name).toBe('Eve')
  expect((await post(2, 'Ada', { [ONE]: 60000 })).status).toBe(200)
})
test('what is not a score is left out, and the rest is kept', async () => {
  const r = await post(1, 'Ada', { [ONE]: 1000, [slot('two')]: 1.5, [FAR]: 500, nope: 5, constructor: 5, 'one-1': 70000 })
  expect(await r.json()).toEqual({ name: 'Ada', kept: [FAR] })
})
test('you see your own place below the ones shown', async () => {
  for (let i = 1; i <= PLACES + 5; i++) await post(i, `Runner ${i}`, { [ONE]: 60000 + i })
  const s = await board(ONE, PLACES + 3)
  expect(s.top.length).toBe(PLACES); expect(s.total).toBe(PLACES + 5); expect(s.me?.rank).toBe(PLACES + 3)
  expect(JSON.stringify(s)).not.toContain(token(1))
})
test('names are tidied, and markup is no name', () => {
  expect(tidy('  Zoë   K ')).toBe('Zoë K')
  for (const n of ['', 'a', '<b>hi</b>', '--', 'x'.repeat(15), null]) expect(tidy(n)).toBe('')
})
test('it takes scores only from the game, not too many, and drops a name only for the owner', async () => {
  expect((await post(1, 'Ada', {}, 'https://example.com')).status).toBe(403)
  expect((await call('/scores', { method: 'POST', headers: { origin: HOME, 'cf-connecting-ip': 'x' }, body: '{' })).status).toBe(400)
  await post(1, 'Ada', { [ONE]: 70000 })
  expect((await call('/names/ada', { method: 'DELETE' })).status).toBe(404)
  expect(await (await call('/names/ada', { method: 'DELETE', headers: { authorization: 'Bearer k' } })).json()).toEqual({ dropped: true })
  expect((await board(ONE)).total).toBe(0)
  let last = 200; for (let i = 0; i < 40 && last === 200; i++) last = (await call('/scores', { method: 'POST', headers: { origin: HOME, 'cf-connecting-ip': 'one' }, body: JSON.stringify({ token: token(1), name: 'Ada' }) })).status
  expect(last).toBe(429)
})
test('every board has room for a real run', () => { for (const b of Object.values(BOARDS)) expect(b.min).toBeLessThan(b.max) })
