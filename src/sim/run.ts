// One attempt at a level: gates, falls, the clock.
import { DT, RUN, TRACE } from './config'
import { Drone } from './drone'
import { Player, type Input } from './player'
import type { World } from './world'

export class Run {
  player: Player
  time = 0
  going = false // the clock starts when you do
  done = false
  gate = 0
  splits: number[] = []
  falls = 0
  tops = 0
  passed: number | null = null // gate reached on this step
  fell = false
  drones: Drone[] = []
  trace = 0 // how nearly they have you
  caught = false
  escapes = 0

  constructor(public world: World, public timed: boolean) {
    this.player = new Player(world)
    this.restart()
  }

  restart() {
    const s = this.world.start
    this.player.spawn(s.x, s.y, s.z, s.yaw)
    this.time = 0; this.gate = 0; this.splits = []; this.falls = 0; this.tops = 0
    this.going = this.done = false
    this.escapes = 0; this.release()
  }

  private release() { this.trace = 0; this.caught = false; this.drones = this.world.patrols.map((p) => new Drone(this.world, p)) }

  step(i: Input) {
    const p = this.player
    this.passed = null; this.fell = false
    p.step(i)
    if (!this.going && (p.speed > 0.5 || p.mode !== 'ground')) this.going = true
    if (this.going && !this.done) this.time += DT
    this.tops = Math.max(this.tops, p.speed)
    const g = this.world.gates[this.gate + 1]
    if (g && !this.done) {
      const c = Math.cos(g.yaw), s = Math.sin(g.yaw), f = (o: { x: number; z: number }) => -((o.x - g.x) * s + (o.z - g.z) * c)
      const across = Math.abs((p.pos.x - g.x) * c - (p.pos.z - g.z) * s)
      // where ways meet from different sides, a gate is a patch of roof; elsewhere it is a line
      const met = g.round ? p.grounded && Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < g.w / 2 : f(p.prev) < 0 && f(p.pos) >= 0 && across < g.w / 2 + 1
      if (met && p.pos.y > g.y - 1 && p.pos.y < g.y + 9) {
        this.gate++; this.passed = this.gate; this.splits.push(this.time)
        if (this.gate === this.world.gates.length - 1) this.done = true
      }
    }
    if (this.drones.length && !this.caught) this.hunt()
    if (p.pos.y < this.world.gates[this.gate].low) this.fell = true
  }

  private hunt() {
    let lit = false, after = false
    for (const d of this.drones) {
      d.step(this.player)
      if (d.mind !== 'patrol') after = true
      if (d.lit && (d.mind === 'chase' || d.mind === 'search')) lit = true
      if (d.events.includes('lost')) this.escapes++
    }
    // the faster you go, the worse the picture they get
    const quick = Math.max(0, Math.min(1, Math.hypot(this.player.speed, this.player.vel.y * 0.5) / RUN.top))
    this.trace = Math.max(0, Math.min(1, this.trace + (lit ? TRACE.still + (TRACE.sprint - TRACE.still) * quick : after ? -TRACE.drain : -TRACE.calm) * DT))
    if (this.trace >= 1) this.caught = true
  }

  /** Back to the last gate, already moving, with the clock still running. */
  respawn() {
    const g = this.world.gates[this.gate]
    this.falls++
    if (this.drones.length) { this.escapes = 0; this.release() } // a fall is no way out of a chase
    this.player.spawn(g.x, g.y, g.z, g.yaw, this.gate ? 6 : 0)
  }
}
