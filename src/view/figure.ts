// Someone else on the roofs: the rival, or your own best run. Posed from what they were doing at the time.
import * as THREE from 'three'
import type { Doing } from '../sim/act'
import { LAND } from '../sim/config'
import { BONES, Runner, SHIN, SOLE, THIGH, type Bone, type Look } from './runner'

const D = Math.PI / 180, TAU = Math.PI * 2
/** Degrees for each joint, [forward, twist, sideways]: up from straight down for limbs, up from upright for the trunk. */
type Pose = Partial<Record<Bone, [number, number?, number?]>>
/** Where the hips are over the feet they are recorded at, how far the whole body tips and leans, and a shift sideways and ahead. */
interface Stance { pose: Pose; hips?: number; tip?: number; lean?: number; x?: number; z?: number }

/** A curve through a stride: [when, degrees], coming round to where it began. */
const curve = (keys: [number, number][]) => {
  const n = keys.length
  return (u: number) => {
    u -= Math.floor(u); let i = n - 1; while (i > 0 && keys[i][0] > u) i--
    if (keys[0][0] > u) i = n - 1
    const p = (k: number) => { const w = Math.floor(k / n); const q = keys[((k % n) + n) % n]; return [q[0] + w, q[1]] }, base = keys[0][0] > u ? u + 1 : u
    const [t0, a] = p(i), [t1, b] = p(i + 1), [tm, m] = p(i - 1), [t2, c] = p(i + 2), h = t1 - t0, s = (base - t0) / h
    const ma = ((b - m) / (t1 - tm)) * h, mb = ((c - a) / (t2 - t0)) * h, s2 = s * s, s3 = s2 * s
    return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * ma + (-2 * s3 + 3 * s2) * b + (s3 - s2) * mb
  }
}
// a sprint, from the foot coming down: under you, off the toe, heel to the seat, knee up and through
const thigh = curve([[0, 32], [0.13, 6], [0.28, -22], [0.4, -18], [0.56, 28], [0.72, 64], [0.86, 54]])
const knee = curve([[0, 18], [0.12, 36], [0.27, 14], [0.4, 66], [0.55, 116], [0.7, 98], [0.86, 40], [0.95, 14]])
const ankle = curve([[0, 4], [0.13, 20], [0.28, -28], [0.42, -26], [0.7, 6], [0.9, 8]])
const walkThigh = curve([[0, 24], [0.3, -4], [0.5, -18], [0.66, 4], [0.84, 30]]), walkKnee = curve([[0, 5], [0.15, 16], [0.4, 6], [0.58, 40], [0.72, 60], [0.9, 14]])
const mix = (a: number, b: number, k: number) => a + (b - a) * k, unit = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => { const k = unit(x); return k * k * (3 - 2 * k) }

export class Figure {
  group = new THREE.Group()
  private runner: Runner | null = null
  private now = new Float32Array(BONES.length * 3 + 6) // where every joint is
  private off = new Float32Array(BONES.length * 3 + 6) // how far off the pose before this one was: it melts away
  private doing = ''
  private t = 0
  private phase = 0
  private yaw = 0
  private dip = 0
  private vy = 0
  private rise = 0 // how fast it goes up or down, without the jolt of landing
  private still = 0
  private fresh = true
  private speed = 0
  constructor(private look: Look) {}

  /** It is only made when it is first wanted. */
  make() { if (!this.runner) { this.runner = new Runner(this.look); this.group.add(this.runner.group) } }
  /** Not where it was a moment ago: forget the pose it was in. */
  cut() { this.fresh = true }

  /** `v`: how fast it is going. `to`: which way you are, for when it stops and waits. */
  update(dt: number, d: Doing, v: { x: number; y: number; z: number }, to: number) {
    this.make()
    const flat = Math.hypot(v.x, v.z); this.speed = this.fresh ? flat : mix(this.speed, flat, 1 - Math.exp(-14 * dt))
    const speed = this.speed, name = d.act + (d.act === 'wall' ? d.side : '')
    this.still = d.act === 'run' && flat < 0.7 ? this.still + dt : 0
    const waits = this.still > 0.35, key = waits ? 'wait' : name
    if (key !== this.doing) { if (this.doing.startsWith('air') && d.act === 'run') this.dip = unit(-this.vy / 13); this.doing = key; this.t = 0; for (let i = 0; i < this.off.length; i++) this.off[i] = NaN }
    this.t += dt; this.vy = v.y; this.rise = this.fresh || !this.t ? v.y : mix(this.rise, v.y, 1 - Math.exp(-11 * dt)); this.dip *= Math.exp(-7 * dt)
    // it faces the way it goes, but on a wall or a ledge the way it looks
    const goes = d.act !== 'climb' && d.act !== 'grab' && flat > 1.5 ? Math.atan2(-v.x, -v.z) : d.yaw, want = waits ? to : goes
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), step = this.fresh ? turn : turn * (1 - Math.exp(-(waits ? 6 : 15) * dt))
    this.yaw += step; if (d.act === 'run' || d.act === 'wall') this.phase += (flat * dt) / (1.35 + speed * 0.225)

    const s = waits ? this.wait() : this.stance(d, { y: this.rise }, speed), p = s.pose, N = this.now, O = this.off
    // into a corner it leans, as anyone would
    const bank = d.act === 'run' && dt ? Math.max(-14, Math.min(14, (step / dt) * speed * 0.35)) : 0
    const next = new Float32Array(N.length)
    BONES.forEach((b, i) => { const a = p[b]; if (a) { next[i * 3] = a[0]; next[i * 3 + 1] = a[1] ?? 0; next[i * 3 + 2] = a[2] ?? 0 } })
    const at = BONES.length * 3; next[at] = s.hips ?? 0; next[at + 1] = s.tip ?? 0; next[at + 2] = s.lean ?? 0; next[at + 3] = s.x ?? 0; next[at + 4] = s.z ?? 0; next[at + 5] = bank
    const left = 1 - ease(this.t / (d.act === 'roll' ? 0.16 : waits ? 0.42 : 0.26))
    for (let i = 0; i < N.length; i++) {
      if (i === at && s.hips === undefined) { const h = Math.min(0.99, this.stand(N, speed, waits)); N[i] = this.fresh ? h : N[i] + Math.max(-4.5 * dt, Math.min(4.5 * dt, (h - N[i]) * (1 - Math.exp(-24 * dt)))); O[i] = 0; continue } // stood on the legs as they are by now, and never jolted
      if (this.fresh) O[i] = 0; else if (Number.isNaN(O[i])) O[i] = N[i] - next[i] // from wherever it was, into the new move
      if (i === at + 1 && Math.abs(O[i]) > 180) O[i] -= Math.sign(O[i]) * 360
      N[i] = i === at + 5 && !this.fresh ? mix(N[i], next[i], 1 - Math.exp(-8 * dt)) : next[i] + O[i] * left
    }
    this.fresh = false
    const B = this.runner!.bones; B.forEach((b, i) => b.rotation.set(N[i * 3] * D, N[i * 3 + 1] * D, N[i * 3 + 2] * D, 'YXZ'))
    B[0].position.set(N[at + 3], N[at], N[at + 4]); B[0].rotation.set((N[0] + N[at + 1]) * D, N[1] * D, (N[2] + N[at + 2] + N[at + 5]) * D, 'YXZ')
    this.group.rotation.y = this.yaw
  }

  /** How high the hips are with the lower foot on the floor, and a little spring between steps at speed. */
  private stand(a: Float32Array, speed: number, waits: boolean) {
    const reach = (t: number, s: number, f: number) => { const T = (a[t * 3] + a[0]) * D, S = T + a[s * 3] * D, F = S + a[f * 3] * D, an = 0.02 + THIGH * Math.cos(T) + SHIN * Math.cos(S); return an + Math.max(SOLE * Math.cos(F) + 0.17 * -Math.sin(F), SOLE * Math.cos(F) + 0.06 * Math.sin(F)) }
    const u = this.phase * 2, hop = waits ? 0 : Math.max(0, Math.sin((u - Math.floor(u) - 0.58) / 0.42 * Math.PI)) * 0.075 * unit((speed - 3) / 6)
    return Math.max(reach(10, 11, 12), reach(13, 14, 15)) + (u - Math.floor(u) > 0.58 ? hop : 0)
  }

  private stance(d: Doing, v: { y: number }, speed: number): Stance {
    const t = this.t, u = this.phase
    switch (d.act) {
      case 'run': {
        const k = ease((speed - 2) / 4), fast = unit((speed - 4) / 6), a = unit(speed / 1.6), dip = this.dip * 34, w = Math.sin(u * TAU + 0.5), o: Pose = {}
        for (const [q, T, S, F] of [[0, 'thighR', 'shinR', 'footR'], [0.5, 'thighL', 'shinL', 'footL']] as const) {
          const th = mix(walkThigh(u + q), thigh(u + q) * mix(0.8, 1.05, fast), k) * a, kn = mix(walkKnee(u + q), knee(u + q) * mix(0.8, 1.02, fast), k) * a
          o[T] = [th + dip, 0, (q ? -1 : 1) * 1.5]; o[S] = [-kn - dip * 2]; o[F] = [ankle(u + q) * k * a + dip * 0.9]
        }
        const lean = mix(3, 21, fast) + dip * 0.9
        o.hips = [-lean * 0.35, w * 7 * a]; o.spine = [-lean * 0.35 - dip * 0.3, -w * 7 * a]; o.chest = [-lean * 0.3, -w * 13 * k * a]; o.head = [lean * 0.8, w * 13 * k * a]
        // arms: elbows bent, driven back and through against the legs
        for (const q of [1, -1]) {
          const s = Math.cos(u * TAU + 0.35) * -q, amp = mix(18, 46, k) * a, bend = mix(14, 88, k) + (s > 0 ? 24 : -6) * Math.abs(s) * k
          o[q > 0 ? 'armR' : 'armL'] = [s * amp - 8 * k + dip * 0.4, 0, q * (8 + (s > 0 ? -4 : 8) * k)]; o[q > 0 ? 'foreR' : 'foreL'] = [bend, -q * -18 * k * unit(s)]
        }
        return { pose: o }
      }
      case 'tuck': return { hips: 0.98, pose: { hips: [-4], spine: [-16], chest: [-12], head: [18], thighR: [112, 0, 6], shinR: [-112], footR: [12], thighL: [104, 0, -6], shinL: [-120], footL: [12], armR: [46, 0, 34], foreR: [62], armL: [40, 0, -36], foreL: [64] } }
      case 'air': { // off one leg like a hurdler, then both reach for the roof
        const fall = ease((-v.y - 1) / 8), deep = ease((-v.y - 9) / 8), w = Math.sin(t * 9) * 10 * deep, m = (a: number, b: number) => mix(a, b, fall)
        const lead = Math.sin(u * TAU) > 0, A = lead ? 'R' : 'L', Z = lead ? 'L' : 'R', q = lead ? 1 : -1, o: Pose = { hips: [m(-10, -4), m(q * 8, 0)], spine: [m(-6, -10)], chest: [m(-4, -8), m(-q * 14, 0)], head: [m(12, 4)] }
        o[`thigh${A}`] = [m(78, 48), 0, q * 3]; o[`shin${A}`] = [m(-74, -42)]; o[`foot${A}`] = [m(6, 10)]; o[`thigh${Z}`] = [m(-26, 34), 0, -q * 4]; o[`shin${Z}`] = [m(-42, -38)]; o[`foot${Z}`] = [m(-30, 6)]
        o[`arm${Z}`] = [m(84, 40) + w, 0, -q * m(12, 58)]; o[`fore${Z}`] = [m(66, 40)]; o[`arm${A}`] = [m(-44, 26) - w, 0, q * m(22, 62)]; o[`fore${A}`] = [m(58, 36)]
        return { hips: 0.94, pose: o }
      }
      case 'slide': return { hips: 0.27, tip: 44, pose: { hips: [0, 10], spine: [-10], chest: [-14, -8], head: [-26], thighR: [48, 0, 4], shinR: [-14], footR: [18], thighL: [88, 0, -10], shinL: [-104], footL: [6], armR: [62, 0, 20], foreR: [44], armL: [-46, 0, -34], foreL: [16] } }
      case 'vault': { // one hand down, legs gathered through beside it
        const k = ease(t / 0.12)
        return { hips: mix(0.95, 1.05, k), lean: -16 * k, tip: -14 * k, pose: { spine: [-14], chest: [-10, 10], head: [24], thighR: [98, 0, 14], shinR: [-96], footR: [6], thighL: [82, 0, 12], shinL: [-108], footL: [4], armL: [20, 0, -20], foreL: [6], armR: [34, 0, 62], foreR: [44] } }
      }
      case 'grab': { // hands on the lip, a pull, then up and over it
        const k = ease(t / 0.42)
        return { hips: 0.93, z: mix(0.1, 0, k), tip: -mix(0, 24, k), pose: { spine: [-8], chest: [-6], head: [mix(26, 14, k)], thighR: [mix(24, 108, k)], shinR: [mix(-40, -112, k)], footR: [8], thighL: [mix(6, 12, k)], shinL: [mix(-24, -46, k)], footL: [-20], armR: [mix(168, 34, k), 0, mix(6, 18, k)], foreR: [mix(12, 52, k)], armL: [mix(168, 34, k), 0, -mix(6, 18, k)], foreL: [mix(12, 52, k)] } }
      }
      case 'climb': { // straight up it on the toes, hand over hand
        const a = t * TAU * 1.9, s = Math.sin(a), o: Pose = { hips: [-4, s * 5], spine: [-4], chest: [4, -s * 8], head: [20] }
        for (const q of [1, -1]) { const k = 0.5 + 0.5 * s * q, R = q > 0 ? 'R' : 'L'; o[`thigh${R}`] = [mix(8, 86, k), 0, q * 5]; o[`shin${R}`] = [-mix(26, 106, k)]; o[`foot${R}`] = [mix(-14, 14, k)]; o[`arm${R}`] = [mix(162, 92, k), 0, q * 10]; o[`fore${R}`] = [mix(14, 74, k)] }
        return { hips: 0.96, z: 0.08, pose: o }
      }
      case 'wall': { // feet on the wall, body hanging off it, one hand brushing along
        const q = d.side, r = this.stance({ ...d, act: 'run' }, v, Math.max(speed, 8)), o = r.pose, near = q > 0 ? 'R' : 'L', far = q > 0 ? 'L' : 'R'
        o[`arm${near}`] = [58, 0, q * 58]; o[`fore${near}`] = [34]; o[`arm${far}`] = [o[`arm${far}`]![0] * 0.5 + 12, 0, -q * 48]; o[`fore${far}`] = [54]; o.head = [8, 0, -q * 14]
        return { hips: 0.96, lean: q * 24, x: -q * 0.03, pose: o }
      }
      case 'zip': { const w = Math.sin(t * 3.1) * 4; return { hips: 1.02, tip: 10 + w, pose: { spine: [2], chest: [4], head: [6], thighR: [34 + w, 0, 2], shinR: [-46], footR: [-18], thighL: [18 - w, 0, -2], shinL: [-58], footL: [-22], armR: [172, 0, 4], foreR: [6], armL: [158, 0, -4], foreL: [12] } } }
      default: { // roll: over one shoulder, folded small, and out running
        const k = unit(t / (LAND.roll * 0.86)), fold = Math.sin(Math.PI * unit(k * 1.08)) ** 0.6, m = (b: number) => b * fold
        return { hips: mix(0.72, 0.36, fold), tip: -360 * ease(k), z: 0, pose: { hips: [0], spine: [m(-38)], chest: [m(-34), m(14)], head: [m(-38)], thighR: [mix(40, 122, fold)], shinR: [-mix(60, 128, fold)], footR: [8], thighL: [mix(10, 116, fold)], shinL: [-mix(50, 132, fold)], footL: [6], armR: [mix(40, 78, fold), 0, 14], foreR: [mix(60, 96, fold)], armL: [mix(40, 70, fold), 0, -14], foreL: [mix(60, 100, fold)] } }
      }
    }
  }

  /** Waiting for you: turned round to look, weight on one leg, and now and then a wave to come on. */
  private wait(): Stance {
    const t = this.t, b = Math.sin(t * 2.2), c = t % 4.2, on = ease((c - 0.5) / 0.35) * (1 - ease((c - 2.1) / 0.4)), w = Math.sin(c * 11) * on
    return { x: 0.02, pose: { hips: [0, 6, 3], spine: [-1 + b * 0.8, 0, -4], chest: [-2 + b, -6, 0], head: [2, 4 + b * 2, 2], thighR: [3, -8, 2], shinR: [-3], footR: [0], thighL: [10, 14, -7], shinL: [-20], footL: [10], armL: [-18, 0, -30], foreL: [58, 70], armR: [mix(4, 74, on), 0, mix(9, 30, on)], foreR: [mix(12, 88 + w * 30, on), 0, 0], handR: [mix(0, w * 30, on)] } }
  }
}
