// The scores themselves. A browser is known by a random token it made up; the token owns one name, and keeps one best
// score on each board. Nothing else is kept about anyone.
import { beats, BOARDS, PLACES, type Row, type Standing } from '../src/boards'

export interface Sql { exec(query: string, ...args: (string | number)[]): { toArray(): Record<string, unknown>[] } }

export class Table {
  constructor(private sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS runners (token TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE)')
    // `sort` is the score turned so that less is better on every board
    sql.exec('CREATE TABLE IF NOT EXISTS scores (board TEXT NOT NULL, token TEXT NOT NULL, score INTEGER NOT NULL, sort INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, token))')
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

  /** Take someone off every board. */
  drop(name: string) {
    const who = this.sql.exec('SELECT token FROM runners WHERE key = ?', name.toLowerCase()).toArray()[0]
    if (!who) return false
    this.sql.exec('DELETE FROM scores WHERE token = ?', who.token as string); this.sql.exec('DELETE FROM runners WHERE token = ?', who.token as string)
    return true
  }
}
