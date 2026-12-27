// The leaderboard server: a Cloudflare Worker, with one Durable Object that keeps the scores.
//
//   GET    /board/ID    the top of a board, and where the browser asking stands (header x-runner: its token)
//   POST   /scores      { token, name, scores: { ID: score } } takes or changes a name, and keeps what is better
//   POST   /mail        { email } sends a code to it
//   POST   /code        { token, email, code } ties the email to this browser's name, or answers with the name it already has
//   POST   /google      { token, note } the same, with a Google account in place of an email and a code
//   DELETE /names/NAME  (header authorization: Bearer ADMIN_KEY) takes someone off every board; off until that secret is set
//
// The checks are light on purpose: a score must be possible, and a name belongs to the browser that took it. Somebody
// determined can still post a false one, which is what DELETE is for.
import { BOARDS, tidy } from '../src/boards'
import { account } from './google'
import { address, type Mailer } from './mail'
import { Table, type Sql } from './table'

interface Env { BOARD: { idFromName(name: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }; ADMIN_KEY?: string; GOOGLE_CLIENT?: string }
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
  constructor(ctx: { storage: { sql: Sql } }, private env: Env, private mail: Mailer | null = null) { this.table = new Table(ctx.storage.sql) }

  private busy(request: Request) {
    const now = Math.floor(Date.now() / 60_000), who = request.headers.get('cf-connecting-ip') ?? '', cost = request.method === 'GET' ? 1 : request.url.endsWith('/mail') ? 30 : 4
    if (now !== this.minute) { this.minute = now; this.seen.clear() }
    const n = (this.seen.get(who) ?? 0) + cost; this.seen.set(who, n)
    return n > 120
  }

  /** What we keep of an address. */
  private async print(email: string) {
    const salt = this.table.salt([...crypto.getRandomValues(new Uint8Array(16))].join('.')), sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt} ${email}`))
    return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }

  async fetch(request: Request) {
    if (this.busy(request)) return say({ error: 'slow down' }, 429)
    const [, what, id = ''] = new URL(request.url).pathname.split('/')
    if (request.method === 'GET' && what === 'board' && Object.hasOwn(BOARDS, id)) {
      const given = request.headers.get('x-runner') ?? '', token = TOKEN.test(given) ? given : ''
      return say({ ...this.table.standing(id, token), mail: !!this.mail, google: this.env.GOOGLE_CLIENT ?? '', linked: this.table.linked(token) })
    }
    const text = request.method === 'POST' ? await request.text() : ''
    let b: { token?: unknown; name?: unknown; scores?: unknown; email?: unknown; code?: unknown; note?: unknown } | null = null
    try { if (text && text.length < 4096) b = JSON.parse(text) } catch { /* answered below */ }
    if (request.method === 'POST' && what === 'google' && this.env.GOOGLE_CLIENT) {
      const token = b?.token
      if (typeof token !== 'string' || !TOKEN.test(token)) return say({ error: 'bad request' }, 400)
      let id = ''; try { id = await account(b?.note, this.env.GOOGLE_CLIENT) } catch (e) { console.error(`${e}`); return say({ error: 'no answer from Google' }, 502) }
      if (!id) return say({ error: 'wrong' }, 403)
      const who = this.table.join(await this.print(`google ${id}`), token)
      return who ? say(who) : say({ error: 'nobody' }, 404)
    }
    if (request.method === 'POST' && this.mail && (what === 'mail' || what === 'code')) {
      const email = address(b?.email), token = b?.token
      if (!email) return say({ error: 'bad email' }, 400)
      const mail = await this.print(email)
      if (what === 'mail') { // the answer is the same whether we know the address or not
        const code = `${crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000}`.padStart(6, '0')
        if (!this.table.code(mail, code, Date.now())) return say({ error: 'wait' }, 429)
        try { await this.mail(email, code) } catch (e) { console.error(`${e}`); return say({ error: 'not sent' }, 502) }
        return say({ sent: true })
      }
      if (typeof token !== 'string' || !TOKEN.test(token)) return say({ error: 'bad request' }, 400)
      if (!this.table.check(mail, String(b?.code ?? '').replace(/\D/g, ''), Date.now())) return say({ error: 'wrong' }, 403)
      const who = this.table.join(mail, token)
      return who ? say(who) : say({ error: 'nobody' }, 404)
    }
    if (request.method === 'POST' && what === 'scores') {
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
