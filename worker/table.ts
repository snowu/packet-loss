// The scores themselves. A browser is known by a random token it made up; the token owns one name, and keeps one best
// score on each board. If its owner gave an email or a Google account, a fingerprint of that is kept too, never the
// thing itself, so that the same one brings the name back on another device.
import { beats, BOARDS, PLACES, type Row, type Standing } from '../src/boards'

export interface Sql { exec(query: string, ...args: (string | number)[]): { toArray(): Record<string, unknown>[] } }

const MINUTE = 60_000
/** The most we send in a day: under what Gmail allows, with room for whatever else that account sends. */
const MAILS = 200

export class Table {
  constructor(private sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS runners (token TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE)')
    // `sort` is the score turned so that less is better on every board
    sql.exec('CREATE TABLE IF NOT EXISTS scores (board TEXT NOT NULL, token TEXT NOT NULL, score INTEGER NOT NULL, sort INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, token))')
    sql.exec('CREATE TABLE IF NOT EXISTS links (who TEXT PRIMARY KEY, token TEXT NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS codes (mail TEXT PRIMARY KEY, code TEXT NOT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL, day INTEGER NOT NULL, sent INTEGER NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS salt (salt TEXT NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS ranking ON scores (board, sort, at)')
  }

  /** Whoever had a score first stands above whoever matches it. */
  standing(board: string, token = ''): Standing {
    const top = this.sql.exec('SELECT name, score FROM scores JOIN runners USING (token) WHERE board = ? ORDER BY sort, at LIMIT ?', board, PLACES).toArray()
    const total = this.sql.exec('SELECT COUNT(*) AS n FROM scores WHERE board = ?', board).toArray()[0].n as number
    const me = token ? this.sql.exec(`SELECT name, score, 1 + (SELECT COUNT(*) FROM scores o WHERE o.board = s.board AND (o.sort < s.sort OR (o.sort = s.sort AND o.at < s.at))) AS rank
      FROM scores s JOIN runners USING (token) WHERE board = ? AND token = ?`, board, token).toArray()[0] : undefined
    return { total, top: top.map((r, i) => ({ rank: i + 1, ...r }) as Row), me: (me as unknown as Row) ?? null }
  }

  /** Take or change a name. False if it is someone else's. */
  name(token: string, name: string) {
    const key = name.toLowerCase(), who = this.sql.exec('SELECT token FROM runners WHERE key = ?', key).toArray()[0]
    if (who && who.token !== token) return false
    this.sql.exec('INSERT INTO runners (token, name, key) VALUES (?, ?, ?) ON CONFLICT (token) DO UPDATE SET name = excluded.name, key = excluded.key', token, name, key)
    return true
  }

  /** Keep a score if it is possible at all, and better than what was there. False if it is not a score. */
  put(board: string, token: string, score: unknown, at: number) {
    const b = Object.hasOwn(BOARDS, board) ? BOARDS[board] : null
    if (!b || typeof score !== 'number' || !Number.isInteger(score) || score < b.min || score > b.max) return false
    const old = this.sql.exec('SELECT score FROM scores WHERE board = ? AND token = ?', board, token).toArray()[0]
    if (!old || beats(board, score, old.score as number)) this.sql.exec('INSERT OR REPLACE INTO scores (board, token, score, sort, at) VALUES (?, ?, ?, ?, ?)', board, token, score, b.low ? score : -score, at)
    return true
  }

  /** Mixed into the fingerprints, so that they are of no use beside another list of addresses. */
  salt(fresh: string) {
    this.sql.exec('INSERT INTO salt (salt) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM salt)', fresh)
    return this.sql.exec('SELECT salt FROM salt').toArray()[0].salt as string
  }

  linked(token: string) { return !!token && this.sql.exec('SELECT 1 FROM links WHERE token = ?', token).toArray().length > 0 }

  /** Note a code to be sent. False if this address had one in the last minute and has not used it, or five today, or everyone together too many. */
  code(mail: string, code: string, at: number) {
    const day = Math.floor(at / 86400_000), old = this.sql.exec('SELECT code, at, day, sent FROM codes WHERE mail = ?', mail).toArray()[0], sent = old?.day === day ? old.sent as number : 0
    const all = this.sql.exec('SELECT COALESCE(SUM(sent), 0) AS n FROM codes WHERE day = ?', day).toArray()[0].n as number
    if ((old?.code && at - (old.at as number) < MINUTE) || sent >= 5 || all >= MAILS) return false
    this.sql.exec('DELETE FROM codes WHERE day < ?', day - 1)
    this.sql.exec('INSERT OR REPLACE INTO codes (mail, code, at, tries, day, sent) VALUES (?, ?, ?, 0, ?, ?)', mail, code, at, day, sent + 1)
    return true
  }

  /** Whether this is the code: once, within ten minutes, in five tries. */
  check(mail: string, code: string, at: number) {
    const c = this.sql.exec('SELECT code, at, tries FROM codes WHERE mail = ?', mail).toArray()[0]
    if (!c || !c.code || at - (c.at as number) > 10 * MINUTE || (c.tries as number) >= 5) return false
    const right = c.code === code
    this.sql.exec('UPDATE codes SET tries = tries + 1, code = ? WHERE mail = ?', right ? '' : c.code as string, mail)
    return right
  }

  /** The email or Google account is theirs. If we know it, that is who this browser is from now on, and what it scored goes along; if not, it is tied to this browser, which may pick its name later. */
  join(who: string, token: string) {
    const named = (t: string) => this.sql.exec('SELECT name FROM runners WHERE token = ?', t).toArray()[0]?.name as string | undefined
    let me = this.sql.exec('SELECT token FROM links WHERE who = ?', who).toArray()[0]?.token as string | undefined
    if (!me || (me !== token && !named(me) && named(token))) { this.sql.exec('INSERT OR REPLACE INTO links (who, token) VALUES (?, ?)', who, token); me = token } // new, or signed in once and never named
    else if (me !== token) {
      for (const s of this.sql.exec('SELECT board, score, at FROM scores WHERE token = ?', token).toArray()) this.put(s.board as string, me, s.score, s.at as number)
      if (named(me)) this.forget(token)
    }
    return { token: me, name: named(me) ?? '', scores: Object.fromEntries(this.sql.exec('SELECT board, score FROM scores WHERE token = ?', me).toArray().map((s) => [s.board, s.score])) as Record<string, number> }
  }

  private forget(token: string) { for (const t of ['scores', 'links', 'runners']) this.sql.exec(`DELETE FROM ${t} WHERE token = ?`, token) }

  /** Take someone off every board. */
  drop(name: string) {
    const who = this.sql.exec('SELECT token FROM runners WHERE key = ?', name.toLowerCase()).toArray()[0]
    if (!who) return false
    this.forget(who.token as string)
    return true
  }
}
