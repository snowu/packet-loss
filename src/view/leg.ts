// A leg in one piece: thigh, knee and calf under cloth that bends with them, and the boot at the end.
import * as THREE from 'three'

export const THIGH = 0.44, SHIN = 0.44
const RINGS = 64, AROUND = 30, V = THREE.Vector3
const hump = (x: number, at: number, wide: number) => Math.exp(-((x - at) ** 2) / (wide * wide))
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Trousers: `t` runs from 0 at the hip to 1 at the ankle, `front` is 1 at the shin side and -1 at the calf. */
function girth(t: number, front: number, out: number) {
  const f = Math.max(0, front), b = Math.max(0, -front)
  let r = 0.094 - 0.030 * ease(0, 0.48, t) - 0.012 * ease(0.62, 0.95, t)
  r += f * (0.014 * hump(t, 0.2, 0.17) + 0.010 * hump(t, 0.5, 0.05)) + b * (0.010 * hump(t, 0.17, 0.15) + 0.022 * hump(t, 0.64, 0.12) - 0.006 * hump(t, 0.5, 0.05)) + Math.abs(out) * 0.004 * hump(t, 0.62, 0.12)
  // cloth: gathered behind the knee, bunched above the boot
  r += 0.0035 * Math.sin(t * 150 + front * 2.2) * hump(t, 0.5, 0.055) * (0.4 + b) + 0.0055 * Math.sin(t * 128 + out * 1.7) * ease(0.80, 0.9, t) * (1 - ease(0.955, 0.98, t)) + 0.0025 * Math.sin(t * 40 + out * 4 + front * 2) * ease(0.05, 0.2, t)
  return r + 0.004 * ease(0.78, 0.9, t) - 0.018 * ease(0.95, 1, t)
}

let shared: THREE.BufferGeometry | null = null
function trousers() {
  if (shared) return shared
  const pos: number[] = [], bone: number[] = [], wt: number[] = [], idx: number[] = [], whole = THIGH + SHIN
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS, y = -t * (whole - 0.03) + 0.04, w = ease(-THIGH + 0.075, -THIGH - 0.075, y)
    for (let j = 0; j <= AROUND; j++) { const a = (j / AROUND) * Math.PI * 2, r = girth(t, Math.cos(a), Math.sin(a)); pos.push(Math.sin(a) * r, y, -Math.cos(a) * r); bone.push(0, 1, 0, 0); wt.push(1 - w, w, 0, 0) }
  }
  const n = AROUND + 1
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) }
  const g = shared = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4)); g.setIndex(idx); g.computeVertexNormals()
  const nn = g.attributes.normal // close the seam at the front
  for (let i = 0; i <= RINGS; i++) { const a = i * n, b = a + AROUND, m = new V(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize(); nn.setXYZ(a, m.x, m.y, m.z); nn.setXYZ(b, m.x, m.y, m.z) }
  return g
}

export interface Stuff { cloth: THREE.Material; dark: THREE.Material; plate: THREE.Material; shoe: THREE.Material; rubber: THREE.Material; light: THREE.Material }

const rounded = (w: number, h: number, d: number, r: number) => {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r
  s.absarc(x, y, r, 0, Math.PI / 2, false); s.absarc(-x, y, r, Math.PI / 2, Math.PI, false); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2, false)
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 5 })
}

/** A high-topped running boot. The ankle is at the origin, the toe towards -z. */
function boot(m: Stuff) {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o }
  // rings from heel to toe: where, how wide, how low and how high
  const shell = (rows: [number, number, number, number][], mat: THREE.Material, square: number) => {
    const c = new THREE.CatmullRomCurve3(rows.map(([z, w]) => new V(z, w, 0))), d = new THREE.CatmullRomCurve3(rows.map(([z, , lo, hi]) => new V(z, lo, hi))), N = 30, M = 24, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= N; i++) { const a = c.getPoint(i / N), b = d.getPoint(i / N); for (let j = 0; j <= M; j++) { const t = (j / M) * Math.PI * 2, cx = Math.cos(t), sy = Math.sin(t), p = 2 / square; pos.push(Math.sign(cx) * Math.abs(cx) ** p * Math.max(0.001, a.y), (b.y + b.z) / 2 + Math.sign(sy) * Math.abs(sy) ** p * (b.z - b.y) / 2, -a.x) } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j; idx.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return add(geo, mat)
  }
  shell([[-0.066, 0.004, -0.045, 0.0], [-0.06, 0.028, -0.056, 0.05], [-0.02, 0.037, -0.058, 0.066], [0.03, 0.039, -0.058, 0.052], [0.08, 0.043, -0.058, 0.018], [0.13, 0.046, -0.058, -0.008], [0.17, 0.038, -0.057, -0.022], [0.19, 0.02, -0.055, -0.034], [0.196, 0.003, -0.05, -0.042]], m.shoe, 2.4)
  // a toe cap and a heel counter in another stuff, a hair prouder
  shell([[0.125, 0.0472, -0.057, -0.0045], [0.15, 0.0445, -0.057, -0.012], [0.175, 0.0375, -0.056, -0.0205], [0.193, 0.022, -0.054, -0.031], [0.2, 0.003, -0.05, -0.041]], m.dark, 2.4)
  shell([[-0.071, 0.004, -0.045, 0.0], [-0.063, 0.031, -0.056, 0.022], [-0.035, 0.0385, -0.057, 0.012], [-0.012, 0.0395, -0.057, -0.022]], m.dark, 2.4)
  // the sole: thick, stepped at the heel, with lugs
  shell([[-0.08, 0.01, -0.075, -0.052], [-0.07, 0.035, -0.082, -0.05], [-0.01, 0.042, -0.082, -0.052], [0.05, 0.042, -0.076, -0.053], [0.12, 0.051, -0.076, -0.052], [0.18, 0.042, -0.07, -0.048], [0.206, 0.018, -0.062, -0.043], [0.212, 0.003, -0.056, -0.047]], m.rubber, 4)
  for (let i = 0; i < 9; i++) if (i !== 3) add(new THREE.BoxGeometry(0.088 - Math.max(0, i - 6) * 0.014, 0.012, 0.014), m.dark, 0, -0.083 + (i > 3 ? 0.006 : 0), 0.055 - i * 0.027)
  for (const s of [-1, 1]) { const o = add(new THREE.BoxGeometry(0.002, 0.007, 0.062), m.light, s * 0.0425, -0.066, 0.02); o.rotation.y = s * -0.06 }
  // tongue, laces, a strap over the instep, a padded collar
  const tongue = add(rounded(0.05, 0.1, 0.008, 0.016), m.dark, 0, 0.055, -0.052); tongue.rotation.x = -0.62
  for (let i = 0; i < 5; i++) { const z = -0.038 - i * 0.0165, y = 0.058 - i * 0.0098; for (const s of [-1, 1]) { const l = add(new THREE.CapsuleGeometry(0.0031, 0.044, 3, 6).rotateZ(Math.PI / 2), m.rubber, 0, y + 0.0045, z); l.rotation.y = s * 0.33 } }
  const strap = add(new THREE.TorusGeometry(0.043, 0.0085, 6, 26, Math.PI).scale(1, 0.78, 1.7), m.dark, 0, -0.006, -0.082); strap.rotation.x = -0.55
  add(new THREE.TorusGeometry(0.0375, 0.011, 10, 28).rotateX(Math.PI / 2).scale(1, 1, 1.2), m.dark, 0, 0.066, 0.012)
  add(new THREE.CylinderGeometry(0.037, 0.036, 0.05, 24, 1, true).scale(1, 1, 1.18), m.shoe, 0, 0.045, 0.012)
  const pull = add(new THREE.TorusGeometry(0.012, 0.0028, 6, 14), m.light, 0, 0.075, 0.062); pull.rotation.y = Math.PI / 2
  return g
}

export class Leg {
  group = new THREE.Group()
  private hip = new THREE.Bone()
  private knee = new THREE.Bone()
  foot: THREE.Group
  private basis = new THREE.Matrix4()

  constructor(side: number, m: Stuff) {
    const skin = new THREE.SkinnedMesh(trousers(), m.cloth), rest = [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, THIGH, 0)]
    skin.bind(new THREE.Skeleton([this.hip, this.knee], rest), new THREE.Matrix4()); skin.frustumCulled = false
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.094, 28, 14), m.cloth); top.position.y = 0.03; this.hip.add(top) // closed at the hip, whichever way it swings
    this.foot = boot(m)
    this.group.add(skin, this.hip, this.knee, this.foot)
    // the pad: three plates, the middle one over the kneecap
    const pad = (y: number, w: number, h: number, z: number, tilt: number, mat: THREE.Material) => { const g = rounded(w, h, 0.007, 0.018), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (p.getX(i) ** 2) * 9); g.computeVertexNormals(); const o = new THREE.Mesh(g.rotateY(Math.PI).rotateX(tilt), mat); o.position.set(0, y, z); this.knee.add(o) }
    pad(0.004, 0.088, 0.082, -0.077, 0.05, m.plate); pad(-0.07, 0.074, 0.05, -0.069, -0.12, m.dark); pad(0.066, 0.076, 0.042, -0.068, 0.35, m.dark)
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.004, 0.003), m.light); glow.position.set(0, -0.012, -0.088); this.knee.add(glow)
    const ring = (r: number, h: number, y: number, to: THREE.Object3D, mat: THREE.Material, deep = 1) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, true).scale(1, 1, deep), mat); o.position.y = y; to.add(o) }
    ring(0.0715, 0.016, -0.075, this.knee, m.dark, 1.12); ring(0.0615, 0.02, -0.325, this.knee, m.dark)
    if (side > 0) { // a pouch on a strap
      ring(0.0935, 0.02, -0.16, this.hip, m.dark, 1.08); ring(0.088, 0.02, -0.235, this.hip, m.dark, 1.08)
      const p = new THREE.Mesh(rounded(0.1, 0.13, 0.026, 0.014).rotateY(Math.PI / 2), m.dark); p.position.set(0.083, -0.195, 0.004); this.hip.add(p)
      const flap = new THREE.Mesh(rounded(0.104, 0.045, 0.004, 0.012).rotateY(Math.PI / 2), m.plate); flap.position.set(0.112, -0.152, 0.004); this.hip.add(flap)
    }
    this.group.traverse((o) => { o.frustumCulled = false })
  }

  /** Points in the body's space; `ahead` is which way the knee faces. */
  set(root: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3, ahead: THREE.Vector3) {
    for (const [b, from, to] of [[this.hip, root, mid], [this.knee, mid, end]] as const) {
      const y = from.clone().sub(to).normalize(), x = new V().crossVectors(ahead, y).normalize(), z = new V().crossVectors(x, y)
      b.quaternion.setFromRotationMatrix(this.basis.makeBasis(x, y, z)); b.position.copy(from)
    }
    this.foot.position.copy(end)
  }
}

/** Hips and jacket, for when you look down. Its foot is the waist, y up to the chest. */
export function torso(m: Stuff, jacket: THREE.Material) {
  const g = new THREE.Group(), pts = (rows: [number, number][]) => new THREE.CatmullRomCurve3(rows.map(([r, y]) => new V(r, y, 0))).getPoints(26).map((p) => new THREE.Vector2(p.x, p.y))
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.frustumCulled = false; g.add(o); return o }
  add(new THREE.LatheGeometry(pts([[0.02, -0.12], [0.12, -0.1], [0.165, -0.02], [0.155, 0.06]]), 36).scale(1, 1, 0.72), m.cloth)
  add(new THREE.LatheGeometry(pts([[0.158, 0.05], [0.166, 0.07], [0.15, 0.13], [0.152, 0.24], [0.17, 0.36], [0.15, 0.46]]), 40).scale(1, 1, 0.68), jacket)
  add(new THREE.CylinderGeometry(0.163, 0.166, 0.032, 40, 1, true).scale(1, 1, 0.72), m.dark, 0, 0.045)
  add(rounded(0.05, 0.034, 0.006, 0.006), m.plate, 0, 0.045, -0.128).rotation.y = Math.PI
  add(new THREE.BoxGeometry(0.007, 0.34, 0.004), m.plate, 0, 0.25, -0.114)
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.004, 0.13, 0.004), m.light, s * 0.075, 0.25, -0.095).rotation.z = s * -0.12; add(rounded(0.06, 0.075, 0.02, 0.01), m.dark, s * 0.125, 0.02, -0.078).rotation.y = Math.PI + s * 0.75 }
  return g
}
