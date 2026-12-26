// The runner's own arms and legs, posed from what the sim says they are doing.
import * as THREE from 'three'
import { LAND, ZIP } from '../sim/config'
import type { Player } from '../sim/player'
import { Hand, thumbFor } from './hand'
import { Leg, SHIN, THIGH, torso, type Stuff } from './leg'

const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1)
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Two bones from root to end, bending toward a pole. Returns the joint, and pulls `end` into reach. */
function bend(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) {
  const d = end.clone().sub(root), l = Math.min(d.length(), a + b - 0.002)
  d.setLength(l); end.copy(root).add(d)
  const n = d.clone().normalize(), k = (a * a + l * l - b * b) / (2 * l), h = Math.sqrt(Math.max(0, a * a - k * k))
  const out = pole.clone().addScaledVector(n, -pole.dot(n)).normalize()
  return root.clone().addScaledVector(n, k).addScaledVector(out, h)
}

// ---- what they are made of ----
const chrome = new THREE.MeshStandardMaterial(), glove = new THREE.MeshStandardMaterial()
/** Cloth that creases across the limb, tighter near the joints. */
function cloth(color: number, creases: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vB; float ch(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <normal_fragment_maps>', `{ float a = atan(vB.z, vB.x), end = smoothstep(.02, .17, abs(vB.y));
        float H = (cn(vec2(sin(a) * 1.6 + 3., vB.y * ${creases.toFixed(1)} + cos(a) * 1.3)) * (.35 + .65 * end) + cn(vec2(sin(a) * 3.5, vB.y * 90. + cos(a) * 2.)) * .3) * .0075;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1) * faceDirection;
        vec3 gr = sign(det) * (dFdx(H) * R1 + dFdy(H) * R2); normal = normalize(abs(det) * normal - gr); diffuseColor.rgb *= .72 + H * 50.; }`)
  }
  m.customProgramCacheKey = () => 'cloth' + creases
  return m
}
const sleeve = cloth(0x2a2b45, 34)
/** Trouser cloth: a weave, a seam down each side, and folds that gather at the knee and the boot. */
const trouser = new THREE.MeshStandardMaterial({ color: 0x3a3c58, roughness: 0.82 })
trouser.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;')
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vB; float ch(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }`)
    .replace('#include <normal_fragment_maps>', `{ float a = atan(vB.x, -vB.z), near = smoothstep(.16, .02, abs(vB.y + .44)) + smoothstep(.2, .02, abs(vB.y + .84));
      float H = (cn(vec2(a * 1.4 + 5., vB.y * 30. + sin(a) * 2.)) * (.35 + near) + cn(vec2(a * 4., vB.y * 75. - sin(a) * 3.)) * .35) * .006;
      float seam = 1. - smoothstep(.02, .045, abs(abs(a) - 1.57)); H -= seam * .0012; float st = step(.5, fract(vB.y * 160.)) * (1. - smoothstep(.008, .02, abs(abs(a) - 1.64)));
      float close = 1. - smoothstep(.6, 1.6, vViewPosition.z); H += sin(vB.y * 1500. + a * 40.) * .00006 * close;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1) * faceDirection;
      vec3 gr = sign(det) * (dFdx(H) * R1 + dFdy(H) * R2); normal = normalize(abs(det) * normal - gr); diffuseColor.rgb *= (.66 + H * 75.) * (1. - seam * .35) + st * .25; }`)
}
trouser.customProgramCacheKey = () => 'trouser'
const plate = new THREE.MeshStandardMaterial({ color: 0x858ca4, metalness: 1, roughness: 0.36 })
const dark = new THREE.MeshStandardMaterial({ color: 0x14141f, metalness: 0.4, roughness: 0.55 })
const shoe = new THREE.MeshStandardMaterial({ color: 0xb0180f, roughness: 0.6 })
const rubber = new THREE.MeshStandardMaterial({ color: 0x8d92a8, roughness: 0.75 })
const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.85, 1) })
export const SHINY = [chrome, glove, sleeve, trouser, plate, dark, shoe, rubber]

/** A limb turned on a lathe: [height along it 0-1, radius]. */
function turned(l: number, rows: [number, number][], m: THREE.Material, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(rows.map(([y, r]) => v(r, (y - 0.5) * l, 0))), pts = curve.getPoints(28).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y))
  const g = new THREE.LatheGeometry(pts, 24).scale(1, 1, flat)
  return new THREE.Mesh(g, m)
}
const band = (r: number, h: number, y: number, m: THREE.Material, flat = 1) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, true).scale(1, 1, flat), m); b.position.y = y; return b }

class Limb {
  group = new THREE.Group()
  constructor(private upper: THREE.Object3D, private lower: THREE.Object3D, public tip: THREE.Group) {
    this.group.add(upper, lower, tip)
    this.group.traverse((o) => { o.frustumCulled = false })
  }
  private span(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize())
  }
  set(root: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3) { this.span(this.upper, root, mid); this.span(this.lower, mid, end); this.tip.position.copy(end) }
}

/** Where a hand goes: place, turn, curl of each finger, spread, and how fast it gets there. */
interface Pose { at: THREE.Vector3; rot: [number, number, number]; curl: number[]; spread: number; quick: number; turn?: THREE.Quaternion; thumb?: number[]; fan?: number[] }
const FIST = [1.05, 1.42, 1.45, 1.45, 1.42], LOOSE = [0.55, 0.62, 0.78, 0.9, 0.98], OPEN = [0.05, 0.1, 0.06, 0.1, 0.16], REACH = [0.15, 0.2, 0.3, 0.42, 0.52], HOOK = [0.35, 0.95, 0.98, 1, 1], GRIP = [0.95, 1.25, 1.28, 1.3, 1.3]
const between = (a: number[], b: number[], k: number) => a.map((x, i) => mix(x, b[i], k))
const UPPER = 0.27, FORE = 0.235, BENDS = 0.55, PRESSED = 1.05 // how far a wrist will go: held free, and with weight on it

/** Very rare, and only for show. */
export type Gag = 'heart' | 'thumb' | 'peace' | 'luck'
const SIGNS: Record<Gag, Pose> = { // for the right hand; the heart takes both
  heart: { at: v(0.105, -0.1, -0.34), rot: [1, 1.5, 0], curl: [0.6, 0.9, 0.95, 1, 1], spread: 0, quick: 20, thumb: [1, -0.8, -0.2] },
  thumb: { at: v(0.17, -0.13, -0.36), rot: [0.1, 1.2, -1.57], curl: [0, 1.5, 1.5, 1.5, 1.5], spread: 0, quick: 20, thumb: [-0.2, -0.3, -0.1] },
  peace: { at: v(0.15, -0.15, -0.33), rot: [1.35, 0, 0.1], curl: [1, 0, 0, 1.55, 1.55], spread: 0, quick: 20, thumb: [1.1, -0.2, 1], fan: [0, -0.22, 0.1, 0, 0] },
  luck: { at: v(0.15, -0.15, -0.33), rot: [1.35, 0, 0.1], curl: [1, 0.1, 0.3, 1.55, 1.55], spread: 0, quick: 20, thumb: [1.1, -0.2, 1], fan: [0, 0.17, -0.27, 0, 0] },
}
const STRAIGHT = [0, 0, 0, 0, 0]
const GAGS: Gag[] = ['heart', 'thumb', 'peace', 'luck'], RARE = 0.02

export class Body {
  arms = new THREE.Group() // in camera space
  legs = new THREE.Group() // follows heading, not pitch
  private A: { limb: Limb; hand: Hand; at: THREE.Vector3; rot: THREE.Quaternion; curl: number[]; spread: number; side: number; hold: THREE.Vector3; held: number }[] = []
  private L: Leg[] = []
  private trunk: THREE.Group
  private feet = [v(0, -1.6, 0), v(0, -1.6, 0)]
  private sway = new THREE.Vector2()
  private last = new THREE.Vector2()
  private drop = 0
  private dropV = 0
  private knees = 0
  private ball = 0 // how far the legs have come round with the view, in a roll
  private wasRolling = false
  private gagT = 0
  private env?: THREE.Texture
  /** once in a while she comes up out of a roll with a sign for you */
  gag: Gag | null = null

  constructor() {
    const stuff: Stuff = { cloth: trouser, dark, plate, shoe, rubber, light: cyan }
    this.trunk = torso(stuff, sleeve); this.legs.add(this.trunk)
    for (const side of [1, -1]) {
      const hand = new Hand(side, side > 0 ? glove : chrome, side < 0), tip = new THREE.Group(); tip.add(hand.group)
      const upper = turned(UPPER, [[-0.1, 0.066], [0.2, 0.062], [0.5, 0.058], [0.8, 0.05], [1.04, 0.047]], sleeve), lower = new THREE.Group()
      if (side > 0) { // a jacket sleeve, gathered at a cuff
        lower.add(turned(FORE, [[-0.06, 0.046], [0.12, 0.052], [0.4, 0.05], [0.66, 0.043], [0.82, 0.0405], [0.9, 0.036]], sleeve, 0.88), band(0.0365, 0.034, FORE * 0.415, dark, 0.86), band(0.038, 0.0045, FORE * 0.35, cyan, 0.87))
      } else { // plate over a dark core, and the deck she works from
        lower.add(turned(FORE, [[-0.06, 0.04], [0.2, 0.043], [0.6, 0.034], [0.97, 0.026]], dark, 0.9), turned(FORE, [[0.02, 0.043], [0.1, 0.049], [0.4, 0.046], [0.66, 0.037], [0.7, 0.03]], plate, 0.9), turned(FORE, [[0.73, 0.029], [0.75, 0.034], [0.93, 0.0305], [0.95, 0.026]], plate, 0.86), band(0.0325, 0.005, FORE * 0.215, cyan, 0.9))
        for (const a of [-0.5, 0.5]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.12, 0.003), cyan); s.position.set(Math.sin(a) * 0.046, -0.03, Math.cos(a) * 0.0425); s.rotation.y = a; lower.add(s) }
      }
      upper.add(band(0.0505, 0.022, UPPER * 0.47, dark))
      const limb = new Limb(upper, lower, tip)
      this.arms.add(limb.group)
      this.A.push({ limb, hand, at: v(side * 0.25, -0.4, -0.3), rot: new THREE.Quaternion(), curl: [...LOOSE], spread: 0, side, hold: v(0, 0, 0), held: -1 })
      const leg = new Leg(side, stuff)
      this.legs.add(leg.group); this.L.push(leg)
    }
  }

  /** The city's light, for things that shine. */
  light(env = this.env, power = 1) { if (!env) return; this.env = env; for (const m of SHINY) { if (!m.envMap) m.needsUpdate = true; m.envMap = env; m.envMapIntensity = power } }
  /** A knock from below: arms sink and come back. */
  hit(n: number) { this.dropV -= n * 0.32 }

  sign(g: Gag) { this.gag = g; this.gagT = 1.15 }

  /** `cam` must already be placed. */
  update(p: Player, dt: number, cam: THREE.Object3D, feetPos: THREE.Vector3, phase: number) {
    const run = Math.min(1, p.speed / 10), s = Math.sin(phase), world = (x: number, y: number, z: number) => cam.worldToLocal(v(x, y, z))
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), breath = Math.sin(p.t * 2.1) // right
    // arms trail a turn of the head, and take their own share of a landing
    const dy = Math.atan2(Math.sin(p.yaw - this.last.x), Math.cos(p.yaw - this.last.x)), dp = p.pitch - this.last.y; this.last.set(p.yaw, p.pitch)
    const settle = Math.exp(-9 * dt)
    this.sway.set(Math.max(-0.075, Math.min(0.075, this.sway.x * settle + dy * 0.09)), Math.max(-0.06, Math.min(0.06, this.sway.y * settle - dp * 0.09)))
    this.dropV += (-this.drop * 150 - this.dropV * 17) * dt; this.drop += this.dropV * dt
    const mode = p.rollT > 0 ? 'roll' : p.mode, turned = 1 - p.rollT / LAND.roll
    if (mode === 'roll' && !this.wasRolling && Math.random() < RARE) this.sign(GAGS[Math.floor(Math.random() * GAGS.length)])
    this.wasRolling = mode === 'roll'
    if (this.gag && (mode === 'ground' || mode === 'roll' && turned > 0.6 ? (this.gagT -= dt) <= 0 : mode !== 'roll')) this.gag = null
    const showing = this.gag && (mode === 'ground' || turned > 0.6) ? this.gag : null
    for (const a of this.A) {
      const q = a.side, sw = s * q
      let o: Pose, tied = false // tied hands hold on to the world, so they do not sway
      const P = (at: THREE.Vector3, rot: [number, number, number], curl: number[], spread = 0, quick = 16): Pose => ({ at, rot, curl, spread, quick })
      switch (mode) {
        case 'ground': {
          // the elbow drives back, the hand swings up across the chest
          const fore = Math.max(0, sw), aft = Math.max(0, -sw)
          o = P(v(q * (mix(0.25, 0.235, run) - fore * 0.075 * run + aft * 0.03 * run), mix(-0.47, -0.31, run) + (fore * 0.13 - aft * 0.055) * run + breath * 0.004, mix(-0.32, -0.33, run) - fore * 0.12 * run + aft * 0.17 * run),
            [0.35 + fore * 0.75 * run - aft * 0.15, q * (0.25 + fore * 0.35), q * -(1.2 - fore * 0.15)], between(LOOSE, FIST, run * 0.55 + aft * 0.2), 0.1)
          if (p.stunT > 0) o = P(v(q * 0.25, -0.38, -0.46), [-0.45, 0, 0], OPEN, 0.7)
          break
        }
        case 'air': {
          const fall = Math.min(1, Math.max(0, -p.vel.y / 14)), rise = Math.min(1, Math.max(0, p.vel.y / 7)), w = Math.sin(p.t * 8 + q * 1.2)
          o = P(v(q * mix(0.29, 0.43, fall), mix(-0.27, -0.15, fall) + rise * (q > 0 ? 0.1 : 0.02) + w * 0.045 * fall, mix(-0.4, -0.38, fall) - rise * 0.04),
            [mix(0.3, 0.1, fall), q * mix(0.1, -0.45, fall), q * mix(-0.65, 0.1, fall)], between(REACH, OPEN, fall), mix(0.35, 1, fall), 12)
          break
        }
        case 'vault': // palm flat on the top, weight going over it
          if (q < 0) { o = P(world(p.hold.x - rx * 0.24, p.hold.y + 0.055, p.hold.z - rz * 0.24), [0, 0.35, 0.1], OPEN, 0.8, 34); tied = true }
          else o = P(v(0.42, -0.17, -0.4), [0.35, -0.2, -0.7], REACH, 0.5)
          break
        case 'grab': // fingers over the lip, then the heels of the hands push it down
          { const up = Math.max(0, Math.min(1, (feetPos.y + 1.15 - p.hold.y) / 0.9))
            o = P(world(p.hold.x + rx * q * 0.21, p.hold.y + mix(0.0, 0.06, up), p.hold.z + rz * q * 0.21), [mix(0.5, -0.1, up), q * mix(0, 0.35, up), 0], between(HOOK, OPEN, up), 0.4, 30); tied = true }
          break
        case 'climb': { // hand over hand: each plants, stays put, then reaches past the other
          const w = p.wall!, turn = p.stride * 0.55 + (q > 0 ? 0 : 0.5), n = Math.floor(turn), f = turn - n
          if (a.held !== n) { a.held = n; a.hold.set(feetPos.x - w.nx * 0.4 + rx * q * 0.2, feetPos.y + 2.02, feetPos.z - w.nz * 0.4 + rz * q * 0.2) }
          const lift = Math.max(0, 1 - f * 4)
          o = P(world(a.hold.x + w.nx * 0.12 * lift, a.hold.y, a.hold.z + w.nz * 0.12 * lift), [1.35, 0, q * 0.12], between(OPEN, HOOK, 0.28 + lift * 0.3), 0.9, 24); tied = true
          break
        }
        case 'wall': {
          const w = p.wall!
          if (q === w.side) { // the palm brushes along it, fingers ahead and a little up
            const fast = p.speed || 1, tx = p.vel.x / fast, tz = p.vel.z / fast, inv = cam.quaternion.clone().invert()
            const back = v(w.nx, 0, w.nz).applyQuaternion(inv), z = v(-tx * 0.86, -0.5, -tz * 0.86).applyQuaternion(inv), x = back.clone().cross(z).normalize()
            o = P(world(feetPos.x - w.nx * 0.4 + tx * 0.4, feetPos.y + 1.4 + s * 0.03, feetPos.z - w.nz * 0.4 + tz * 0.4), [0, 0, 0], between(OPEN, REACH, 0.5), 0.6, 22); tied = true
            o.turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, back, x.clone().cross(back)))
          } else o = P(v(q * 0.36, -0.24 + sw * 0.05, -0.42 - sw * 0.09), [0.35, 0.1 * q, q * -0.8], LOOSE, 0.4)
          break
        }
        case 'zip': // both hands closed over the cable, one before the other
          o = P(world(feetPos.x + rx * q * 0.045 - Math.sin(p.yaw) * q * 0.075, feetPos.y + ZIP.hand - 0.05, feetPos.z + rz * q * 0.045 - Math.cos(p.yaw) * q * 0.075), [1.15, q * 0.75, q * 0.2], GRIP, 0, 28); tied = true
          break
        case 'slide': // one hand skims the roof behind, the other balances
          o = q > 0 ? P(v(0.37, -0.17, -0.42), [0.5, -0.35, -0.6], REACH, 0.6) : P(v(-0.42, -0.36, -0.2), [-0.15, 0.7, 0.35], OPEN, 0.9)
          break
        default: // roll: palms go down to the roof, arms fold in over the knees, and one hand pushes off again
          if (turned < 0.34) o = P(v(q * 0.2, mix(-0.24, -0.1, turned / 0.34), -0.43), [1.2, q * 0.3, 0], OPEN, 0.9, 30)
          else if (turned < 0.74) o = P(v(q * 0.24, -0.33 - (q > 0 ? 0.03 : 0), -0.3), [0.7, q * 0.55, q * -1.25], FIST, 0, 20)
          else o = q < 0 ? P(v(-0.31, -0.37, -0.36), [0.1, 0.25, 0.1], OPEN, 0.8, 20) : P(v(0.27, -0.33, -0.36), [0.5, 0.35, -1.1], LOOSE, 0.2)
      }
      if (showing && (q > 0 || showing === 'heart')) { const g = SIGNS[showing]; o = { ...g, at: g.at.clone(), rot: [g.rot[0], g.rot[1] * q, g.rot[2] * q] }; o.at.x *= q }
      if (mode !== 'climb') a.held = -1
      if (!tied) { o.at.x += this.sway.x; o.at.y += this.sway.y + this.drop }
      const k = 1 - Math.exp(-o.quick * dt)
      a.at.lerp(o.at, k)
      a.rot.slerp(o.turn ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rot, 'YXZ')), k)
      a.spread = mix(a.spread, o.spread, k)
      // fingers close one after another, not all at once
      a.curl.forEach((c, i) => { a.curl[i] = mix(c, o.curl[i], 1 - Math.exp(-(o.quick * 0.9 - i * 1.1) * dt)); a.hand.curl[i] = a.curl[i] })
      const th = o.thumb ?? thumbFor(o.curl[0], o.spread), fan = o.fan ?? STRAIGHT, kf = 1 - Math.exp(-o.quick * 0.9 * dt)
      th.forEach((c, i) => { a.hand.thumb[i] = mix(a.hand.thumb[i], c, kf) }); fan.forEach((c, i) => { a.hand.fan[i] = mix(a.hand.fan[i], c, kf) })
      const root = v(q * 0.2, -0.3, 0.06), end = a.at.clone(), far = end.clone().sub(root), short = far.length() - (UPPER + FORE) * 0.95
      if (short > 0) root.addScaledVector(far.normalize(), Math.min(short, 0.24)) // the shoulder goes with a long reach
      const mid = bend(root, end, UPPER, FORE, mode === 'wall' && tied ? v(-q * 0.15, -1, 0.25) : v(q * 0.62, -0.85, 0.28))
      a.limb.set(root, mid, end)
      // a wrist only bends so far: past that the hand follows the arm
      const fore = end.clone().sub(mid).normalize(), aim = AHEAD.clone().applyQuaternion(a.rot), off = aim.angleTo(fore)
      const turn = new THREE.Quaternion(); const most = tied && mode !== 'wall' || mode === 'roll' || showing ? (showing ? 1.5 : PRESSED) : BENDS
      if (off > most) turn.setFromUnitVectors(aim, fore).slerp(new THREE.Quaternion(), most / off)
      a.limb.tip.quaternion.copy(turn).multiply(a.rot)
      a.hand.spread = a.spread; a.hand.pose()
    }

    // legs: drawn from the hips, below and a touch behind the eye
    // in a roll they go over with you
    const over = mode === 'roll'
    this.ball = mix(this.ball, over && turned < 0.82 ? 1 : 0, 1 - Math.exp(-(over ? 26 : 16) * dt))
    this.legs.position.copy(cam.position); this.legs.quaternion.setFromAxisAngle(UP, p.yaw)
    if (this.ball > 0.01) this.legs.quaternion.slerp(cam.quaternion, this.ball)
    const ground = feetPos.y - cam.position.y + 0.085, low = p.mode === 'slide'
    const hip0 = over ? -0.62 : low ? Math.max(ground + 0.12, -0.55) : ground + (p.crouched ? 0.5 : 0.86)
    // legs come up a little for a jump, and right up into view when you pull them up. Posed for the eye alone: from outside it would look odd
    const up = over ? (turned < 0.78 ? 1 : 0.2) : p.tuck ? 1 : p.mode === 'air' && p.t < 3 ? 0.4 * Math.min(1, Math.max(0, (p.vel.y + 5) / 6)) : p.mode === 'vault' ? 0.8 : p.mode === 'grab' ? Math.min(0.85, p.t * 2.6) : 0
    this.knees = mix(this.knees, up, 1 - Math.exp(-(up > this.knees ? 16 : 9) * dt)); const K = this.knees
    // the trunk leans into a run, and back in a slide
    const hip = over ? -0.62 : mix(hip0, Math.max(hip0, -0.5), K), seat = low ? 0.06 : mix(0.19, 0.08, K), waist = v(0, hip + 0.03, seat), chest = v(0, Math.max(hip + 0.3, -0.36), low ? 0.42 : mix(0.3 - run * 0.02, 0.36, K))
    this.trunk.position.copy(waist); this.trunk.quaternion.setFromUnitVectors(UP, chest.sub(waist).normalize()); this.trunk.visible = p.mode !== 'grab' && p.mode !== 'climb'
    this.L.forEach((leg, i) => {
      // a stride: heel down in front, over it, off the toe, then the heel flicks up and the knee drives through
      const q = i ? -1 : 1, a = phase - Math.PI / 2 + (i ? Math.PI : 0), u = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / Math.PI
      const swing = u < 1, w = swing ? u : u - 1, lift = swing ? Math.sin(Math.PI * w ** 0.72) : 0, z = Math.cos(a)
      const flex = swing ? mix(-0.95, 0.28, w ** 1.4) : w < 0.18 ? mix(0.28, 0, w / 0.18) : w < 0.55 ? 0 : mix(0, -0.95, ((w - 0.55) / 0.45) ** 1.5)
      const heel = Math.max(0, -flex) * 0.1 // up on the toe, the ankle is higher
      let f: THREE.Vector3, tilt = -0.25, drive = 0
      if (low) { f = i ? v(-0.12, ground + 0.03, -0.72) : v(0.1, ground + 0.12, -0.98); tilt = i ? 0.75 : 1.0 }
      else if (p.mode === 'ground') { f = v(q * (0.1 - 0.035 * run), ground + (lift * 0.34 + heel) * run, 0.06 + z * 0.44 * run); tilt = flex * run; drive = run }
      else if (p.mode === 'wall') { f = v(q * 0.08 + p.wall!.side * 0.24, ground + 0.12 + lift * 0.3 + heel, 0.04 + z * 0.46); tilt = flex; drive = 1 }
      else if (p.mode === 'climb') { const c = Math.sin(p.stride * 3.4 + (i ? Math.PI : 0)); f = v(q * 0.12, ground + 0.3 + c * 0.25, -0.3); tilt = 0.75 }
      else if (p.mode === 'vault') { f = v(q * 0.12 + 0.2, ground + 0.42 + (i ? 0.1 : 0), -0.25 - i * 0.12); tilt = 0.15 }
      else if (p.mode === 'zip') { f = v(q * 0.09, ground + 0.2 + Math.sin(p.t * 3 + i) * 0.04, -0.24 - i * 0.1); tilt = -0.55 }
      else { // in the air: one knee up, then both reaching for the roof
        const fall = Math.min(1, Math.max(0, (-p.vel.y - 3) / 6))
        f = i ? v(-0.1, ground + mix(0.4, 0.14, fall), mix(0.34, -0.2, fall)) : v(0.1, ground + mix(0.34, 0.1, fall), mix(-0.42, -0.36, fall)); tilt = mix(i ? -0.9 : -0.1, 0.1, fall)
      }
      if (!low) f.lerp(v(q * 0.12 + (p.mode === 'vault' ? 0.16 : 0), -0.47 - i * 0.03, -0.72 + i * 0.05), K); tilt = mix(tilt, 0.5, K)
      const at = this.feet[i].lerp(f, 1 - Math.exp(-(drive ? 46 : 13) * dt))
      const root = v(q * 0.092, hip, seat - (low ? 0.04 : 0.02) + (drive ? -z * -0.03 * run : 0)), end = at.clone(), ahead = low ? v(q * 0.12, 1, -0.3) : v(q * 0.08, mix(0.3, 1, K), mix(-1, -0.45, K))
      const mid = bend(root, end, THIGH, SHIN, ahead)
      // the knee faces across the leg, so cloth and pad stay in front
      const along = end.clone().sub(root).normalize(), face = mid.clone().sub(root).addScaledVector(along, -mid.clone().sub(root).dot(along))
      leg.set(root, mid, end, face.multiplyScalar(6).add(ahead.normalize().multiplyScalar(0.35)))
      leg.foot.rotation.x = mix(leg.foot.rotation.x, tilt, 1 - Math.exp(-(drive ? 40 : 14) * dt)); leg.foot.rotation.y = -q * 0.07
    })
  }
}
