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
type Answer = Runner | 'wrong' | 'nobody' | 'away'
async function who(path: string, body: Record<string, string>): Promise<Answer> {
  try {
    const r = await ask(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    return r.ok ? await r.json() as Runner : r.status === 403 ? 'wrong' : r.status === 404 ? 'nobody' : 'away'
  } catch { return 'away' }
}
/** The code that came: who the email says you are. */
export const useCode = (token: string, email: string, code: string) => who('/code', { token, email, code })
/** The same, from the note Google signs. */
export const useGoogle = (token: string, note: string) => who('/google', { token, note })

interface Google { accounts: { id: { initialize(o: object): void; renderButton(at: HTMLElement, o: object): void } } }
let script: Promise<Google> | null = null
/** Put Google's own button somewhere. Its script is only fetched once somebody asks for it. */
export async function googleButton(at: HTMLElement, client: string, got: (note: string) => void) {
  script ??= new Promise<Google>((yes, no) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => yes((window as unknown as { google: Google }).google); s.onerror = () => { script = null; s.remove(); no(new Error('no Google')) }
    document.head.append(s)
  })
  const { id } = (await script).accounts
  id.initialize({ client_id: client, callback: (r: { credential: string }) => got(r.credential) })
  id.renderButton(at, { theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'rectangular', width: Math.min(400, Math.max(200, at.clientWidth)) })
}
