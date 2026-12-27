// Sends a code through a Gmail account, over SMTP. Needs two secrets: GMAIL_USER, and GMAIL_APP_PASSWORD, an app
// password made for this alone. Without them there is no mail, and the game does not offer it.
export interface MailEnv { GMAIL_USER?: string; GMAIL_APP_PASSWORD?: string; /** host:port of a plain server, for trying it here */ MAIL_TEST?: string }
export interface Socket { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void> }
export type Connect = (to: { hostname: string; port: number }, how: { secureTransport: 'on' | 'off'; allowHalfOpen: boolean }) => Socket
export type Mailer = (to: string, code: string) => Promise<void>

/** An address, tidied, or nothing. Nothing gets through that could add a line or a second address to what we send. */
export function address(s: unknown) {
  const a = String(s ?? '').trim().toLowerCase()
  return a.length <= 120 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a) ? a : ''
}

export function mailer(env: MailEnv, connect: Connect): Mailer | null {
  const user = env.GMAIL_USER?.trim(), pass = env.GMAIL_APP_PASSWORD?.replace(/\s/g, '')
  if (!user || !pass) return null
  return async (to, code) => {
    const [host, port] = env.MAIL_TEST?.split(':') ?? ['smtp.gmail.com', '465']
    const socket = connect({ hostname: host, port: +port }, { secureTransport: env.MAIL_TEST ? 'off' : 'on', allowHalfOpen: false })
    const reader = socket.readable.getReader(), writer = socket.writable.getWriter(), text = new TextDecoder(), bytes = new TextEncoder()
    let had = ''
    const expect = async (ok: number) => {
      for (;;) {
        const end = had.match(/^(?:\d{3}-.*\r\n)*(\d{3})(?: .*)?\r\n/)
        if (end) { had = had.slice(end[0].length); if (+end[1] !== ok) throw new Error(`mail server said ${end[1]}, not ${ok}`); return }
        const { value, done } = await reader.read()
        if (done) throw new Error('mail server hung up')
        had += text.decode(value, { stream: true })
      }
    }
    const say = async (line: string, ok: number) => { await writer.write(bytes.encode(`${line}\r\n`)); await expect(ok) }
    const talk = async () => {
      await expect(220); await say('EHLO packet-loss', 250); await say(`AUTH PLAIN ${btoa(`\0${user}\0${pass}`)}`, 235)
      await say(`MAIL FROM:<${user}>`, 250); await say(`RCPT TO:<${to}>`, 250); await say('DATA', 354)
      await say([`From: Packet Loss <${user}>`, `To: <${to}>`, `Subject: ${code} is your Packet Loss code`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', '',
        `Your code is ${code}`, '', 'Type it into the game to use your name on this device. It works for ten minutes.', '', 'If you did not ask for it, ignore this: nothing happens without the code.', '.'].join('\r\n'), 250)
      await writer.write(bytes.encode('QUIT\r\n')).catch(() => {})
    }
    let late: ReturnType<typeof setTimeout> | undefined
    try { await Promise.race([talk(), new Promise((_, no) => { late = setTimeout(() => no(new Error('mail server took too long')), 12_000) })]) } finally { clearTimeout(late); socket.close().catch(() => {}) }
  }
}
