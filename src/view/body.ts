// The runner's own arms and legs, posed from what the sim says they are doing.
import * as THREE from 'three'
import { BODY, LAND, ZIP } from '../sim/config'
import type { Player } from '../sim/player'

const UP = new THREE.Vector3(0, 1, 0)
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Two bones from root to end, bending toward a pole. Returns the joint, and pulls `end` into reach. */
function bend(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) {
  const d = end.clone().sub(root), l = Math.min(d.length(), a + b - 0.002)
  d.setLength(l); end.copy(root).add(d)
  const n = d.clone().normalize(), k = (a * a + l * l - b * b) / (2 * l), h = Math.sqrt(Math.max(0, a * a - k * k))
  const out = pole.clone().addScaledVector(n, -pole.dot(n)).normalize()
  return root.clone().addScaledVector(n, k).addScaledVector(out, h)
}

class Limb {
  group = new THREE.Group()
  constructor(private upper: THREE.Mesh, private lower: THREE.Mesh, public tip: THREE.Group, extra: THREE.Mesh[] = []) {
    this.group.add(upper, lower, tip, ...extra)
    this.group.traverse((o) => { o.frustumCulled = false })
  }
  private span(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize())
  }
  set(root: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3) { this.span(this.upper, root, mid); this.span(this.lower, mid, end); this.tip.position.copy(end) }
}

const sleeve = new THREE.MeshLambertMaterial({ color: 0x232a33 })
const skin = new THREE.MeshLambertMaterial({ color: 0xc98d68 })
const glove = new THREE.MeshLambertMaterial({ color: 0xe8231b })
const band = new THREE.MeshBasicMaterial({ color: 0x35d6ff })
const cloth = new THREE.MeshLambertMaterial({ color: 0x3a4552 })
const sole = new THREE.MeshLambertMaterial({ color: 0xffffff })
const tube = (r0: number, r1: number, l: number, m: THREE.Material) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 12), m)
  for (const [y, r] of [[-l / 2, r0], [l / 2, r1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m); b.position.y = y; mesh.add(b) }
  return mesh
}

function hand(side: number) {
  // fingers point along -z, palm faces down
  const g = new THREE.Group(), curl: THREE.Group[] = []
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 10), glove)
  palm.scale.set(0.98, 0.46, 1.15); palm.position.z = -0.045; g.add(palm)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(), r = 0.0105 - (i === 3 ? 0.0015 : 0), l = [0.036, 0.041, 0.038, 0.03][i]
    f.position.set((i - 1.5) * 0.0205 * -side, 0.002, -0.088 + Math.abs(i - 1.3) * 0.004)
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8).rotateX(Math.PI / 2).translate(0, 0, -l / 2), glove)
    const tip = new THREE.Group(); tip.position.z = -l
    tip.add(new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.94, l * 0.85, 4, 8).rotateX(Math.PI / 2).translate(0, 0, -l / 2), skin))
    f.add(a, tip); g.add(f); curl.push(f, tip)
  }
  const th = new THREE.Group(); th.position.set(-side * 0.038, -0.006, -0.03); th.rotation.y = side * 0.75
  th.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.042, 4, 8).rotateX(Math.PI / 2).translate(0, 0, -0.026), glove))
  g.add(th)
  return { g, curl, th }
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k

export class Body {
  arms = new THREE.Group() // in camera space
  legs = new THREE.Group() // follows heading, not pitch
  private A: { limb: Limb; hand: ReturnType<typeof hand>; band: THREE.Mesh; at: THREE.Vector3; rot: THREE.Euler; curl: number; side: number }[] = []
  private L: Limb[] = []
  private feet = [v(0, -1.6, 0), v(0, -1.6, 0)]
  private show = 1

  constructor() {
    for (const side of [1, -1]) {
      const h = hand(side), tip = new THREE.Group(); tip.add(h.g)
      const upper = tube(0.052, 0.045, 0.3, sleeve), lower = tube(0.043, 0.031, 0.27, sleeve)
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.036, 0.022, 16), band); b.position.y = 0.09; lower.add(b)
      const limb = new Limb(upper, lower, tip)
      this.arms.add(limb.group)
      this.A.push({ limb, hand: h, band: b, at: v(side * 0.25, -0.4, -0.3), rot: new THREE.Euler(), curl: 0.8, side })
      const foot = new THREE.Group()
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.15, 6, 14).rotateX(Math.PI / 2), glove); shoe.scale.y = 0.8; shoe.position.set(0, -0.03, -0.075)
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.0585, 14, 10), sole); toe.scale.set(1, 0.72, 0.85); toe.position.set(0, -0.037, -0.152)
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.075), sole); lace.position.set(0, 0.014, -0.07)
      const under = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 14).rotateX(Math.PI / 2), sole); under.scale.y = 0.24; under.position.set(0, -0.072, -0.078)
      foot.add(shoe, toe, lace, under)
      const leg = new Limb(tube(0.085, 0.062, 0.44, cloth), tube(0.06, 0.042, 0.42, cloth), foot)
      this.legs.add(leg.group); this.L.push(leg)
    }
  }

  /** `cam` must already be placed; `eye` is how high it is above the feet. */
  update(p: Player, dt: number, cam: THREE.Object3D, feetPos: THREE.Vector3, phase: number) {
    const run = Math.min(1, p.speed / 10), s = Math.sin(phase), world = (x: number, y: number, z: number) => cam.worldToLocal(v(x, y, z))
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw) // right
    let quick = 16
    for (const a of this.A) {
      const q = a.side, sw = s * q
      let at: THREE.Vector3, rot: [number, number, number], curl = 1.15
      switch (p.rollT > 0 ? 'roll' : p.mode) {
        case 'ground':
          at = v(q * mix(0.27, 0.23, run), mix(-0.52, -0.3, run) + Math.abs(sw) * 0.05 + sw * 0.09 * run, -0.3 - sw * 0.17 * run)
          rot = [0.5 + sw * 0.5 * run, q * 0.35, q * -1.1]
          if (p.stunT > 0) { at = v(q * 0.25, -0.4, -0.45); rot = [-0.5, 0, 0]; curl = 0.2 }
          break
        case 'air': {
          const fall = Math.min(1, Math.max(0, -p.vel.y / 14))
          at = v(q * mix(0.34, 0.5, fall), mix(-0.24, -0.08, fall) + Math.sin(p.t * 9 + q) * 0.05 * fall, -0.5)
          rot = [0.35, q * -0.4, q * -0.35]; curl = 0.35
          break
        }
        case 'vault':
          if (q < 0) { at = world(p.hold.x - rx * 0.24, p.hold.y + 0.05, p.hold.z - rz * 0.24); rot = [-0.35, 0.2, 0.1]; curl = 0.1; quick = 34 }
          else { at = v(0.4, -0.2, -0.42); rot = [0.4, -0.2, -0.6]; curl = 0.6 }
          break
        case 'grab':
          at = world(p.hold.x + rx * q * 0.2, p.hold.y + 0.03, p.hold.z + rz * q * 0.2); rot = [-0.1, 0, 0]; curl = 0.75; quick = 30
          break
        case 'climb': {
          const w = p.wall!, r = Math.sin(p.stride * 3.4 + (q > 0 ? 0 : Math.PI))
          at = world(feetPos.x - w.nx * 0.42 + rx * q * 0.22, feetPos.y + 1.75 + r * 0.24, feetPos.z - w.nz * 0.42 + rz * q * 0.22); rot = [1.35, 0, 0]; curl = 0.12
          break
        }
        case 'wall': {
          const w = p.wall!
          if (q === w.side) {
            at = world(feetPos.x - w.nx * 0.44 + p.vel.x * 0.055, feetPos.y + 1.52 + s * 0.03, feetPos.z - w.nz * 0.44 + p.vel.z * 0.055); rot = [0.9, -q * 0.9, q * 0.5]; curl = 0.08; quick = 22
          } else { at = v(q * 0.38, -0.26 + sw * 0.05, -0.42 - sw * 0.08); rot = [0.4, 0, q * -0.7]; curl = 0.7 }
          break
        }
        case 'zip':
          at = world(feetPos.x + rx * q * 0.05 - Math.sin(p.yaw) * q * 0.07, feetPos.y + ZIP.hand - 0.03, feetPos.z + rz * q * 0.05 - Math.cos(p.yaw) * q * 0.07); rot = [1.2, q * 0.5, 0]; curl = 1.35; quick = 26
          break
        case 'slide':
          at = q > 0 ? v(0.36, -0.2, -0.4) : v(-0.4, -0.42, -0.12); rot = q > 0 ? [0.6, -0.4, -0.5] : [-0.6, 0.6, 0.3]; curl = q > 0 ? 0.5 : 0.1
          break
        default: // roll
          at = v(q * 0.16, -0.24, -0.26); rot = [0.7, q * 0.7, 0]; curl = 0.9
      }
      const k = 1 - Math.exp(-quick * dt)
      a.at.lerp(at, k)
      a.rot.x = mix(a.rot.x, rot[0], k); a.rot.y = mix(a.rot.y, rot[1], k); a.rot.z = mix(a.rot.z, rot[2], k)
      a.curl = mix(a.curl, curl, k)
      const root = v(q * 0.2, -0.3, 0.06), end = a.at.clone(), mid = bend(root, end, 0.3, 0.28, v(q * 0.7, -0.8, 0.25))
      a.limb.set(root, mid, end)
      a.limb.tip.rotation.copy(a.rot)
      a.hand.curl.forEach((f) => { f.rotation.x = -a.curl })
      a.hand.th.rotation.x = -a.curl * 0.5
    }

    // legs: drawn from the hips, below and a touch behind the eye
    this.legs.position.copy(cam.position); this.legs.rotation.y = p.yaw
    this.show = mix(this.show, p.rollT > 0 ? 0 : 1, 1 - Math.exp(-20 * dt))
    this.legs.visible = this.show > 0.5
    const ground = feetPos.y - cam.position.y + 0.085, low = p.mode === 'slide'
    const hip = low ? Math.max(ground + 0.12, -0.55) : ground + (p.crouched ? 0.5 : 0.86)
    this.L.forEach((leg, i) => {
      const q = i ? -1 : 1, a = phase + (i ? Math.PI : 0)
      let f: THREE.Vector3
      if (low) f = i ? v(-0.12, ground + 0.03, -0.72) : v(0.1, ground + 0.12, -0.98)
      else if (p.mode === 'ground') f = v(q * 0.1, ground + Math.max(0, Math.sin(a)) * 0.34 * run, 0.1 - Math.cos(a) * 0.42 * run)
      else if (p.mode === 'wall') f = v(q * 0.1 + p.wall!.side * 0.26, ground + 0.15 + Math.max(0, Math.sin(a)) * 0.3, 0.05 - Math.cos(a) * 0.45)
      else if (p.mode === 'climb') f = v(q * 0.12, ground + 0.3 + Math.sin(p.stride * 3.4 + (i ? Math.PI : 0)) * 0.25, -0.3)
      else if (p.mode === 'vault') f = v(q * 0.12 + 0.2, ground + 0.42 + (i ? 0.1 : 0), -0.25)
      else if (p.mode === 'zip') f = v(q * 0.1, ground + 0.2 + Math.sin(p.t * 3 + i) * 0.04, -0.22 - i * 0.1)
      else f = i ? v(-0.11, ground + 0.36, 0.3) : v(0.11, ground + 0.24, -0.45)
      const at = this.feet[i].lerp(f, 1 - Math.exp(-(p.mode === 'ground' ? 40 : 14) * dt))
      const root = v(q * 0.1, hip, low ? 0.02 : 0.2), end = at.clone()
      leg.set(root, bend(root, end, 0.44, 0.44, v(0, 0.3, -1)), end)
      leg.tip.rotation.x = low ? 1.05 : p.mode === 'ground' ? -Math.max(0, Math.sin(a)) * 0.7 * run : -0.25
    })
  }
}

/** Where the eye sits, and how it moves with the body. */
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
