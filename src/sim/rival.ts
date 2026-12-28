// Someone to chase: a runner who knows every cut. It either races you, or stays just ahead and shows you the way.
import { note, reading, type Doing } from './act'
import { Bot } from './bot'
import { DT, RACE, RIVAL } from './config'
import { Run } from './run'
import type { Roam } from './city'
import type { Race } from './race'
import type { V3, World } from './world'

/** A run, written down: a point every `RIVAL.every` seconds, what it was doing (see act.ts), and whether it could stand still there. */
export interface Trail { pts: V3[]; acts: number[]; rest: boolean[]; splits: number[]; time: number }

export function record(world: World): Trail {
  const run = new Run(world, true), bot = new Bot(world, world.short), p = run.player, t: Trail = { pts: [], acts: [], rest: [], splits: [], time: 0 }
  for (let f = 0, n = 0; f < 150 / DT && !run.done; f++) {
    if (f * DT >= n * RIVAL.every - 1e-9) { t.pts.push({ ...p.pos }); t.acts.push(note(p)); t.rest.push(p.mode === 'ground'); n++ }
    run.step(bot.step(p)); p.events.length = 0
    if (run.fell) { run.respawn(); bot.resume(p.pos.x, p.pos.z, p.pos.y) }
  }
  t.pts.push({ ...p.pos }); t.acts.push(note(p)); t.rest.push(true)
  t.splits = [...run.splits]; t.time = run.time
  return t
}

const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, (a.y - b.y) * 2, a.z - b.z) // a floor up is further than it looks

/** Somebody going through a run that was written down. */
export class Walker {
  /** how far through its run it is, in seconds, and how fast it is going through it */
  at = 0
  rate = 1
  constructor(readonly trail: Trail) {}

  /** What it is doing there. */
  doing(on = 0): Doing { return reading(this.trail.acts[Math.max(0, Math.min(this.trail.acts.length - 1, Math.floor((this.at + on) / RIVAL.every)))]) }

  /** Where it is, or will be `on` seconds from now. */
  where(on = 0): V3 {
    const P = this.trail.pts, k = Math.max(0, Math.min(P.length - 1, (this.at + on) / RIVAL.every)), i = Math.min(P.length - 2, Math.floor(k)), f = k - i, a = P[i], b = P[i + 1]
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }
  }
}

export class Rival extends Walker {
  private falls = 0
  private gate = 0
  private look = 0
  constructor(trail: Trail, readonly waits: boolean, run: Run) { super(trail); this.join(run) }

  /** Take it up from wherever they are. */
  private join(run: Run) {
    this.falls = run.falls; this.gate = run.gate
    this.at = this.waits ? this.nearest(run.player.pos).at + RIVAL.lead : run.time
  }

  private nearest(p: V3) {
    let at = 0, d = Infinity
    this.trail.pts.forEach((q, i) => { const e = apart(p, q); if (e < d) { d = e; at = i * RIVAL.every } })
    return { at, d }
  }

  step(run: Run) {
    if (!this.waits) { this.at = run.time; this.rate = run.going ? 1 : 0; return }
    if (run.falls !== this.falls) return this.join(run) // they fell: come back and show them again
    let d = apart(run.player.pos, this.where())
    if (run.gate !== this.gate || d > RIVAL.lost && ++this.look % 12 === 0) { // they went another way: be there when they come back to this one
      this.gate = run.gate
      const n = this.nearest(run.player.pos)
      if (n.d < RIVAL.near && n.at > this.at) { this.at = n.at + RIVAL.lead; d = apart(run.player.pos, this.where()) }
    }
    const i = Math.min(this.trail.rest.length - 1, Math.floor(this.at / RIVAL.every))
    // it can only hang back with its feet on the ground: in the middle of a move it finishes the move
    const leaving = d > RIVAL.hold && this.trail.rest.slice(i, i + 7).includes(false)
    const want = !run.going || leaving && this.trail.rest[i] ? 0 : !this.trail.rest[i] ? 1 : d < RIVAL.close ? 1.2 : Math.max(0, Math.min(1, (RIVAL.lost - d) / (RIVAL.lost - RIVAL.far)))
    this.rate = this.trail.rest[i] ? this.rate + (want - this.rate) * (1 - Math.exp(-9 * DT)) : Math.max(this.rate, 1)
    this.at = Math.min(this.trail.time, this.at + this.rate * DT)
  }
}

/** The one who runs the city's races with you: by the run that proved the race can be done, off as you leave the ring. */
export class Duel extends Walker {
  constructor(readonly race: Race) { super(race.trail); this.at = race.off; this.rate = 0 }
  /** What it needs, by your clock. */
  get time() { return this.trail.time - this.race.off }

  /** False once it is done here. */
  step(r: Roam) {
    if (r.race === this.race) { this.rate = r.running ? 1 : 0; this.at = this.race.off + (r.running ? r.clock : 0) } // stepping back into the ring calls it back too
    else { if (r.race) return false; this.rate = 1; this.at += DT } // it finishes what it began
    return this.at < (this.trail.pts.length - 1) * RIVAL.every + RIVAL.stays
  }

  /** It lines up beside you, and takes its own line within the first few steps. */
  override where(on = 0): V3 {
    const q = super.where(on), a = this.trail.pts[Math.round(this.race.off / RIVAL.every)], s = this.race.start, d = Math.hypot(a.x - s.x, a.z - s.z) || 1
    const k = Math.max(0, 1 - Math.hypot(q.x - a.x, q.z - a.z) / RACE.ring) * RIVAL.beside * this.race.side
    return { x: q.x - ((a.z - s.z) / d) * k, y: q.y, z: q.z + ((a.x - s.x) / d) * k }
  }
}
