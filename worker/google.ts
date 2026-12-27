// Checks what "Continue with Google" hands us: a signed note saying who somebody is, meant for this game and still fresh.
interface Key extends JsonWebKey { kid: string }
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs'
let keys: Key[] = [], until = 0

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const part = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s))) as Record<string, unknown>

async function key(kid: unknown, now: number) {
  if (now > until || !keys.some((k) => k.kid === kid)) { // Google changes them every so often
    const r = await fetch(CERTS)
    if (!r.ok) throw new Error(`Google's keys: ${r.status}`)
    keys = ((await r.json()) as { keys: Key[] }).keys; until = now + 3600_000
  }
  return keys.find((k) => k.kid === kid)
}

/** The id of the Google account, which never changes, or nothing if the note is not good. Throws if Google cannot be asked. */
export async function account(note: unknown, client: string, now = Date.now()): Promise<string> {
  const [head, body, sign, more] = String(note ?? '').split('.')
  if (!client || !sign || more !== undefined) return ''
  let h: Record<string, unknown>, b: Record<string, unknown>, s: Uint8Array<ArrayBuffer>
  try { h = part(head); b = part(body); s = bytes(sign) } catch { return '' }
  if (h?.alg !== 'RS256' || b?.aud !== client || (b.iss !== 'https://accounts.google.com' && b.iss !== 'accounts.google.com') || typeof b.exp !== 'number' || b.exp * 1000 < now || typeof b.sub !== 'string' || !b.sub) return ''
  const k = await key(h.kid, now)
  if (!k) return ''
  const pub = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pub, s, new TextEncoder().encode(`${head}.${body}`)) ? b.sub : ''
}
