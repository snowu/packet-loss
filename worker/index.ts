// The leaderboard server: a Cloudflare Worker, with one Durable Object that keeps the scores.
//
//   GET    /board/ID    the top of a board, and where the browser asking stands (header x-runner: its token)
//   POST   /scores      { token, name, scores: { ID: score } } takes or changes a name, and keeps what is better
//   DELETE /names/NAME  (header authorization: Bearer ADMIN_KEY) takes someone off every board; off until that secret is set
//
// The checks are light on purpose: a score must be possible, and a name belongs to the browser that took it. Somebody
// determined can still post a false one, which is what DELETE is for.
import { BOARDS, tidy } from '../src/boards'
import { Table, type Sql } from './table'

interface Env { BOARD: { idFromName(name: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }; ADMIN_KEY?: string }
const HOME = /^(https:\/\/snowu\.github\.io|http:\/\/localhost:\d+)$/
const TOKEN = /^[0-9a-f]{32}$/

const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export default {
  async fetch(request: Request, env: Env) {
    const from = request.headers.get('origin') ?? '', ours = HOME.test(from)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: ours ? { 'access-control-allow-origin': from, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, x-runner', 'access-control-max-age': '86400', vary: 'origin' } : {} })
    if (request.method === 'POST' && !ours) return say({ error: 'not from here' }, 403)
    const answer = await env.BOARD.get(env.BOARD.idFromName('all')).fetch(request), out = new Response(answer.body, answer)
    out.headers.set('vary', 'origin'); if (ours) out.headers.set('access-control-allow-origin', from)
    return out
  },
}

export class Leaderboard {
  private table: Table
  private seen = new Map<string, number>() // how often each address has asked this minute; never written down
  private minute = 0
  constructor(ctx: { storage: { sql: Sql } }, private env: Env) { this.table = new Table(ctx.storage.sql) }

  private busy(request: Request) {
    const now = Math.floor(Date.now() / 60_000), who = request.headers.get('cf-connecting-ip') ?? '', cost = request.method === 'GET' ? 1 : 4
    if (now !== this.minute) { this.minute = now; this.seen.clear() }
    const n = (this.seen.get(who) ?? 0) + cost; this.seen.set(who, n)
    return n > 120
  }

  async fetch(request: Request) {
    if (this.busy(request)) return say({ error: 'slow down' }, 429)
    const [, what, id = ''] = new URL(request.url).pathname.split('/')
    if (request.method === 'GET' && what === 'board' && Object.hasOwn(BOARDS, id)) {
      const token = request.headers.get('x-runner') ?? ''
      return say(this.table.standing(id, TOKEN.test(token) ? token : ''))
    }
    if (request.method === 'POST' && what === 'scores') {
      const text = await request.text()
      let b: { token?: unknown; name?: unknown; scores?: unknown } | null = null
      try { if (text.length < 4096) b = JSON.parse(text) } catch { /* answered below */ }
      const name = tidy(b?.name), token = b?.token
      if (!b || typeof token !== 'string' || !TOKEN.test(token)) return say({ error: 'bad request' }, 400)
      if (!name) return say({ error: 'bad name' }, 400)
      if (!this.table.name(token, name)) return say({ error: 'taken' }, 409)
      const scores = b.scores && typeof b.scores === 'object' ? Object.entries(b.scores) : [], now = Date.now()
      return say({ name, kept: scores.filter(([board, score]) => this.table.put(board, token, score, now)).map(([board]) => board) })
    }
    if (request.method === 'DELETE' && what === 'names' && this.env.ADMIN_KEY && request.headers.get('authorization') === `Bearer ${this.env.ADMIN_KEY}`) {
      let name = ''; try { name = decodeURIComponent(id) } catch { /* no such name */ }
      return say({ dropped: this.table.drop(name) })
    }
    return say({ error: 'nothing here' }, 404)
  }
}
