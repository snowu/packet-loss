// Runs the course by its route nodes. The title screen shows it, and the tests use it
// to prove that every jump can be made by the same rules the player has.
import { DT } from './config'
import { idle, wrap, type Input, type Player } from './player'
import type { World } from './world'

export class Bot {
  n = 0
  /** seconds too soon it presses things, or too late if below 0: a stand-in for a hurried hand */
  early = 0
  /** set, it only presses the buttons, and something else turns the view: the automatic look, as on a phone */
  led = false
  private hold = 0
  private low = 0
  private flip = 0 // counting down from the turn to the kick, off a wall run
  private px = 0
  private pz = 0
  private kick = 0 // 1 going up, then counting down to the jump
  constructor(world: World, private route = world.route) { this.px = world.start.x; this.pz = world.start.z }

  /** After a fall: carry on from the first node beyond this spot. */
  resume(x: number, z: number, y?: number) {
    let best = 0, d = Infinity
    this.route.forEach((r, i) => { const e = Math.hypot(r.x - x, r.z - z, y === undefined ? 0 : (r.y - y) * 2); if (e < d) { d = e; best = i } })
    this.n = best; this.px = x; this.pz = z; this.hold = this.low = this.kick = this.flip = 0
  }

  step(p: Player): Input {
    const yaw = p.yaw, pitch = p.pitch, i = this.press(p)
    if (this.led) { p.yaw = yaw; p.pitch = pitch }
    return i
  }

  private press(p: Player): Input {
    const i = idle(), node = this.route[this.n]
    this.hold -= DT; this.low -= DT
    if (this.flip > 0) {
      i.y = 1
      if ((this.flip -= DT) <= 0) { i.jumpHit = i.jump = true; this.hold = 0.7 }
      return i
    }
    if (node?.act === 'again' && !this.kick && p.mode === 'climb') { this.kick = 1; this.px = node.x; this.pz = node.z; this.n++ }
    if (node) {
      const ax = node.x - this.px, az = node.z - this.pz, l = Math.hypot(ax, az) || 1
      const left = ((node.x - p.pos.x) * ax + (node.z - p.pos.z) * az) / l
      const settled = !this.kick && p.mode !== 'grab' && p.mode !== 'climb' && (p.mode === 'zip') === (node.act === 'let')
      const ready = node.act === 'again' ? false : node.act === 'turn' ? p.mode === 'wall' : node.act !== 'jump' || p.mode === 'wall' || p.grounded || p.mode === 'air'
      const roll = node.act === 'roll' && p.mode === 'air' && p.vel.y < -11 && p.pos.y - node.y < 2.2
      if (node.act === 'roll' ? roll || p.grounded : settled && ready && left < 0.12 + (node.act === 'run' ? 0 : this.early * p.speed) && (node.act !== 'slide' || p.grounded)) {
        if (node.act === 'jump' || node.act === 'hop' || node.act === 'kick' || node.act === 'let') { i.jumpHit = true; this.hold = node.act === 'hop' ? 0.1 : 0.7; if (node.act === 'kick') this.kick = 1 }
        if (node.act === 'slide' || node.act === 'roll') { i.downHit = true; this.low = node.act === 'slide' ? 0.5 : 0.05 }
        if (node.act === 'turn') { i.turnHit = true; this.flip = 0.2 }
        this.px = node.x; this.pz = node.z
        this.n++
      }
      const t = this.route[this.n] ?? node
      const want = Math.atan2(-(t.x - p.pos.x), -(t.z - p.pos.z)), d = wrap(want - p.yaw)
      const past = this.early < 0 && Math.hypot(t.x - p.pos.x, t.z - p.pos.z) < 0.8 // pressing late, it runs by the spot: no swerving back at it
      if (!this.kick && !past) p.yaw = wrap(p.yaw + d * (1 - Math.exp(-9 * DT)))
      p.pitch += (-0.06 - p.pitch) * 3 * DT
      i.y = 1
      if (this.kick && p.mode === 'climb') { // turn near the top of the climb, then off
        if (this.kick === 1 && p.vel.y < 1.2) { i.turnHit = true; this.kick = 0.24 } else if (this.kick < 1 && (this.kick -= DT) <= 0) { i.jumpHit = true; this.hold = 0.6; this.kick = 0 }
      }
    } else i.y = 0
    i.jump = this.hold > 0
    i.down = this.low > 0
    return i
  }
}
