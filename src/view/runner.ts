// A courier, head to foot: one skin over a skeleton. The shape is written as distances to simple solids melted together,
// and turned into a mesh the first time someone needs it, so there is nothing to download.
import * as THREE from 'three'
import { SHINY } from './body'

export const BONES = ['hips', 'spine', 'chest', 'head', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'] as const
export type Bone = typeof BONES[number]
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
export const HIP = 0.93, THIGH = 0.43, SHIN = 0.415, SOLE = 0.085
const ARM = 0.275, FORE = 0.25, OUT = 0.42 // how far the arms are held out while the skin is fitted
type P3 = [number, number, number]
/** Where each joint is from the one before it. Arms and legs hang straight down when nothing turns them. */
const AT: P3[] = [[0, HIP, 0], [0, 0.1, 0], [0, 0.19, 0], [0, 0.26, -0.005], [0.17, 0.175, 0.005], [0, -ARM, 0], [0, -FORE, 0], [-0.17, 0.175, 0.005], [0, -ARM, 0], [0, -FORE, 0], [0.088, -0.02, 0], [0, -THIGH, 0], [0, -SHIN, 0], [-0.088, -0.02, 0], [0, -THIGH, 0], [0, -SHIN, 0]]

const smooth = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
/** A tapering limb from a to b, `flat` thinner front to back. */
const cone = (a: P3, b: P3, ra: number, rb: number, flat = 1) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = (b[2] - a[2]) / flat, l = bx * bx + by * by + bz * bz
  return (x: number, y: number, z: number) => {
    const px = x - a[0], py = y - a[1], pz = (z - a[2]) / flat, h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l))
    return (Math.hypot(px - bx * h, py - by * h, pz - bz * h) - ra - (rb - ra) * h) * Math.min(1, flat)
  }
}
const box = (c: P3, s: P3, r: number, tilt = 0) => (x: number, y: number, z: number) => {
  const py = y - c[1], pz = z - c[2], co = Math.cos(tilt), si = Math.sin(tilt)
  const qx = Math.abs(x - c[0]) - s[0] + r, qy = Math.abs(py * co + pz * si) - s[1] + r, qz = Math.abs(pz * co - py * si) - s[2] + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
}
const egg = (c: P3, s: P3) => (x: number, y: number, z: number) => {
  const px = (x - c[0]) / s[0], py = (y - c[1]) / s[1], pz = (z - c[2]) / s[2], k = Math.hypot(px, py, pz)
  return (k - 1) * k / (Math.hypot(px / s[0], py / s[1], pz / s[2]) || 1)
}
/** What a part is made of. The shader reads these off the skin. */
const JACKET = 0, TROUSER = 1, HARD = 2, MASK = 3, SHOE = 4
interface Part { d: (x: number, y: number, z: number) => number; bone: number; is: number; melt: number }

function parts(): Part[] {
  const L: Part[] = [], add = (bone: Bone, is: number, melt: number, d: Part['d']) => L.push({ d, bone: BONES.indexOf(bone), is, melt })
  // trunk: narrow waist, jacket hem over the hips
  add('hips', TROUSER, 0.03, cone([0.05, 0.93, 0.012], [-0.05, 0.93, 0.012], 0.112, 0.112, 0.88))
  add('hips', JACKET, 0.018, cone([0, 0.955, 0.004], [0, 1.0, 0.004], 0.158, 0.146, 0.74))
  add('spine', JACKET, 0.04, cone([0, 1.02, 0], [0, 1.16, -0.004], 0.137, 0.142, 0.72))
  add('chest', JACKET, 0.05, cone([0, 1.2, -0.004], [0, 1.33, 0], 0.148, 0.158, 0.72))
  add('chest', JACKET, 0.05, cone([0.12, 1.385, 0.004], [-0.12, 1.385, 0.004], 0.07, 0.07))
  // the hood: a shell round a masked face, falling into a collar
  add('head', MASK, 0.004, egg([0, 1.598, -0.012], [0.082, 0.112, 0.096]))
  const shell = egg([0, 1.614, 0.004], [0.115, 0.142, 0.14]), inner = egg([0, 1.598, -0.05], [0.088, 0.118, 0.14]), peak = egg([0, 1.655, 0.105], [0.062, 0.072, 0.075])
  add('head', JACKET, 0.03, (x, y, z) => Math.max(smooth(shell(x, y, z), peak(x, y, z), 0.06), -inner(x, y, z)))
  add('chest', JACKET, 0.035, (x, y, z) => { const qy = y - 1.465 - z * 0.25; return Math.hypot(Math.hypot(x, z * 1.08) - 0.082, qy * 0.8) - 0.036 })
  // the courier's case
  add('chest', HARD, 0.004, box([0, 1.235, 0.158], [0.125, 0.172, 0.062], 0.03, -0.05))
  add('chest', HARD, 0.004, box([0, 1.2, 0.222], [0.088, 0.095, 0.022], 0.014, -0.05))
  for (const q of [1, -1]) {
    const R = q > 0, u: P3 = [q * 0.17, 1.395, 0.005], on = (s: number): P3 => [u[0] + q * Math.sin(OUT) * s, u[1] - Math.cos(OUT) * s, u[2]]
    add(R ? 'armR' : 'armL', JACKET, 0.035, cone(on(0.0), on(0.13), 0.066, 0.058)); add(R ? 'armR' : 'armL', JACKET, 0.02, cone(on(0.13), on(ARM), 0.057, 0.047))
    add(R ? 'foreR' : 'foreL', JACKET, 0.02, cone(on(ARM), on(ARM + 0.1), 0.047, 0.049)); add(R ? 'foreR' : 'foreL', JACKET, 0.012, cone(on(ARM + 0.1), on(ARM + 0.2), 0.049, 0.036))
    add(R ? 'foreR' : 'foreL', HARD, 0.003, cone(on(ARM + 0.212), on(ARM + 0.228), 0.036, 0.034))
    // a loose fist: palm, a roll of fingers, a thumb
    const h = on(ARM + FORE + 0.045), f = on(ARM + FORE + 0.088)
    add(R ? 'handR' : 'handL', MASK, 0.012, cone(on(ARM + FORE), h, 0.026, 0.036, 1.05)); add(R ? 'handR' : 'handL', MASK, 0.012, cone([f[0] - q * 0.008, f[1], f[2] - 0.026], [f[0] - q * 0.008, f[1], f[2] + 0.024], 0.026, 0.023))
    add(R ? 'handR' : 'handL', MASK, 0.01, cone([h[0] - q * 0.015, h[1] + 0.01, h[2] - 0.034], [f[0] - q * 0.028, f[1] + 0.008, f[2] - 0.036], 0.015, 0.012))
    if (!R) add('armL', HARD, 0.004, (x, y, z) => { const d = egg([u[0] - 0.02, u[1] + 0.0, u[2]], [0.082, 0.086, 0.084])(x, y, z); return Math.max(d, 1.36 - y, x + 0.165) })
    // loose at the thigh, gathered into the boot
    const x = q * 0.088, k = HIP - 0.02 - THIGH, an = k - SHIN
    add(R ? 'thighR' : 'thighL', TROUSER, 0.03, cone([x, HIP - 0.03, 0.006], [x * 1.03, HIP - 0.2, -0.004], 0.092, 0.081)); add(R ? 'thighR' : 'thighL', TROUSER, 0.03, cone([x * 1.03, HIP - 0.2, -0.004], [x, k, 0], 0.081, 0.06))
    add(R ? 'shinR' : 'shinL', TROUSER, 0.025, cone([x, k, 0], [x, k - 0.13, 0.014], 0.059, 0.064)); add(R ? 'shinR' : 'shinL', TROUSER, 0.02, cone([x, k - 0.13, 0.014], [x, an + 0.1, 0.006], 0.064, 0.047))
    add(R ? 'shinR' : 'shinL', HARD, 0.004, box([x, k + 0.002, -0.045], [0.043, 0.062, 0.024], 0.022, 0.05))
    add(R ? 'shinR' : 'shinL', SHOE, 0.006, cone([x, an + 0.03, 0.006], [x, an + 0.115, 0.004], 0.045, 0.052))
    if (R) add('thighR', HARD, 0.004, box([x + 0.082, HIP - 0.2, 0], [0.022, 0.062, 0.05], 0.014))
    add(R ? 'footR' : 'footL', SHOE, 0.03, cone([x, an - 0.012, 0.022], [x, an - 0.028, -0.085], 0.045, 0.04)); add(R ? 'footR' : 'footL', SHOE, 0.03, cone([x, an - 0.028, -0.085], [x * 0.98, an - 0.042, -0.155], 0.04, 0.03))
    add(R ? 'footR' : 'footL', HARD, 0.004, box([x, an - SOLE + 0.017, -0.055], [0.044, 0.017, 0.132], 0.014))
  }
  return L
}

let made: { g: THREE.BufferGeometry; inverse: THREE.Matrix4[] } | null = null
/** The skeleton as it stands while the skin is fitted. */
function frame() {
  const bones = BONES.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.set(...AT[i]); return b })
  bones.forEach((b, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(b) })
  bones[4].rotation.z = OUT; bones[7].rotation.z = -OUT; bones[0].updateMatrixWorld(true)
  return bones
}

function skin() {
  if (made) return made
  const L = parts(), H = 0.0142, lo: P3 = [-0.52, -0.06, -0.27], N = [74, 130, 40], [nx, ny, nz] = N
  // most parts are far from most places, so each block of the room keeps a list of the few that matter there
  const S = 4, bx = Math.ceil(nx / S), by = Math.ceil(ny / S), lists: Part[][] = [], F = new Float32Array(nx * ny * nz).fill(1)
  const melt = (l: Part[], x: number, y: number, z: number) => { let d = 9; for (const p of l) { const e = p.d(x, y, z); if (e < d + p.melt) d = smooth(d, e, p.melt) } return d }
  const cell = (q: number, o: number) => Math.floor((q - o) / H / S)
  const field = (x: number, y: number, z: number) => melt(lists[cell(x, lo[0]) + bx * (cell(y, lo[1]) + by * cell(z, lo[2]))] ?? L, x, y, z)
  for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const c: P3 = [lo[0] + (i + 1.5) * H, lo[1] + (j + 1.5) * H, lo[2] + (k + 1.5) * H], ds = L.map((p) => p.d(...c)), least = Math.min(...ds), l = L.filter((_, n) => ds[n] < Math.max(least, 0) + H * 14); lists.push(l)
    const far = Math.abs(least) > H * 7 && least > 0 || least < -H * 7
    for (let c = k; c < Math.min(nz, k + S); c++) for (let b = j; b < Math.min(ny, j + S); b++) for (let a = i; a < Math.min(nx, i + S); a++) F[a + nx * (b + ny * c)] = far ? least : melt(l, lo[0] + a * H, lo[1] + b * H, lo[2] + c * H)
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], nor: number[] = [], is: number[] = [], ji: number[] = [], jw: number[] = [], idx: number[] = [], at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const grad = (x: number, y: number, z: number) => { const e = 0.004, a = field(x + e, y - e, z - e), b = field(x - e, y - e, z + e), c = field(x - e, y + e, z - e), d = field(x + e, y + e, z + e), v = [a - b - c + d, -a - b + c + d, -a + b - c + d], l = Math.hypot(...v) || 1; return v.map((q) => q / l) }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0
    const c = (q: number) => F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))], c0 = c(0) < 0
    let mixed = false; for (let q = 1; q < 8; q++) if ((c(q) < 0) !== c0) { mixed = true; break }
    if (!mixed) continue
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) if (!(q & b)) { const a0 = c(q), a1 = c(q | b); if ((a0 < 0) === (a1 < 0)) continue; const t = a0 / (a0 - a1); sx += (q & 1) + (b === 1 ? t : 0); sy += (q >> 1 & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); n++ }
    let x = lo[0] + (i + sx / n) * H, y = lo[1] + (j + sy / n) * H, z = lo[2] + (k + sz / n) * H
    let g = grad(x, y, z); const d = Math.max(-H / 2, Math.min(H / 2, field(x, y, z))); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; g = grad(x, y, z)
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(...g)
    // it moves with the bones it is close to, and is made of whatever is nearest
    let near = 9, of = 0; const w = new Array(BONES.length).fill(9)
    for (const p of lists[cell(x, lo[0]) + bx * (cell(y, lo[1]) + by * cell(z, lo[2]))] ?? L) { const e = p.d(x, y, z); if (e < near) { near = e; of = p.is } if (e < w[p.bone]) w[p.bone] = e }
    const top = w.map((e, b) => [b, Math.exp(-(e - near) / 0.014)]).sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, t) => s + t[1], 0)
    is.push(of); for (const t of top) { ji.push(t[0]); jw.push(t[1] / all) }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = F[at(i, j, k)] < 0, quad = (b: boolean, p: number, q: number, r: number, s: number) => { if (a === b || Math.min(p, q, r, s) < 0) return; if (a) idx.push(p, q, r, p, r, s); else idx.push(p, r, q, p, s, r) }
    quad(F[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)])
    quad(F[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)])
    quad(F[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(is, 1))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4)); g.setIndex(idx)
  return (made = { g, inverse: frame().map((b) => b.matrixWorld.clone().invert()) })
}

/** Lit lines, drawn on the skin where it was fitted, so they stay sharp however near you are. */
const LINES = `
  float ln(float d, float w){ float a = fwidth(d) + 1e-5; return 1. - smoothstep(w - a, w + a, abs(d)); }
  float lit(vec3 p, float part){
    float L = 0.;
    if (part > 2.5 && part < 3.5 && p.y > 1.45) L = max(L, ln(p.y - 1.612 - abs(p.x) * .12, .0125) * step(p.z, -.03));
    if (part > 1.5 && part < 2.5 && p.z > .1 && p.y > 1.) { L = max(L, ln(abs(p.x) - .104, .0055) * step(1.09, p.y) * step(p.y, 1.385)); L = max(L, ln(p.y - 1.262, .006) * step(abs(p.x), .06)); L = max(L, ln(length((p.xy - vec2(0., 1.19)) * vec2(1., 1.)) - .034, .005)); }
    if (part > 3.5 || part > 1.5 && p.y < .1) L = max(L, ln(p.y - .04, .0055) * step(-.17, p.z));
    if (part < .5 && abs(p.x) > .25) L = max(L, ln(abs(p.x) * .4078 - p.y * .9131 + 1.2047 - .345, .005));
    if (part > .5 && part < 1.5 && p.y < .86) L = max(L, ln(p.z, .004) * step(.09, abs(p.x)) * step(.52, p.y));
    return L; }`

export interface Look { jacket: number; trouser: number; light: number; ghost?: boolean }

export class Runner {
  group = new THREE.Group()
  bones: THREE.Bone[]
  constructor(look: Look) {
    const { g, inverse } = skin()
    this.bones = frame()
    const holder = new THREE.Group(); holder.add(this.bones[0]); this.group.add(holder)
    const light = new THREE.Color(look.light), sk = new THREE.Skeleton(this.bones, inverse), put = (m: THREE.Material, order = 0) => { const s = new THREE.SkinnedMesh(g, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.renderOrder = order; this.group.add(s); return s }
    if (look.ghost) { // your best run is light, not a person: seen through, edges bright
      const u = { uLight: { value: light } }
      const vs = '#include <common>\n#include <skinning_pars_vertex>\nattribute float part; varying vec3 vN, vE, vB; varying float vP; void main(){ vB = position; vP = part;\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\nvN = transformedNormal; vE = -mvPosition.xyz; }'
      put(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }', colorWrite: false }), 5)
      put(new THREE.ShaderMaterial({
        uniforms: u, vertexShader: vs, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.AdditiveBlending,
        fragmentShader: `varying vec3 vN, vE, vB; varying float vP; uniform vec3 uLight; ${LINES}
          void main(){ float r = pow(1. - max(dot(normalize(vN), normalize(vE)), 0.), 2.); gl_FragColor = vec4(uLight * (.1 + r * .85 + lit(vB, vP) * .9), .85);
          #include <colorspace_fragment>
          }`,
      }), 6)
      return
    }
    const m = new THREE.MeshStandardMaterial({ roughness: 0.7 })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLight = { value: light }; sh.uniforms.uJacket = { value: new THREE.Color(look.jacket) }; sh.uniforms.uTrouser = { value: new THREE.Color(look.trouser) }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying vec3 vB; varying float vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position; vP = part;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vB; varying float vP; uniform vec3 uLight, uJacket, uTrouser; ${LINES}
        float ch(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973) * 7.); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float cn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(ch(i), ch(i + vec3(1, 0, 0)), f.x), mix(ch(i + vec3(0, 1, 0)), ch(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ch(i + vec3(0, 0, 1)), ch(i + vec3(1, 0, 1)), f.x), mix(ch(i + vec3(0, 1, 1)), ch(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float soft = 1. - step(1.5, vP); diffuseColor.rgb = vP < .5 ? uJacket : vP < 1.5 ? uTrouser : vP < 2.5 ? vec3(.045, .045, .06) : vP < 3.5 ? vec3(.02, .02, .03) : vec3(.05, .05, .07);
          float zipper = (1. - step(.5, vP)) * step(vB.z, 0.) * ln(vB.x, .003) * step(vB.y, 1.47); diffuseColor.rgb *= 1. - zipper * .8;
          if (vP < .5) diffuseColor.rgb = mix(diffuseColor.rgb, uTrouser, max(step(vB.y, .985) * step(abs(vB.x), .2), max(step(1.03, vB.y) * step(vB.y, 1.17 + abs(vB.x) * .4) * step(.1, abs(vB.x)) * step(abs(vB.x), .2), smoothstep(.0, .004, abs(vB.x) * .4078 - vB.y * .9131 + 1.2047 - .245) * step(.2, abs(vB.x)))) * .92);
          float fold = cn(vB * vec3(16., 34., 16.)) + cn(vB * vec3(40., 70., 40.) + 9.) * .35; diffuseColor.rgb *= mix(1., .7 + fold * .42, soft);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vP > 2.5 && vP < 3.5 ? .22 : vP > 1.5 && vP < 2.5 ? .42 : .8;')
        .replace('#include <normal_fragment_maps>', `{ float Hh = fold * .006 * soft; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1) * faceDirection;
          vec3 gr = sign(det) * (dFdx(Hh) * R1 + dFdy(Hh) * R2); normal = normalize(abs(det) * normal - gr); }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += uLight * lit(vB, vP) * 2.4 + diffuseColor.rgb * .14 + (uLight * .22 + diffuseColor.rgb * .3) * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 2.4);`)
    }
    SHINY.push(m); put(m).castShadow = true
  }
}
