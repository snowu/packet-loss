// Runs the course by its route nodes. The title screen shows it, and the tests use it
// to prove that every jump can be made by the same rules the player has.
import { DT } from './config'
import { idle, wrap, type Input, type Player } from './player'
import type { World } from './world'

export class Bot {
  n = 0
  private hold = 0
  private low = 0
  private px = 0
  private pz = 0
  constructor(private world: World) { this.px = world.start.x; this.pz = world.start.z }

  /** After a fall: carry on from the first node beyond this spot. */
  resume(x: number, z: number) {
    let best = 0, d = Infinity
    this.world.route.forEach((r, i) => { const e = Math.hypot(r.x - x, r.z - z); if (e < d) { d = e; best = i } })
    this.n = best; this.px = x; this.pz = z; this.hold = this.low = 0
  }

  step(p: Player): Input {
    const i = idle(), node = this.world.route[this.n]
    this.hold -= DT; this.low -= DT
    if (node) {
      const ax = node.x - this.px, az = node.z - this.pz, l = Math.hypot(ax, az) || 1
      const left = ((node.x - p.pos.x) * ax + (node.z - p.pos.z) * az) / l
      const settled = p.mode !== 'grab' && p.mode !== 'climb' && p.mode !== 'zip'
      const ready = node.act !== 'jump' || p.mode === 'wall' || p.grounded || p.mode === 'air'
      const roll = node.act === 'roll' && p.mode === 'air' && p.vel.y < -11 && p.pos.y - node.y < 2.2
      if (node.act === 'roll' ? roll || p.grounded : settled && ready && left < 0.12 && (node.act !== 'slide' || p.grounded)) {
        if (node.act === 'jump' || node.act === 'hop') { i.jumpHit = true; this.hold = node.act === 'hop' ? 0.1 : 0.7 }
        if (node.act === 'slide' || node.act === 'roll') { i.downHit = true; this.low = node.act === 'slide' ? 0.5 : 0.05 }
        this.px = node.x; this.pz = node.z
        this.n++
      }
      const t = this.world.route[this.n] ?? node
      const want = Math.atan2(-(t.x - p.pos.x), -(t.z - p.pos.z)), d = wrap(want - p.yaw)
      p.yaw = wrap(p.yaw + d * (1 - Math.exp(-9 * DT)))
      p.pitch += (-0.06 - p.pitch) * 3 * DT
      i.y = 1
    } else i.y = 0
    i.jump = this.hold > 0
    i.down = this.low > 0
    return i
  }
}
