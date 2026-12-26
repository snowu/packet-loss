// One attempt at a level: gates, falls, the clock.
import { DT, GRAB, PACKET, RUN, TRACE } from './config'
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
  /** how it ended, where it can end */
  over: '' | 'fall' | 'swarm' | 'caught' | 'done' = ''
  passed: number | null = null // gate reached on this step
  fell = false
  drones: Drone[] = []
  trace = 0 // how nearly they have you
  caught = false
  escapes = 0
  protected seen = 1 // how fast the trace fills, as a share of the usual
  /** packets by number: on you, and safely handed in */
  bag: number[] = []
  home = 0 // the last drop-off visited
  took: number | null = null // these two are for this step only
  gave = 0
  protected spot: { x: number; y: number; z: number; yaw: number } | null = null // somewhere safe to come back to after a fall

  constructor(public world: World, public timed: boolean, public found = new Set<number>()) {
    this.player = new Player(world)
    this.restart()
  }

  restart() {
    const s = this.world.start
    this.player.spawn(s.x, s.y, s.z, s.yaw)
    this.time = 0; this.gate = 0; this.splits = []; this.falls = 0; this.tops = 0
    this.going = this.done = false
    this.escapes = 0; this.release()
    this.bag = []; this.home = 0; this.spot = null
  }

  protected get eyes() { return this.world.patrols.length }
  protected release() { this.trace = 0; this.caught = false; this.drones = Array.from({ length: this.eyes }, (_, i) => this.fresh(i)) }
  protected fresh(i: number) { return new Drone(this.world, this.world.patrols[i]) }

  step(i: Input) {
    const p = this.player
    this.passed = null; this.fell = false; this.took = null; this.gave = 0
    p.step(i)
    if (!this.going && (p.speed > 0.5 || p.mode !== 'ground')) this.going = true
    if (this.going && !this.done) this.time += DT
    this.tops = Math.max(this.tops, p.speed)
    const all = this.world.gates, far = this.world.climb ? all.length - 1 : this.gate + 1
    for (let n = far; n > this.gate && n < all.length && !this.done; n--) {
      const g = all[n]
      const c = Math.cos(g.yaw), s = Math.sin(g.yaw), f = (o: { x: number; z: number }) => -((o.x - g.x) * s + (o.z - g.z) * c)
      const across = Math.abs((p.pos.x - g.x) * c - (p.pos.z - g.z) * s)
      // where ways meet from different sides, a gate is a patch of roof; elsewhere it is a line
      const met = g.round ? p.grounded && Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < g.w / 2 : f(p.prev) < 0 && f(p.pos) >= 0 && across < g.w / 2 + 1
      if (met && p.pos.y > g.y - 1 && p.pos.y < g.y + 9) {
        while (this.gate < n) { this.gate++; this.splits.push(this.time) }
        this.passed = n
        if (this.gate === this.world.gates.length - 1) this.done = true
      }
    }
    if (this.world.homes.length && !this.caught) this.carry()
    if (this.drones.length && !this.caught) this.hunt()
    if (p.pos.y < this.world.gates[this.gate].low) this.fell = true
    else if (this.world.open && p.mode === 'air' && p.vel.y < -14 && !this.world.below({ ...p.pos, y: p.pos.y + GRAB.reach }, 30)) this.fell = true
  }

  protected carry() {
    const p = this.player, w = this.world
    this.rest()
    w.packets.forEach((k, n) => {
      if (this.took !== null || this.found.has(n) || this.bag.includes(n)) return
      const up = k.y - p.pos.y // reach out for it: hands, body or feet
      if (Math.hypot(k.x - p.pos.x, k.z - p.pos.z) < PACKET.reach && up > -1.6 && up < PACKET.up) { this.bag.push(n); this.took = n }
    })
    w.homes.forEach((h, n) => {
      if (Math.hypot(h.x - p.pos.x, h.z - p.pos.z) > h.r || Math.abs(h.y - p.pos.y) > 1.5) return
      this.home = n; this.gave = this.bag.length
      for (const k of this.bag.splice(0)) this.found.add(k)
    })
  }

  /** Remember the last safe footing. */
  protected rest() {
    const p = this.player, w = this.world
    if (p.mode === 'ground' && p.stunT <= 0) {
      const f = w.floor(p.pos.x, p.pos.z, p.pos.y + 0.2, 0.1), s = f?.solid
      // well in from the edge, so there is room to run up again
      if (s && s.look === 'tower' && w.outside(s, p.pos.x, p.pos.z) === 0) {
        const dx = p.pos.x - s.x, dz = p.pos.z - s.z, in_ = Math.min(s.hx - Math.abs(dx * s.c - dz * s.s), s.hz - Math.abs(dx * s.s + dz * s.c))
        if (in_ > 5) this.spot = { x: p.pos.x, y: f!.y, z: p.pos.z, yaw: p.yaw }
      }
    }
  }

  protected hunt() {
    let lit = false, after = false
    for (const d of this.drones) {
      d.step(this.player)
      if (d.mind !== 'patrol') after = true
      if (d.lit && (d.mind === 'chase' || d.mind === 'search')) lit = true
      if (d.events.includes('lost')) this.escapes++
    }
    // the faster you go, the worse the picture they get
    const quick = Math.max(0, Math.min(1, Math.hypot(this.player.speed, this.player.vel.y * 0.5) / RUN.top))
    this.trace = Math.max(0, Math.min(1, this.trace + (lit ? (TRACE.still + (TRACE.sprint - TRACE.still) * quick) * this.seen : after ? -TRACE.drain : -TRACE.calm) * DT))
    if (this.trace >= 1) this.caught = true
  }

  /** Back to the last gate, already moving, with the clock still running. */
  respawn() {
    const g = this.world.gates[this.gate]
    this.falls++
    if (this.world.homes.length) {
      const h = this.caught ? this.world.homes[this.home] : this.spot ?? this.world.homes[this.home]
      if (this.caught) { this.bag = []; this.escapes = 0; this.release() } else for (const d of this.drones) d.dazzle()
      this.player.spawn(h.x, h.y, h.z, h.yaw); return
    }
    if (this.drones.length) { this.escapes = 0; this.release() } // a fall is no way out of a chase
    this.player.spawn(g.x, g.y, g.z, g.yaw, this.gate ? 6 : 0)
  }
}
