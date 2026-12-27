// Where Cloudflare comes in: the server (server.ts), with a way to send mail (mail.ts).
import { connect } from 'cloudflare:sockets'
import { mailer, type MailEnv } from './mail'
import server, { Leaderboard as Board } from './server'

export default server
export class Leaderboard extends Board {
  constructor(ctx: ConstructorParameters<typeof Board>[0], env: ConstructorParameters<typeof Board>[1] & MailEnv) { super(ctx, env, mailer(env, connect)) }
}
