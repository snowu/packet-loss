// The leaderboard server, on a real SQLite standing in for the one Cloudflare gives it.
// @ts-expect-error the project has no node types
import { createRequire } from 'node:module'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { BOARDS, FAR, PLACES, slot, tidy, type Standing } from '../src/boards'
import { account } from '../worker/google'
import { address, mailer, type Socket } from '../worker/mail'
import worker, { Leaderboard } from '../worker/server'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
const token = (n: number) => n.toString(16).padStart(32, '0'), HOME = 'https://snowu.github.io'
let box: [string, string][] = [] // what was mailed
let call: (path: string, init?: RequestInit) => Promise<Response>
beforeEach(() => {
  box = []; vi.useFakeTimers({ toFake: ['Date'] })
  const db = new DatabaseSync(':memory:'), sql = { exec: (q: string, ...a: (string | number)[]) => { const rows = db.prepare(q).all(...a); return { toArray: () => rows } } }
  const env = { ADMIN_KEY: 'k', GOOGLE_CLIENT: 'game', BOARD: { idFromName: (s: string) => s, get: () => object } }, object = new Leaderboard({ storage: { sql } }, env, async (to, code) => { if (to.startsWith('broken')) throw new Error('no'); box.push([to, code]) })
  call = (path, init) => worker.fetch(new Request(`https://board.test${path}`, init), env)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
let ip = 0
const post = (n: number, name: string, scores: Record<string, unknown>, origin = HOME) => call('/scores', { method: 'POST', headers: { origin, 'cf-connecting-ip': `${ip++}` }, body: JSON.stringify({ token: token(n), name, scores }) })
const board = async (id: string, n = 0) => await (await call(`/board/${id}`, { headers: n ? { 'x-runner': token(n) } : {} })).json() as Standing
const ONE = slot('one')

test('the quickest leads a course and the furthest leads Endless', async () => {
  await post(1, 'Ada', { [ONE]: 70000, [FAR]: 900 }); await post(2, 'Bo', { [ONE]: 65000, [FAR]: 400 })
  expect((await board(ONE)).top.map((r) => r.name)).toEqual(['Bo', 'Ada'])
  expect((await board(FAR, 2))).toMatchObject({ total: 2, top: [{ rank: 1, name: 'Ada', score: 900 }, { rank: 2, name: 'Bo', score: 400 }], me: { rank: 2, name: 'Bo', score: 400 } })
})
test('a worse run changes nothing, and whoever was first keeps the place', async () => {
  await post(1, 'Ada', { [ONE]: 70000 }); await post(1, 'Ada', { [ONE]: 80000 })
  vi.setSystemTime(Date.now() + 5); await post(2, 'Bo', { [ONE]: 70000 })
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

const send = (path: string, body: unknown) => call(path, { method: 'POST', headers: { origin: HOME, 'cf-connecting-ip': `${ip++}` }, body: JSON.stringify(body) })
const enter = async (n: number, email: string, code = box.at(-1)![1]) => { const r = await send('/code', { token: token(n), email, code }); return { status: r.status, body: await r.json() } }

test('an email brings a name to another device, with the better of both scores', async () => {
  await post(1, 'Ada', { [ONE]: 70000, [FAR]: 900 })
  await send('/mail', { email: 'Ada@Example.com ' }); expect(box[0][0]).toBe('ada@example.com')
  expect((await enter(1, 'ada@example.com')).body).toMatchObject({ token: token(1), name: 'Ada' })
  expect((await board(ONE, 1)).linked).toBe(true); expect((await board(ONE, 2)).linked).toBe(false)
  await post(2, 'Phone', { [ONE]: 65000, [FAR]: 300 })
  await send('/mail', { email: 'ada@example.com' }) // at once, for the phone is in your hand
  expect((await enter(2, 'ada@example.com')).body).toEqual({ token: token(1), name: 'Ada', scores: { [ONE]: 65000, [FAR]: 900 } })
  expect((await board(ONE)).top).toEqual([{ rank: 1, name: 'Ada', score: 65000 }])
})
test('a code works once, for its own address, in five tries and ten minutes', async () => {
  await post(1, 'Ada', {}); await send('/mail', { email: 'a@b.co' }); const code = box[0][1]
  expect(code).toMatch(/^\d{6}$/)
  expect((await enter(1, 'c@b.co', code)).status).toBe(403)
  expect((await enter(1, 'a@b.co', code)).status).toBe(200); expect((await enter(1, 'a@b.co', code)).status).toBe(403)
  vi.setSystemTime(Date.now() + 61_000); await send('/mail', { email: 'a@b.co' }); const next = box[1][1], bad = next === '000000' ? '000001' : '000000'
  for (let i = 0; i < 5; i++) expect((await enter(1, 'a@b.co', bad)).status).toBe(403)
  expect((await enter(1, 'a@b.co', next)).status).toBe(403)
  vi.setSystemTime(Date.now() + 61_000); await send('/mail', { email: 'a@b.co' }); vi.setSystemTime(Date.now() + 11 * 60_000)
  expect((await enter(1, 'a@b.co')).status).toBe(403)
})
test('mail is not a way to pester anyone', async () => {
  expect((await send('/mail', { email: 'a@b.co' })).status).toBe(200); expect((await send('/mail', { email: 'a@b.co' })).status).toBe(429)
  for (let i = 0; i < 9; i++) { vi.setSystemTime(Date.now() + 61_000); await send('/mail', { email: 'a@b.co' }) }
  expect(box.length).toBe(5)
  for (let i = 0; i < 300; i++) await send('/mail', { email: `p${i}@b.co` })
  expect(box.length).toBe(200)
  expect((await send('/mail', { email: 'broken@b.co' })).status).toBe(429)
})
test('you can sign in first and pick a name after, or pick it on another device', async () => {
  const again = async (n: number, email: string) => { await send('/mail', { email }); return (await enter(n, email)).body }
  expect((await again(1, 'a@b.co')).name).toBe(''); expect((await board(ONE, 1)).linked).toBe(true)
  await post(1, 'Ada', { [ONE]: 70000 }); expect((await again(2, 'a@b.co')).name).toBe('Ada')
  await again(3, 'c@b.co'); await post(4, 'Bo', { [ONE]: 60000 })
  expect(await again(4, 'c@b.co')).toEqual({ token: token(4), name: 'Bo', scores: { [ONE]: 60000 } })
  expect((await again(3, 'c@b.co')).name).toBe('Bo'); expect((await board(ONE)).total).toBe(2)
})
test('mail that will not go says so', async () => {
  expect((await send('/mail', { email: 'broken@b.co' })).status).toBe(502)
})
test('an address cannot smuggle in a line or another address', () => {
  expect(address(' Me+x@Mail.Example.com ')).toBe('me+x@mail.example.com')
  for (const a of ['', 'a', 'a@b', 'a@b.co\r\nBcc: c@d.co', 'a@b.co,c@d.co', '<a@b.co>', 'a b@c.co']) expect(address(a)).toBe('')
})
test('it speaks to the mail server in the right order, and gives up on a refusal', async () => {
  const run = async (replies: Record<string, string>) => {
    const said: string[] = []; let out!: ReadableStreamDefaultController<Uint8Array>, body = false; const enc = new TextEncoder(), dec = new TextDecoder()
    const reply = (s: string) => { for (const part of [s.slice(0, 5), s.slice(5)]) out.enqueue(enc.encode(part)) } // in pieces, as it may well come
    const socket: Socket = { readable: new ReadableStream({ start(c) { out = c; reply('220 hello\r\n') } }), close: async () => {}, writable: new WritableStream({ write(b) {
      const line = dec.decode(b); said.push(line); const word = body ? 'BODY' : line.split(/[ :\r]/)[0]; body = word === 'DATA'
      reply(replies[word] ?? ({ EHLO: '250-smtp\r\n250-SIZE 1\r\n250 AUTH PLAIN\r\n', AUTH: '235 ok\r\n', DATA: '354 go\r\n' } as Record<string, string>)[word] ?? '250 ok\r\n') } }) }
    let to: unknown; await mailer({ GMAIL_USER: 'us@gmail.com', GMAIL_APP_PASSWORD: 'ab cd' }, (t) => { to = t; return socket })!('a@b.co', '123456')
    return { said, to }
  }
  const { said, to } = await run({})
  expect(to).toEqual({ hostname: 'smtp.gmail.com', port: 465 }); expect(said.map((l) => l.split(/[ :\r]/)[0])).toEqual(['EHLO', 'AUTH', 'MAIL', 'RCPT', 'DATA', 'From', 'QUIT'])
  expect(atob(said[1].trim().split(' ')[2])).toBe('\0us@gmail.com\0abcd'); expect(said[5]).toContain('123456')
  await expect(run({ AUTH: '535 no\r\n' })).rejects.toThrow('535')
  expect(mailer({}, () => { throw new Error() })).toBe(null)
})

/** Google, as far as we can tell: keys to check with, and a way to sign. */
async function google() {
  const make = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>
  const pair = await make(), other = await make(), kid = `k${Math.random()}`, b64 = (b: Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ keys: [{ ...jwk, kid }] })))
  return async (over: object = {}, head: object = {}, wrong = false) => {
    const text = `${b64(JSON.stringify({ alg: 'RS256', kid, ...head }))}.${b64(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'game', sub: '42', exp: Date.now() / 1000 + 600, ...over }))}`
    return `${text}.${b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', (wrong ? other : pair).privateKey, new TextEncoder().encode(text))))}`
  }
}
test('a Google account brings a name over, as an email does, and either will do', async () => {
  const note = await google(), use = async (n: number, sub = '42') => { const r = await send('/google', { token: token(n), note: await note({ sub }) }); return { status: r.status, body: await r.json() } }
  await post(1, 'Ada', { [ONE]: 70000 }); expect((await use(1)).status).toBe(200)
  await send('/mail', { email: 'a@b.co' }); expect((await enter(1, 'a@b.co')).status).toBe(200)
  expect((await use(2)).body).toEqual({ token: token(1), name: 'Ada', scores: { [ONE]: 70000 } })
  await send('/mail', { email: 'a@b.co' }); expect((await enter(3, 'a@b.co')).body.name).toBe('Ada')
  expect((await use(4, '43')).body).toEqual({ token: token(4), name: '', scores: {} })
})
test('only a note Google signed, for this game, still fresh, will do', async () => {
  const note = await google(), good = await note()
  expect(await account(good, 'game')).toBe('42')
  for (const bad of [await note({ aud: 'other' }), await note({ iss: 'https://evil.example' }), await note({ exp: Date.now() / 1000 - 1 }), await note({}, { alg: 'none' }), await note({}, { kid: 'gone' }), await note({}, {}, true), good.replace(/\.[^.]+\./, `.${btoa(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'game', sub: '1', exp: 9e9 })).replace(/=/g, '')}.`), 'a.b.c', '', null]) expect(await account(bad, 'game')).toBe('')
  expect(await account(good, '')).toBe('')
  expect((await send('/google', { token: token(1), note: 'x' })).status).toBe(403)
})
