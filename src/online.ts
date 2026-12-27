// Talks to the leaderboard server (worker/). The game never waits for it: with no network, everything else is as it was.
import type { Standing } from './boards'

const HOST = (import.meta.env.VITE_BOARD as string | undefined) ?? 'https://packet-loss.snowu.workers.dev'
const ask = (path: string, init: RequestInit = {}) => fetch(HOST + path, { signal: AbortSignal.timeout(7000), ...init })

export const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** A board as it stands, or null if it cannot be had. */
export async function standing(board: string, token: string): Promise<Standing | null> {
  try { const r = await ask(`/board/${board}`, token ? { headers: { 'x-runner': token } } : {}); return r.ok ? await r.json() as Standing : null } catch { return null }
}
/** Put scores up under a name. */
export async function send(token: string, name: string, scores: Record<string, number>): Promise<'ok' | 'taken' | 'bad' | 'away'> {
  try {
    const r = await ask('/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, name, scores }) })
    return r.ok ? 'ok' : r.status === 409 ? 'taken' : r.status === 400 ? 'bad' : 'away'
  } catch { return 'away' }
}

/** Have a code sent to an email. */
export async function mailCode(email: string): Promise<'ok' | 'bad' | 'wait' | 'away'> {
  try {
    const r = await ask('/mail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(16_000) })
    return r.ok ? 'ok' : r.status === 400 ? 'bad' : r.status === 429 ? 'wait' : 'away'
  } catch { return 'away' }
}
export interface Runner { token: string; name: string; scores: Record<string, number> }
/** The code that came: who the email says you are. */
export async function useCode(token: string, email: string, code: string): Promise<Runner | 'wrong' | 'nobody' | 'away'> {
  try {
    const r = await ask('/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, email, code }) })
    return r.ok ? await r.json() as Runner : r.status === 403 ? 'wrong' : r.status === 404 ? 'nobody' : 'away'
  } catch { return 'away' }
}
