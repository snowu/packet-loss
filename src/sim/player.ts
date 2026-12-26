// The runner. Pure rules: no three.js, no DOM, one fixed step at a time.
import { PLAIN } from './kit'
import { AIR, BODY, CLIMB, DT, FAN, GRAB, HOIST, LAND, PAD, RUN, SLIDE, VAULT, WALL, ZIP } from './config'
import type { Fan, Hit, Pad, Solid, V3, World, Zip } from './world'

export type Mode = 'ground' | 'air' | 'slide' | 'vault' | 'grab' | 'climb' | 'wall' | 'zip'
export interface Input {
  x: number // right
  y: number // ahead
  jump: boolean
  down: boolean
  jumpHit: boolean // pressed since the last step
  downHit: boolean
  /** pull the legs up in the air, and nothing else; `down` does it too */
  tuck?: boolean
  turnHit: boolean
}
export const idle = (): Input => ({ x: 0, y: 0, jump: false, down: false, jumpHit: false, downHit: false, turnHit: false })

export type Ev = { type: 'jump' | 'pad' | 'vault' | 'grab' | 'climb' | 'wall' | 'walljump' | 'slide' | 'land' | 'roll' | 'hard' | 'zip' | 'zipoff' | 'fan' | 'turn' | 'bonk'; n: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (t: number) => t * t * (3 - 2 * t)

export class Player {
  pos: V3 = { x: 0, y: 0, z: 0 }
  prev: V3 = { x: 0, y: 0, z: 0 }
  vel: V3 = { x: 0, y: 0, z: 0 }
  yaw = 0
  pitch = 0
  mode: Mode = 'ground'
  t = 0 // time in this mode
  height = BODY.height
  crouched = false
  /** legs pulled up in the air: they clear more, and land on more */
  tuck = false
  /** view height left over after the feet snapped somewhere; melts away */
  lag = 0
  events: Ev[] = []

  wall: { nx: number; nz: number; side: number; solid: Solid } | null = null
  rollT = 0
  stunT = 0
  slope = 0 // how steeply the floor drops the way we are going
  stride = 0
  clean = false // the last vault was well timed
  /** where the hands go on the thing being climbed */
  hold: V3 = { x: 0, y: 0, z: 0 }

  private jumpBuf = 0
  private downBuf = 0
  private coyote = 0
  private wallCoyote = 0
  private lockT = 0
  private lockId = -1
  private wallUses = 0
  /** going round a corner of the wall: the way it leads, and how many so far */
  private bend: { x: number; z: number; r: number } | null = null
  private bends = 0
  private climbed = false
  private sinceSlide = 9
  private airT = 0
  private jumped = false
  private turning = 0
  private hang = 0
  private skip: Solid | null = null
  private script = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, time: 1, speed: 0, dx: 0, dz: 0 }
  zip: Zip | null = null
  zipS = 0
  private blown = false
  private zipV = 0
  private zipLock = 0
  private zipOff: V3 = { x: 0, y: 0, z: 0 }

  /** in the part of a roll that cannot be cut short */
  private get rolling() { return this.rollT > LAND.roll - LAND.free }
  private cleanV = 0 // the speed a clean vault would leave you with
  private queued: '' | 'jump' | 'down' = ''
  private after: '' | 'down' = '' // what was waiting, on the step it is let go
  /** what they wear: see kit.ts */
  kit = PLAIN

  constructor(public world: World) {}

  get speed() { return Math.hypot(this.vel.x, this.vel.z) }
  get spinning() { return this.turning !== 0 }
  get grounded() { return this.mode === 'ground' || this.mode === 'slide' }

  spawn(x: number, y: number, z: number, yaw: number, speed = 0) {
    const w = this.world, k = this.kit
    Object.assign(this, new Player(w)); this.kit = k
    this.pos = { x, y, z }; this.prev = { x, y, z }
    this.yaw = yaw
    this.vel = { x: -Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed }
  }

  step(input: Input) {
    const i = input
    this.prev = { ...this.pos }
    this.t += DT
    // A press is never lost: in the middle of a vault, a pull-up or a roll it waits for the end of it. The last one pressed wins.
    const busy = this.mode === 'vault' || this.mode === 'grab' || this.rolling
    const late = this.mode === 'vault' && i.jumpHit && !this.clean && this.t <= VAULT.late
    if (late) this.cleaner()
    else if (busy && (i.jumpHit || i.downHit)) this.queued = i.jumpHit ? 'jump' : 'down'
    const next = busy ? '' : this.queued
    if (!busy) this.queued = ''
    this.after = next === 'down' ? 'down' : ''
    this.jumpBuf = late ? 0 : i.jumpHit || next === 'jump' ? AIR.buffer : this.jumpBuf - DT
    this.downBuf = i.downHit ? LAND.window : this.downBuf - DT
    this.coyote -= DT; this.wallCoyote -= DT; this.lockT -= DT; this.zipLock -= DT
    this.rollT = Math.max(0, this.rollT - DT); this.stunT = Math.max(0, this.stunT - DT)
    this.sinceSlide += DT
    this.lag *= Math.exp(-13 * DT)
    if (i.turnHit) this.quickTurn()
    if (this.turning) {
      const go = clamp(this.turning, -19 * DT, 19 * DT)
      this.yaw = wrap(this.yaw + go)
      this.turning = Math.abs(this.turning - go) < 1e-4 ? 0 : this.turning - go
    }
    switch (this.mode) {
      case 'ground': this.ground(i); break
      case 'slide': this.sliding(i); break
      case 'air': this.air(i); break
      case 'wall': this.wallRun(i); break
      case 'climb': this.climb(i); break
      case 'vault': this.vaulting(); break
      case 'grab': this.pullUp(); break
      case 'zip': this.zipping(i); break
    }
  }

  private say(type: Ev['type'], n = 1) { this.events.push({ type, n }) }
  private to(mode: Mode) { this.mode = mode; this.t = 0; this.tuck = false }

  private wish(i: Input) {
    const m = Math.min(1, Math.hypot(i.x, i.y))
    if (m < 0.08) return { x: 0, z: 0, m: 0 }
    const k = 1 / Math.hypot(i.x, i.y), s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    return { x: (i.x * c - i.y * s) * k, z: (-i.x * s - i.y * c) * k, m }
  }

  private setSpeed(v: number) {
    const s = this.speed
    if (s > 1e-6) { this.vel.x *= v / s; this.vel.z *= v / s }
  }

  /** Swing momentum round toward a heading without throwing it away. */
  private swing(wx: number, wz: number, rate: number) {
    const a = Math.atan2(this.vel.x, this.vel.z), d = wrap(Math.atan2(wx, wz) - a)
    const n = a + clamp(d, -rate * DT, rate * DT), s = this.speed
    this.vel.x = Math.sin(n) * s; this.vel.z = Math.cos(n) * s
    return Math.abs(d)
  }

  private quickTurn() {
    let by = Math.PI
    if (this.wall && (this.mode === 'wall' || this.mode === 'climb')) {
      by = wrap(Math.atan2(-this.wall.nx, -this.wall.nz) - this.yaw)
      if (this.mode === 'climb') { this.hang = CLIMB.hang; this.vel.y = 0 }
    }
    this.turning = by
    this.say('turn')
  }

  // ---- on foot ----

  private ground(i: Input) {
    const w = this.wish(i), v = this.vel, fan = this.world.draft(this.pos)
    if (fan && this.stand()) {
      v.y = FAN.start; this.rollT = 0; this.jumpBuf = 0; this.coyote = 0; this.jumped = false; this.climbed = false; this.wallUses = 0; this.lockId = -1; this.airT = 0
      this.to('air')
      return this.floating(i, fan)
    }
    // pressed a moment before a spring pad: wait for it
    if (this.jumpBuf > 0 && !this.onPad() && this.onPad(AIR.buffer)) this.jumpBuf = AIR.buffer
    else if (this.jumpBuf > 0 && !this.rolling && this.stand()) {
      if (this.tryVault(w, true)) return
      return this.jump(AIR.jump, i)
    }
    if ((i.downHit || this.after === 'down') && this.speed > 4 && !this.rolling) return this.startSlide()
    if (this.slope > 0.2 && this.speed > 3) return this.startSlide()
    if (i.down && this.rollT <= 0) this.duck()
    else if (this.crouched) this.stand()

    const sp = this.speed
    if (w.m) {
      const facing = -(w.x * Math.sin(this.yaw) + w.z * Math.cos(this.yaw))
      let cap = (RUN.side + (RUN.top - RUN.side) * clamp((facing - 0.3) / 0.4, 0, 1)) * w.m
      if (this.crouched) cap = 3.2
      if (this.stunT > 0) cap = Math.min(cap, 4.5)
      const along = sp > 0.5 ? (v.x * w.x + v.z * w.z) / sp : 1
      if (sp < 1 || along < 0.15) {
        // from a standstill, or turning back on yourself
        const dx = w.x * cap - v.x, dz = w.z * cap - v.z, d = Math.hypot(dx, dz), a = Math.min(d, 42 * DT)
        if (d > 1e-6) { v.x += (dx / d) * a; v.z += (dz / d) * a }
      } else {
        const off = this.swing(w.x, w.z, RUN.turn)
        let s = sp * (1 - RUN.scrub * Math.sin(Math.min(off, 1.5)) * DT)
        if (s < cap) s = Math.min(cap, s + (s < RUN.easy ? RUN.punch : RUN.build * (RUN.top - s) + 0.7) * DT)
        else s = Math.max(cap, s - (cap < RUN.top - 1 ? RUN.brake * 0.6 : RUN.spill * (s - cap) + 0.35) * DT)
        this.setSpeed(s)
      }
    } else this.setSpeed(Math.max(0, sp - RUN.brake * DT))

    if (w.m && this.tryVault(w, false)) return
    this.travel(w)
    this.stick()
    this.stride += this.speed * DT
  }

  private jump(up: number, i: Input) {
    const pad = this.onPad()
    this.jumpBuf = 0; this.coyote = 0; this.crouched = false
    this.vel.y = up
    if (pad) {
      this.vel.y = PAD.up
      this.setSpeed(Math.min(RUN.max, this.speed + PAD.boost))
    }
    this.jumped = !pad
    this.climbed = false; this.wallUses = 0; this.lockId = -1
    this.airT = 0
    this.to('air')
    this.say(pad ? 'pad' : 'jump')
    this.air(i)
  }

  /** The spring pad underfoot, or the one we will be on within `soon` seconds. */
  private onPad(soon = 0): Pad | undefined {
    if (soon) for (let t = soon / 4; t <= soon; t += soon / 4) { const p = this.padAt(this.pos.x + this.vel.x * t, this.pos.z + this.vel.z * t); if (p) return p }
    return soon ? undefined : this.padAt(this.pos.x, this.pos.z)
  }
  private padAt(x: number, z: number) {
    return this.world.pads.find((p) => {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
      return Math.abs(this.pos.y - p.y) < 0.6 && Math.abs(dx * c - dz * s) < p.w / 2 + 0.3 && Math.abs(dx * s + dz * c) < p.d / 2 + 0.3
    })
  }

  /** How far up the legs are pulled. */
  private get legs() { return this.tuck ? BODY.tuck : 0 }

  private duck() { this.crouched = true; this.height = BODY.low }
  private stand() {
    if (this.height === BODY.height) { this.crouched = false; return true }
    if (!this.world.clear(this.pos.x, this.pos.z, this.pos.y + BODY.step, this.pos.y + BODY.height, BODY.radius - 0.03)) return false
    this.height = BODY.height; this.crouched = false
    return true
  }

  private startSlide() {
    this.downBuf = 0
    if (this.sinceSlide > SLIDE.again) this.setSpeed(Math.min(RUN.top + 2.6, Math.max(this.speed, this.speed + SLIDE.boost)))
    this.height = BODY.low
    this.to('slide')
    this.say('slide')
  }

  private sliding(i: Input) {
    const w = this.wish(i)
    this.sinceSlide = 0
    if (this.jumpBuf > 0 && this.stand()) return this.jump(SLIDE.jump, i)
    if (w.m) this.swing(w.x, w.z, SLIDE.steer)
    let s = this.speed + this.slope * SLIDE.slope * DT
    if (this.slope < 0.05 && this.t > 0.22) s -= SLIDE.drag * DT
    const roofed = !this.world.clear(this.pos.x, this.pos.z, this.pos.y + BODY.step, this.pos.y + BODY.height, BODY.radius - 0.03)
    if (roofed) { // never get stuck under something, even from a dead stop
      s = Math.max(s, 5)
      if (this.speed < 0.5 && w.m) { this.vel.x = w.x; this.vel.z = w.z }
    }
    this.setSpeed(Math.min(s, RUN.max))
    if (!roofed && this.slope < 0.2 && ((!i.down && this.t > SLIDE.min) || s < 3)) {
      if (i.down) this.duck(); else this.stand()
      this.to('ground')
    }
    this.travel(w)
    this.stick()
  }

  /** Move flat, sliding along whatever is in the way. */
  private travel(w: { x: number; z: number; m: number }) {
    const v = this.vel, p = this.pos
    p.x += v.x * DT; p.z += v.z * DT
    const feet = p.y + (this.mode === 'wall' ? 0.05 : BODY.step) + this.legs
    for (let n = 0; n < 2; n++) {
      this.world.resolve(p, feet, p.y + this.height, BODY.radius, this.skip, (nx, nz) => {
        const into = -(v.x * nx + v.z * nz)
        if (into <= 0) return
        const s = this.speed
        v.x += nx * into; v.z += nz * into
        // a graze only bends your line; it does not cost speed
        if (into < s * 0.5) this.setSpeed(s * (1 - 0.02 * into / s))
        else if (into > 7 && this.grounded && w.m) this.say('bonk', into)
      })
    }
    if (this.skip && !this.world.near(this.skip, p.x, p.z, 1)) this.skip = null
  }

  /** Stay on the floor over steps and slopes, or run off the edge. */
  private stick() {
    const p = this.pos, f = this.world.floor(p.x, p.z, p.y + BODY.step, BODY.radius - 0.06)
    if (f && f.y > p.y - 0.4) {
      const by = f.y - p.y
      if (!f.solid.slope) this.lag -= by
      p.y = f.y
      this.vel.y = 0
      const s = this.speed
      this.slope = f.solid.slope && s > 0.1 ? -f.solid.slope * (this.vel.x * f.solid.s + this.vel.z * f.solid.c) / s : 0
      return
    }
    // running off a slope carries its angle into the air
    this.vel.y = this.slope < 0 ? Math.min(6, -this.slope * this.speed) : 0
    this.slope = 0
    this.coyote = AIR.coyote
    this.jumped = false; this.climbed = false; this.wallUses = 0; this.lockId = -1; this.airT = 0
    if (this.mode === 'slide' || this.crouched) { this.height = BODY.height; this.crouched = false }
    this.to('air')
  }

  // ---- in the air ----

  private air(i: Input) {
    const w = this.wish(i), v = this.vel, p = this.pos
    this.airT += DT
    const fan = this.world.draft(p)
    if (fan) return this.floating(i, fan)
    this.blown = false
    this.tuck = i.down || !!i.tuck
    if (this.jumpBuf > 0) {
      if (this.coyote > 0) return this.jump(AIR.jump, i)
      if (this.wallCoyote > 0 && this.wall) return this.wallJump()
    }
    // turned into the corner a moment late: still round it
    if (this.wallCoyote > 0.06 && this.wall?.side && w.m && i.y > 0.2 && this.round(w)) return
    if (w.m) {
      const s = this.speed
      v.x += w.x * AIR.steer * w.m * DT; v.z += w.z * AIR.steer * w.m * DT
      const most = Math.max(s, AIR.floor)
      if (this.speed > most) this.setSpeed(most)
    }
    v.y = Math.max(-AIR.terminal, v.y - (v.y > 0 ? (this.jumped && !i.jump ? AIR.cut : AIR.up) : AIR.down) * DT)
    if (this.tryZip()) return
    if (i.y > 0.2 && w.m && this.airT > 0.05) {
      if (this.tryVault(w, false) || this.tryGrab(w)) return
      if (this.tryWall(w)) return
      if (this.tryClimb(w, i)) return
    }
    this.travel(w)
    const from = p.y
    p.y += v.y * DT
    if (v.y > 0) {
      // ceilings
      for (const s of this.world.close(p.x, p.z)) {
        if (s.y >= from + this.height - 0.03 && s.y < p.y + this.height && this.world.near(s, p.x, p.z, BODY.radius) && this.world.outside(s, p.x, p.z) < BODY.radius - 0.04) {
          p.y = s.y - this.height; v.y = 0
        }
      }
      return
    }
    // a landing a little short of the edge still counts
    const f = this.world.floor(p.x, p.z, from + BODY.step + this.legs, BODY.radius - 0.02)
    if (f && f.y >= p.y + this.legs) this.land(f.y, f.solid, i)
  }

  private land(y: number, on: Solid, i: Input) {
    const tucked = this.tuck, fall = Math.sqrt(Math.max(0, this.vel.y ** 2 - 2 * AIR.down * this.legs)) // tucked legs come down later, not harder
    this.lag += this.pos.y - y
    this.pos.y = y
    this.vel.y = 0
    this.wall = null
    const s = this.speed
    this.slope = on.slope && s > 0.1 ? -on.slope * (this.vel.x * on.s + this.vel.z * on.c) / s : 0
    this.to('ground')
    if (this.slope > 0.2) { // a downhill landing is a soft one
      this.say('land', fall)
      this.startSlide()
    } else if (fall > this.kit.hard) {
      if (this.downBuf > 0) {
        this.downBuf = 0
        this.rollT = LAND.roll
        this.setSpeed(Math.max(s, s > 2 ? 7 : s))
        this.say('roll', fall)
      } else {
        this.stunT = LAND.stun
        this.setSpeed(s * LAND.keep)
        this.say('hard', fall)
      }
    } else {
      this.say('land', fall)
      if ((this.downBuf > 0 || (tucked && i.down)) && s > 4) this.startSlide()
    }
  }

  // ---- getting over things ----

  private inTheWay(w: { x: number; z: number }, max: number, y: number): Hit[] {
    const s = this.speed
    // look the way we are moving when moving, else the way we steer
    const dx = s > 2 ? this.vel.x / s : w.x, dz = s > 2 ? this.vel.z / s : w.z
    return this.world.cast(this.pos.x, this.pos.z, dx, dz, max, y).filter((h) => -(h.nx * w.x + h.nz * w.z) > 0.45)
  }

  private tryVault(w: { x: number; z: number; m: number }, pressed: boolean) {
    if (!w.m) return false
    const s = this.speed, p = this.pos, air = this.mode === 'air'
    // still rising, we may clear it outright, so wait until we would touch
    const reach = BODY.radius + (air && this.vel.y > 3.5 ? 0.05 + s * DT : 0.12 + s * (pressed ? VAULT.timed : VAULT.lead * (air ? 0.6 : 1)))
    for (const h of this.inTheWay(w, reach, p.y + BODY.step + this.legs + 0.02)) {
      const dx = -h.nx, dz = -h.nz
      const ex = p.x + (s > 2 ? this.vel.x / s : dx) * (h.t + 0.2), ez = p.z + (s > 2 ? this.vel.z / s : dz) * (h.t + 0.2)
      const top = this.world.topAt(h.solid, ex, ez), rel = top - p.y
      if (rel < BODY.step + this.legs || rel > VAULT.max || h.solid.slope) continue
      if (!this.world.clear(ex, ez, top + 0.02, top + BODY.height - 0.1, BODY.radius * 0.6, h.solid)) continue
      this.cleanV = Math.max(4.8, Math.min(Math.max(s, RUN.top + 1.6), s + VAULT.cleanBoost))
      const speed = pressed ? this.cleanV : Math.max(4.8, air ? s * 0.97 : s * VAULT.lazyKeep)
      this.clean = pressed
      const dist = h.t + 0.1
      const ux = s > 2 ? this.vel.x / s : dx, uz = s > 2 ? this.vel.z / s : dz
      this.script = { x0: p.x, y0: p.y, z0: p.z, x1: p.x + ux * dist, y1: top, z1: p.z + uz * dist, time: Math.max(dist / Math.max(s, 5), 0.17 * rel), speed, dx: ux, dz: uz }
      this.jumpBuf = 0
      this.hold = { x: p.x + ux * (h.t + 0.1), y: top, z: p.z + uz * (h.t + 0.1) }
      this.skip = h.solid
      this.height = BODY.height; this.crouched = false
      this.to('vault')
      this.say('vault', pressed ? 2 : 1)
      return true
    }
    return false
  }

  /** Pressed a moment after it began: still a clean one. */
  private cleaner() { this.clean = true; this.script.speed = this.cleanV; this.say('vault', 3) } // 3: heard as well timed, without a second vault

  private vaulting() {
    const s = this.script, k = Math.min(1, this.t / s.time), p = this.pos
    p.x = s.x0 + (s.x1 - s.x0) * k
    p.z = s.z0 + (s.z1 - s.z0) * k
    p.y = s.y0 + (s.y1 - s.y0) * Math.sin((k * Math.PI) / 2)
    this.vel = { x: s.dx * s.speed, y: 0, z: s.dz * s.speed }
    if (k < 1) return
    this.skip = null
    this.slope = 0
    this.to('ground')
  }

  private tryGrab(w: { x: number; z: number; m: number }) {
    const p = this.pos
    if (this.vel.y < -20) return false
    for (const h of this.inTheWay(w, BODY.radius + (this.vel.y > 5.5 ? 0.05 : GRAB.near) + this.speed * 0.03, p.y + BODY.step + 0.02)) {
      const x = p.x - h.nx * (h.t + 0.45), z = p.z - h.nz * (h.t + 0.45)
      const top = this.world.topAt(h.solid, x, z), rel = top - p.y
      if (rel <= VAULT.max || rel > GRAB.reach || h.solid.slope) continue
      if (!this.world.clear(x, z, top + 0.02, top + BODY.height - 0.1, BODY.radius * 0.8, h.solid)) continue
      const s = this.speed
      this.script = { x0: p.x, y0: p.y, z0: p.z, x1: x, y1: top, z1: z, time: 0.16 + 0.12 * rel, speed: Math.max(GRAB.min, s * GRAB.keep), dx: -h.nx, dz: -h.nz }
      // leave facing where you steer, not square to the wall
      if (w.x * -h.nx + w.z * -h.nz > 0.5) { this.script.dx = w.x; this.script.dz = w.z }
      this.wall = { nx: h.nx, nz: h.nz, side: 0, solid: h.solid }
      this.hold = { x: p.x - h.nx * (h.t + 0.05), y: top, z: p.z - h.nz * (h.t + 0.05) }
      this.to('grab')
      this.say('grab')
      return true
    }
    return false
  }

  private pullUp() {
    const s = this.script, k = Math.min(1, this.t / s.time), p = this.pos
    const up = Math.min(1, k / 0.75), on = ease(clamp((k - 0.4) / 0.6, 0, 1))
    p.y = s.y0 + (s.y1 - s.y0) * Math.sin((up * Math.PI) / 2)
    p.x = s.x0 + (s.x1 - s.x0) * on; p.z = s.z0 + (s.z1 - s.z0) * on
    this.vel = { x: s.dx * s.speed * on, y: 0, z: s.dz * s.speed * on }
    if (k < 1) return
    this.wall = null
    this.to('ground')
  }

  // ---- walls ----

  private tryWall(w: { x: number; z: number }) {
    const s = this.speed, v = this.vel, p = this.pos
    if (s < WALL.minSpeed || v.y < -13) return false
    const ux = v.x / s, uz = v.z / s
    let best: { h: Hit; side: number; d: number } | null = null
    for (const side of [1, -1]) for (const ahead of [0, 0.8]) {
      // right of (ux, uz) is (-uz, ux)
      const k = 1 / Math.hypot(1, ahead), dx = (-uz * side + ux * ahead) * k, dz = (ux * side + uz * ahead) * k
      const h = this.world.cast(p.x, p.z, dx, dz, (BODY.radius + WALL.reach) * (ahead ? 1.3 : 1), p.y + 0.35, p.y + 1.3)[0]
      if (!h) continue
      // posts and corners are not walls: there must be a stride or two of it
      const b = h.solid, along = Math.abs(h.nz * b.c - h.nx * -b.s) * b.hx + Math.abs(-h.nx * b.c + h.nz * b.s) * b.hz
      if (along < 1) continue
      const d = -(dx * h.nx + dz * h.nz) * h.t
      // it must already be beside us, or we would lose it again at once
      if (ahead && !this.world.cast(p.x, p.z, -h.nx, -h.nz, BODY.radius + WALL.reach + 0.1, p.y + 0.35, p.y + 1.3).some((o) => o.solid === h.solid)) continue
      if (d < BODY.radius + WALL.reach && (!best || d < best.d)) best = { h, side, d }
    }
    if (!best) return false
    const { h, side } = best
    const into = -(ux * h.nx + uz * h.nz)
    if (into > 0.82 || into < -0.05 || (into < 0.06 && -(w.x * h.nx + w.z * h.nz) < 0.12)) return false
    if (this.lockT > 0 && this.sameWall(h)) return false
    if (this.sameWall(h)) { if (this.wallUses > 1) return false } else this.wallUses = 0
    this.wallUses++
    this.bend = null; this.bends = 0
    let tx = ux + h.nx * into, tz = uz + h.nz * into
    const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl
    const sp = Math.max(s, 7)
    v.x = tx * sp; v.z = tz * sp
    v.y = clamp(Math.max(v.y * 0.55, WALL.lift / this.wallUses + Math.min(0, v.y) * 0.12), 0.6, 4)
    this.wall = { nx: h.nx, nz: h.nz, side, solid: h.solid }
    this.lockId = h.solid.id
    this.climbed = false
    this.to('wall')
    this.say('wall')
    return true
  }

  private sameWall(h: Hit) {
    return this.lockId === h.solid.id && !!this.wall && this.wall.nx * h.nx + this.wall.nz * h.nz > 0.9
  }

  private wallRun(i: Input) {
    const w = this.wall!, v = this.vel, p = this.pos
    if (this.jumpBuf > 0) return this.wallJump()
    if (this.bend) { // carried round, at the same speed
      const b = this.bend
      if (this.swing(b.x, b.z, this.speed / b.r) < 0.03) this.bend = null
    }
    const s = this.speed, tx = v.x / s, tz = v.z / s
    v.y -= WALL.gravity * this.kit.sink * DT
    if (s < WALL.speed) this.setSpeed(Math.min(WALL.speed, s + 2.5 * DT))
    this.stride += s * DT
    const h = this.world.cast(p.x, p.z, -w.nx, -w.nz, BODY.radius + 0.9, p.y + 0.3)[0]
    const lost = !this.bend && (!h || h.nx * w.nx + h.nz * w.nz < 0.9)
    if (!lost && h && !this.bend) { // ease in to an arm's length
      const by = (h.t - (BODY.radius + 0.12)) * (1 - Math.exp(-14 * DT))
      p.x -= w.nx * by; p.z -= w.nz * by
      w.solid = h.solid
    }
    const wish = this.wish(i)
    if (!this.bend && wish.m && i.y > 0.2 && !i.downHit && this.round(wish, !lost)) return
    const away = wish.m === 0 || i.y < 0.2 || (wish.x * w.nx + wish.z * w.nz > 0.8 && !this.turning && this.t > 0.2 && Math.abs(i.x) > 0.5)
    if (lost || away || i.downHit || this.t > this.kit.wall) {
      this.wallCoyote = i.downHit ? 0 : WALL.coyote
      this.lockT = WALL.lock
      this.jumped = false
      this.airT = 0
      this.to('air')
      return this.air(i)
    }
    // a wall square ahead: up it or over it
    const front = !this.bend && this.world.cast(p.x, p.z, tx, tz, BODY.radius + 0.2, p.y + 0.5)[0]
    if (front) {
      this.lockT = WALL.lock; this.airT = 1
      this.to('air')
      return this.air(i)
    }
    this.travel(wish)
    const from = p.y
    p.y += v.y * DT
    if (v.y < 0) {
      const f = this.world.floor(p.x, p.z, from + 0.1, BODY.radius - 0.1)
      if (f && f.y >= p.y) this.land(f.y, f.solid, i)
    }
  }

  /** Where the wall turns a corner, and you turn into it, run on round. `on`: still beside the wall, so only a wall ahead counts. */
  private round(wish: { x: number; z: number }, on = false) {
    const w = this.wall!, v = this.vel, p = this.pos, s = this.speed
    if (this.bends >= WALL.bends || s < WALL.minSpeed) return false
    const k = v.x * w.nx + v.z * w.nz, lx = v.x - w.nx * k, lz = v.z - w.nz * k, l = Math.hypot(lx, lz) || 1, tx = lx / l, tz = lz / l
    let to: { x: number; z: number }, hit: Hit | undefined
    if (on) { // one ahead: turn away along it
      to = { x: w.nx, z: w.nz }
      if (wish.x * to.x + wish.z * to.z < WALL.steer) return false
      const see = (side: number) => this.world.cast(p.x + to.x * side, p.z + to.z * side, tx, tz, BODY.radius + WALL.bend, p.y + 0.35, p.y + 1.3).find((h) => h.nx * tx + h.nz * tz < -0.9)
      hit = see(0)
      if (!hit || !see(WALL.face)) return false
    } else { // the wall has ended: is there a side to it?
      to = { x: -w.nx, z: -w.nz }
      if (wish.x * to.x + wish.z * to.z < WALL.steer) return false
      const see = (deep: number) => this.world.cast(p.x + to.x * deep + tx * 0.3, p.z + to.z * deep + tz * 0.3, -tx, -tz, 2, p.y + 0.35, p.y + 1.3).find((h) => h.nx * tx + h.nz * tz > 0.9)
      hit = see(0.9)
      if (!hit || !see(WALL.face)) return false
    }
    this.bends++
    this.bend = { ...to, r: on ? clamp(hit.t - BODY.radius - 0.04, 0.3, WALL.bend) : WALL.bend } // as wide as there is room for
    this.wall = { nx: hit.nx, nz: hit.nz, side: w.side, solid: hit.solid }
    this.lockId = hit.solid.id
    v.y = Math.max(v.y, WALL.lift2)
    if (this.mode !== 'wall') this.to('wall')
    this.t = Math.min(this.t, this.kit.wall - WALL.again)
    this.say('wall')
    return true
  }

  private wallJump() {
    const w = this.wall!, v = this.vel, s = Math.max(this.speed, 7.5)
    const yaw = this.yaw + this.turning // a kick in the middle of a turn goes where the turn is going
    const lx = -Math.sin(yaw), lz = -Math.cos(yaw), out = lx * w.nx + lz * w.nz
    let dx: number, dz: number
    if (this.mode === 'climb') {
      // off a climb you go where you look, or straight back
      if (out > 0.1) { dx = lx; dz = lz } else { dx = w.nx; dz = w.nz }
      v.x = dx * CLIMB.off; v.z = dz * CLIMB.off; v.y = CLIMB.up
    } else {
      const m = Math.hypot(v.x, v.z) || 1
      dx = (v.x / m) * s + w.nx * WALL.off; dz = (v.z / m) * s + w.nz * WALL.off
      if (out > 0.15) { // looking off the wall aims the jump
        const k = clamp(out * 1.6, 0, 1)
        dx += (lx * s * 1.1 - dx) * k; dz += (lz * s * 1.1 - dz) * k
        const o = dx * w.nx + dz * w.nz
        if (o < 3.5) { dx += w.nx * (3.5 - o); dz += w.nz * (3.5 - o) }
      }
      const l = Math.hypot(dx, dz), keep = Math.min(RUN.max, Math.max(s + 0.4, Math.min(l, s + 0.9)))
      v.x = (dx / l) * keep; v.z = (dz / l) * keep; v.y = WALL.up
    }
    this.jumpBuf = 0; this.wallCoyote = 0
    this.bend = null
    this.lockT = WALL.lock; this.lockId = w.solid.id
    this.jumped = true; this.climbed = false; this.airT = 0
    this.to('air')
    this.say('walljump')
  }

  private tryClimb(w: { x: number; z: number }, i: Input) {
    if (this.climbed || !i.jump || this.vel.y < -6 || this.vel.y > 5.5) return false
    const p = this.pos, h = this.world.cast(p.x, p.z, w.x, w.z, BODY.radius + 0.25, p.y + 0.4, p.y + 1.6)[0]
    if (!h || -(h.nx * w.x + h.nz * w.z) < 0.7) return false
    this.climbed = true
    this.wall = { nx: h.nx, nz: h.nz, side: 0, solid: h.solid }
    this.lockId = h.solid.id
    this.vel = { x: 0, y: CLIMB.speed, z: 0 }
    this.hang = 0
    this.to('climb')
    this.say('climb')
    return true
  }

  private climb(i: Input) {
    const w = this.wall!, v = this.vel, p = this.pos
    if (this.jumpBuf > 0) return this.wallJump()
    if (this.hang > 0) { this.hang -= DT; v.y = 0 } else v.y -= CLIMB.gravity * DT
    this.stride += Math.max(0, v.y) * DT
    v.x = v.z = 0
    const toward = { x: -w.nx, z: -w.nz, m: 1 }
    if (!this.turning && this.hang <= 0 && i.y > 0.2 && v.y < 5.5 && this.tryGrab(toward)) return
    const h = this.world.cast(p.x, p.z, -w.nx, -w.nz, BODY.radius + 0.5, p.y + 0.3)[0]
    if (!h || v.y < -1.5 || i.downHit || (i.y < 0.1 && this.hang <= 0 && this.t > 0.15)) {
      this.wallCoyote = WALL.coyote; this.jumped = false
      this.to('air')
      return
    }
    const head = this.world.solids.find((s) => s.y > p.y + 1 && s.y < p.y + this.height + v.y * DT && this.world.outside(s, p.x, p.z) < BODY.radius - 0.04)
    if (head) v.y = Math.min(0, v.y)
    p.y += v.y * DT
  }

  // ---- cables ----

  /** In the air of a fan: carried up, slow to drift, until you are over the lip of whatever it blows up along. */
  private floating(i: Input, f: Fan) {
    const w = this.wish(i), v = this.vel, p = this.pos, k = 1 - Math.exp(-FAN.hold * DT)
    if (!this.blown) this.say('fan')
    this.blown = true; this.tuck = false; this.climbed = false; this.wall = null
    const fast = p.y > f.top - FAN.lip ? FAN.out : FAN.drift, up = Math.min(FAN.up, Math.sqrt(2 * AIR.up * Math.max(0, f.top - p.y)))
    v.x += (w.x * w.m * fast - v.x) * k; v.z += (w.z * w.m * fast - v.z) * k
    v.y += clamp(up - v.y, -FAN.lift * DT, FAN.lift * DT)
    this.travel(w)
    p.y += v.y * DT
  }

  private tryZip() {
    if (this.zipLock > 0) return false
    const p = this.pos, hy = p.y + ZIP.hand
    for (const z of this.world.zips) {
      const s = clamp((p.x - z.a.x) * z.dir.x + (hy - z.a.y) * z.dir.y + (p.z - z.a.z) * z.dir.z, 0, z.len)
      if (s > z.len - 2.5) continue
      const cx = z.a.x + z.dir.x * s, cy = z.a.y + z.dir.y * s, cz = z.a.z + z.dir.z * s
      if (Math.hypot(p.x - cx, hy - cy, p.z - cz) > (z.dir.y > HOIST.steep ? HOIST.catch : ZIP.catch)) continue
      this.zip = z; this.zipS = s
      this.zipV = Math.max(ZIP.min, this.vel.x * z.dir.x + this.vel.y * z.dir.y + this.vel.z * z.dir.z)
      this.zipOff = { x: p.x - cx, y: hy - cy, z: p.z - cz }
      this.climbed = false; this.wall = null; this.lockId = -1
      this.to('zip')
      this.say('zip')
      return true
    }
    return false
  }

  private zipping(i: Input) {
    const z = this.zip!, p = this.pos, k = Math.exp(-12 * DT)
    this.zipV = z.dir.y > HOIST.steep ? this.zipV + clamp(HOIST.speed - this.zipV, -HOIST.pull * DT, HOIST.pull * DT) : Math.min(ZIP.top, this.zipV + ZIP.accel * (0.35 - z.dir.y) * DT)
    this.zipS += this.zipV * DT
    const o = this.zipOff
    o.x *= k; o.y *= k; o.z *= k
    p.x = z.a.x + z.dir.x * this.zipS + o.x
    p.y = z.a.y + z.dir.y * this.zipS + o.y - ZIP.hand
    p.z = z.a.z + z.dir.z * this.zipS + o.z
    this.vel = { x: z.dir.x * this.zipV, y: z.dir.y * this.zipV, z: z.dir.z * this.zipV }
    if (this.jumpBuf <= 0 && !i.downHit && this.zipS < z.len - 1) return
    this.setSpeed(Math.min(this.speed, RUN.max))
    this.vel.y = this.jumpBuf > 0 ? ZIP.up : i.downHit ? this.vel.y : 2.2
    if (i.downHit) this.downBuf = 0
    this.jumpBuf = 0
    this.zipLock = 0.6
    this.zip = null
    this.jumped = false; this.airT = 0
    this.to('air')
    this.say('zipoff')
  }
}
