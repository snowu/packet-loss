// Where the eye sits, and how it moves with the body.
import * as THREE from 'three'
import { BODY, LAND } from '../sim/config'
import type { Player } from '../sim/player'

const mix = (a: number, b: number, k: number) => a + (b - a) * k

export class Eye {
  high = BODY.eye
  roll = 0
  dip = 0
  private dipV = 0
  fov = 0
  phase = 0
  private lastYaw = 0
  private lean = 0

  hit(v: number) { this.dipV -= v }

  update(p: Player, dt: number, cam: THREE.PerspectiveCamera, feet: THREE.Vector3, opt: { fov: number; motion: number }) {
    const m = opt.motion, k = (r: number) => 1 - Math.exp(-r * dt)
    const low = p.height < 1.2 || p.mode === 'slide'
    this.high = mix(this.high, low ? BODY.eyeLow : p.rollT > 0.12 ? 0.85 : BODY.eye, k(low ? 17 : 12))
    // a spring takes the landings
    this.dipV += (-this.dip * 190 - this.dipV * 19) * dt
    this.dip += this.dipV * dt
    const foot = p.mode === 'ground' && p.rollT <= 0 || p.mode === 'wall'
    this.phase += foot ? (p.speed * dt * Math.PI) / mix(1.0, 2.35, Math.min(1, p.speed / 10)) : 0
    const bob = foot ? Math.min(1, p.speed / 10) * m : 0
    let roll = 0
    if (p.mode === 'wall') roll = p.wall!.side * 0.21
    if (p.mode === 'slide') roll = -0.05
    if (p.mode === 'vault') roll = 0.075
    const turn = Math.atan2(Math.sin(p.yaw - this.lastYaw), Math.cos(p.yaw - this.lastYaw)) / Math.max(dt, 1e-3)
    this.lastYaw = p.yaw
    this.lean = mix(this.lean, Math.max(-0.045, Math.min(0.045, turn * 0.012 * Math.min(1, p.speed / 10))), k(7))
    this.roll = mix(this.roll, (roll + this.lean) * (0.35 + 0.65 * m), k(p.mode === 'vault' ? 16 : 9))
    cam.position.set(feet.x, feet.y + this.high + p.lag + this.dip * (0.4 + 0.6 * m) + (Math.abs(Math.sin(this.phase)) - 0.6) * 0.055 * bob, feet.z)
    const side = Math.cos(this.phase) * 0.022 * bob
    cam.position.x += Math.cos(p.yaw) * side; cam.position.z -= Math.sin(p.yaw) * side
    let tuck = 0
    if (p.rollT > 0) {
      const t = 1 - p.rollT / LAND.roll, e = t * t * (3 - 2 * t)
      tuck = m > 0.6 ? -Math.PI * 2 * e : -0.55 * Math.sin(Math.PI * t)
      cam.position.y -= Math.sin(Math.PI * t) * 0.35
    }
    cam.rotation.order = 'YXZ'
    cam.rotation.set(p.pitch + tuck + this.dip * 0.12 * m, p.yaw, this.roll + Math.cos(this.phase) * 0.0045 * bob)
    const fast = Math.max(0, Math.min(1, (Math.hypot(p.speed, Math.min(0, p.vel.y) * 0.5) - 6) / 8))
    this.fov = mix(this.fov || opt.fov, opt.fov + fast * 13, k(4))
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix() }
    cam.updateMatrixWorld()
  }
}
