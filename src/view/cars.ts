// The traffic: low cars, vans and cabs that hover along the lanes, a hundred odd triangles each. Mostly seen from far above or
// from right below, so the lights have to say which way one is going. Never red: red is for the way on. And a few you see less often:
// the police, a trauma unit, and a hauler as long as a house, high up and slow.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U } from './surface'

/** What a face is: painted, dark (glass and trim), or one of the lights. */
const PAINT = 0, DARK = 1, HEAD = 2, TAIL = 3, NEON = 4, SIGN = 5, FLASH = 6, BACK = 7, WHITE = 8, CRATE = 9, OCHRE = 10 // FLASH and BACK blink by turns
/** 0 keeps the blinking lights on instead, for whoever has flashes turned off. */
export const BLINK = { value: 1 }
type Ring = [z: number, pts: [x: number, y: number][]]

/** Skin over a row of outlines, front to back, each half an outline from the bottom up, closed at both ends. */
function skin(part: number, rings: Ring[]) {
  const p: number[] = [], all = rings.map(([z, half]) => [...half.map(([x, y]) => [x, y, z]), ...half.slice().reverse().map(([x, y]) => [-x, y, z])]), n = all[0].length
  const tri = (a: number[], b: number[], c: number[]) => p.push(...a, ...b, ...c)
  for (let k = 1; k < all.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = all[k - 1], b = all[k]; tri(a[i], a[j], b[i]); tri(a[j], b[j], b[i]) }
  for (let i = 1; i < n - 1; i++) { const a = all[0], b = all[all.length - 1]; tri(a[0], a[i + 1], a[i]); tri(b[0], b[i], b[i + 1]) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return mark(g, part)
}
function mark(g: THREE.BufferGeometry, part: number) {
  const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); o.computeVertexNormals()
  o.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(o.attributes.position.count).fill(part), 1)); return o
}
const box = (part: number, x: number, y: number, z: number, w: number, h: number, d: number) => mark(new THREE.BoxGeometry(w, h, d).translate(x, y, z), part)
/** A flat light, turned to face down (or up). */
const pane = (part: number, x: number, y: number, z: number, w: number, d: number, up = false) => mark(new THREE.PlaneGeometry(w, d).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(x, y, z), part)
const both = (f: (s: number) => THREE.BufferGeometry) => [f(-1), f(1)]

/** All of them point along -z. */
function shapes() {
  const pods = (z0: number, z1: number, x: number) => [z0, z1].flatMap((z) => both((s) => pane(NEON, s * x, 0.05, z, 0.5, 0.85)))
  const low = [
    skin(PAINT, [[-2.35, [[0.55, 0.3], [0.8, 0.38], [0.62, 0.5]]], [-1.5, [[0.75, 0.1], [1.02, 0.42], [0.82, 0.7]]], [1.35, [[0.75, 0.1], [1.05, 0.46], [0.86, 0.82]]], [2.3, [[0.6, 0.32], [0.92, 0.55], [0.78, 0.84]]]]),
    skin(DARK, [[-1.15, [[0.72, 0.7], [0.7, 0.73]]], [-0.2, [[0.8, 0.74], [0.56, 1.22]]], [0.75, [[0.8, 0.78], [0.54, 1.24]]], [1.85, [[0.74, 0.8], [0.68, 0.84]]]]),
    ...both((s) => box(HEAD, s * 0.55, 0.47, -2.24, 0.5, 0.1, 0.3)), box(TAIL, 0, 0.66, 2.3, 1.6, 0.1, 0.1), ...pods(-1.25, 1.25, 0.72),
    ...both((s) => box(PAINT, s * 0.82, 0.98, 2.05, 0.06, 0.34, 0.55)),
  ]
  const cab = [
    skin(PAINT, [[-2.2, [[0.6, 0.25], [0.88, 0.4], [0.74, 0.62]]], [-1.4, [[0.8, 0.1], [1.05, 0.45], [0.9, 0.84]]], [1.7, [[0.8, 0.1], [1.05, 0.45], [0.92, 0.88]]], [2.25, [[0.66, 0.3], [0.94, 0.5], [0.84, 0.84]]]]),
    skin(DARK, [[-1.2, [[0.82, 0.82], [0.8, 0.85]]], [-0.6, [[0.86, 0.84], [0.68, 1.38]]], [1.25, [[0.86, 0.86], [0.68, 1.4]]], [1.9, [[0.82, 0.86], [0.76, 0.9]]]]),
    pane(PAINT, 0, 1.42, 0.35, 1.2, 1.5, true), box(SIGN, 0, 1.53, 0.1, 0.8, 0.22, 0.28),
    ...both((s) => box(HEAD, s * 0.64, 0.52, -2.14, 0.36, 0.15, 0.24)), ...both((s) => box(TAIL, s * 0.66, 0.66, 2.24, 0.36, 0.16, 0.1)), ...pods(-1.2, 1.3, 0.76),
  ]
  const van = [
    skin(PAINT, [[-2.7, [[0.8, 0.25], [1.05, 0.5], [0.95, 0.95]]], [-1.75, [[0.9, 0.1], [1.15, 0.5], [0.95, 2.05]]], [2.6, [[0.9, 0.1], [1.15, 0.5], [1, 2.15]]], [2.8, [[0.8, 0.3], [1.05, 0.5], [0.9, 2.0]]]]),
    skin(DARK, [[-2.74, [[0.88, 0.98], [0.86, 1.02]]], [-1.98, [[1.02, 1.0], [0.84, 1.92]]]]),
    ...both((s) => box(DARK, s * 0.97, 1.42, -1.05, 0.16, 0.5, 0.8)),
    ...both((s) => box(HEAD, s * 0.72, 0.6, -2.66, 0.4, 0.14, 0.24)), ...both((s) => box(TAIL, s * 0.92, 1.3, 2.76, 0.12, 0.9, 0.12)), ...pods(-1.7, 1.9, 0.85),
    ...both((s) => box(NEON, s * 1.09, 1.35, 0.7, 0.05, 0.09, 3)), box(DARK, 0, 2.2, 1.3, 1.1, 0.22, 1.2),
  ]
  const police = [
    skin(PAINT, [[-2.6, [[0.6, 0.28], [0.9, 0.4], [0.72, 0.58]]], [-1.5, [[0.8, 0.08], [1.1, 0.44], [0.9, 0.78]]], [1.7, [[0.8, 0.08], [1.12, 0.48], [0.94, 0.88]]], [2.5, [[0.66, 0.3], [0.98, 0.55], [0.84, 0.88]]]]),
    skin(DARK, [[-1.3, [[0.8, 0.77], [0.78, 0.8]]], [-0.5, [[0.86, 0.8], [0.64, 1.3]]], [0.9, [[0.86, 0.84], [0.62, 1.32]]], [1.9, [[0.8, 0.86], [0.74, 0.9]]]]),
    ...both((s) => box(WHITE, s * 1.03, 0.5, 0.15, 0.14, 0.34, 1.7)), // the doors
    box(DARK, 0, 1.36, 0.2, 1.3, 0.08, 0.4), box(FLASH, -0.38, 1.46, 0.2, 0.52, 0.16, 0.3), box(BACK, 0.38, 1.46, 0.2, 0.52, 0.16, 0.3),
    box(FLASH, -0.22, 0.42, -2.58, 0.3, 0.1, 0.1), box(BACK, 0.22, 0.42, -2.58, 0.3, 0.1, 0.1), pane(FLASH, -0.3, 0.05, 0, 0.42, 1.1), pane(BACK, 0.3, 0.05, 0, 0.42, 1.1),
    ...both((s) => box(HEAD, s * 0.62, 0.46, -2.44, 0.42, 0.11, 0.3)), box(TAIL, 0, 0.72, 2.48, 1.7, 0.09, 0.1), ...pods(-1.5, 1.5, 0.76),
    ...both((s) => box(PAINT, s * 0.88, 1.06, 2.2, 0.07, 0.42, 0.6)),
  ]
  const cross = (up: boolean, y: number, z: number, l: number) => [pane(SIGN + 6, 0, y, z, l / 3, l, up), pane(SIGN + 6, 0, y, z, l, l / 3, up)]
  const trauma = [
    skin(WHITE, [[-3.5, [[0.7, 0.4], [1.0, 0.62], [0.8, 0.9]]], [-2.2, [[1.0, 0.1], [1.4, 0.7], [1.05, 1.95]]], [2.6, [[1.0, 0.1], [1.45, 0.7], [1.15, 2.15]]], [3.4, [[0.8, 0.5], [1.15, 0.9], [0.9, 1.9]]]]),
    skin(DARK, [[-3.42, [[0.84, 0.9], [0.8, 0.95]]], [-2.35, [[1.08, 0.98], [0.9, 1.86]]]]),
    // four engines on short arms, so that you know it from below at once
    ...[-1.9, 2.1].flatMap((z) => both((s) => skin(PAINT, [[z - 1, [[s * 0.2, 0.62], [s * 0.36, 0.8], [s * 0.2, 1.0]]], [z - 0.7, [[s * 0.42, 0.45], [s * 0.56, 0.8], [s * 0.42, 1.18]]], [z + 0.9, [[s * 0.38, 0.5], [s * 0.5, 0.8], [s * 0.38, 1.12]]]]).translate(s * 2.15, 0, 0))),
    ...[-1.9, 2.1].flatMap((z) => [box(DARK, 0, 0.82, z, 3.8, 0.22, 0.6), ...both((s) => pane(NEON, s * 2.15, 0.42, z, 0.62, 1.3))]),
    ...cross(true, 2.2, 0.6, 1.7), ...cross(false, 0.06, 0.2, 1.7), ...both((s) => box(PAINT, s * 1.36, 1.0, 0.4, 0.1, 0.3, 4.2)),
    box(FLASH, -0.55, 2.12, -1.9, 0.6, 0.18, 0.3), box(BACK, 0.55, 2.12, -1.9, 0.6, 0.18, 0.3), box(BACK, -0.75, 2.2, 2.4, 0.3, 0.18, 0.3), box(FLASH, 0.75, 2.2, 2.4, 0.3, 0.18, 0.3),
    ...both((s) => box(HEAD, s * 0.68, 0.62, -3.4, 0.4, 0.16, 0.3)), ...both((s) => box(TAIL, s * 0.98, 1.2, 3.3, 0.14, 0.7, 0.2)),
  ]
  const hauler = [
    skin(PAINT, [[-14, [[1.0, 1.0], [1.7, 1.7], [1.2, 2.6]]], [-12.2, [[1.6, 0.2], [2.4, 1.6], [1.7, 4.4]]], [-8.6, [[1.6, 0.2], [2.5, 1.6], [1.9, 4.8]]], [-8, [[1.4, 0.6], [2.0, 1.6], [1.6, 4.2]]]]),
    skin(DARK, [[-13.95, [[1.28, 2.5], [1.24, 2.6]]], [-12.5, [[1.86, 3.0], [1.66, 4.1]]]]),
    box(DARK, 0, 0.9, 1.6, 2.2, 1, 20), // the spine, and what hangs on it
    ...[-5, 0.6, 6.2].flatMap((z, k) => [box([CRATE, OCHRE, CRATE][k], -1.3, 2.75, z, 2.4, 2.6, 5.2), box([OCHRE, CRATE, PAINT][k], 1.3, 2.75, z, 2.4, 2.6, 5.2)]), box(PAINT, -1.3, 5.4, 0.6, 2.4, 2.6, 5.2), box(OCHRE, 1.3, 5.4, 6.2, 2.4, 2.6, 5.2),
    skin(PAINT, [[9.4, [[1.5, 0.2], [2.4, 1.7], [1.8, 4.4]]], [12.6, [[1.5, 0.2], [2.4, 1.7], [1.8, 4.9]]], [13.8, [[1.1, 0.9], [1.8, 1.8], [1.3, 3.9]]]]),
    ...[-10.4, 11].flatMap((z) => both((s) => skin(DARK, [[z - 2.2, [[-0.6, 0.6], [-0.8, 1.2], [-0.5, 1.9]]], [z + 2.2, [[-0.7, 0.4], [-0.9, 1.2], [-0.6, 2.1]]]]).translate(s * 2.7, 0, 0))),
    ...[-10.4, 11].flatMap((z) => both((s) => pane(NEON, s * 2.7, 0.36, z, 1.1, 3.4))), ...both((s) => box(NEON, s * 1.15, 0.45, 1, 0.16, 0.16, 17)),
    ...both((s) => box(HEAD, s * 1.1, 1.75, -13.85, 0.8, 0.3, 0.5)), ...both((s) => box(TAIL, s * 1.2, 2.7, 13.7, 0.3, 1.5, 0.3)), box(FLASH, 0, 5, -9.6, 0.4, 0.3, 0.4), box(BACK, 0, 5.05, 12, 0.4, 0.3, 0.4),
  ]
  return [low, van, cab, police, trauma, hauler].map((l) => mergeGeometries(l))
}

/** Lit like the rest of the town, with its lights drawn a little larger from far off, so that a car never quite goes out. */
export function metal() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uBlink = BLINK
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 aNeon; varying float vPart; varying vec3 vNeon; varying float vUp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = aPart; vNeon = aNeon; vUp = normal.y;
        if (aPart > 1.5 && (aPart < 7.5 || aPart > 10.5)) transformed += normal * min(.22, max(0., distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition) - 40.) * .0016);`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uBlink; float turn(float o){ float p = fract(uTime * 1.2 + o); return mix(.7, smoothstep(0., .08, p) * smoothstep(.5, .4, p), uBlink); }\nvarying float vPart; varying vec3 vNeon; varying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat part = floor(vPart + .5); if (part > .5) diffuseColor.rgb = part < 1.5 ? vec3(.035, .04, .075) : part > 7.5 && part < 10.5 ? (part < 8.5 ? vec3(.78, .82, .9) : part < 9.5 ? vec3(.05, .24, .3) : vec3(.5, .27, .06)) : vec3(0.);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += part < .5 ? diffuseColor.rgb * (.16 + .16 * vUp) + vNeon * .1 * max(0., -vUp) : part < 1.5 ? vec3(.01, .02, .05) + vNeon * .05 * max(0., vUp)
        : part < 2.5 ? vec3(2., 1.85, 1.5) : part < 3.5 ? vec3(1.7, .62, .1) : part < 4.5 ? vNeon * 1.5 : part < 5.5 ? vec3(1.7, 1.2, .35) : part < 6.5 ? mix(vNeon, vec3(1.), .15) * (.1 + 2.6 * turn(0.)) : part < 7.5 ? mix(vNeon, vec3(1.), .6) * (.1 + 2. * turn(.5))
        : part < 10.5 ? diffuseColor.rgb * (.2 + .16 * vUp) + vNeon * .06 * max(0., -vUp) : vNeon * 1.4;`)
  }
  return m
}
/** What the lamps throw ahead: seen from the roofs it is most of what a car is. */
export const beams = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vUv; varying float vFar; void main(){ vUv = uv; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.); vFar = length(v.xyz); gl_Position = projectionMatrix * v; }',
  fragmentShader: `varying vec2 vUv; varying float vFar; void main(){ float w = mix(.28, 1., vUv.y), x = abs(vUv.x * 2. - 1.) / w, k = smoothstep(1., .1, x) * pow(1. - vUv.y, 1.7) * smoothstep(0., .04, vUv.y);
    gl_FragColor = vec4(vec3(1., .86, .6) * .42 * k * exp(-vFar * .004), 1.);
    #include <colorspace_fragment>
  }`,
})

const PAINTS = [0x3a3f78, 0x6b3a8a, 0x23708a, 0xc9c6de, 0x2a2c46, 0x5a4a9a, 0x3c8a80], CAB = 0xe0a12c, KIND = [0, 1, 0, 2, 0, 0, 1, 2]
/** The rare ones: how many, how fast, how long, and their colours. */
export const RARE = [{ kind: 3, n: 5, v: 27, l: 6, color: 0x1b2350, neon: 0x2f6bff }, { kind: 4, n: 3, v: 25, l: 8, color: 0x1f9c86, neon: 0x35ffc0 }, { kind: 5, n: 4, v: 5.5, l: 30, color: 0x3a3f6a, neon: 0xffb545 }]
const NOSE = [0, 0.4, 0, 0.3, 1.2, 11.6] // how much further forward the lamps are than on a low car
interface Car { x: number; z: number; y: number; along: boolean; v: number }
export interface Lane { x: number; z: number; y: number; along: boolean; dir: number }

export class Cars {
  group = new THREE.Group()
  private at: Car[][] = [[], [], [], [], [], []]
  private meshes: THREE.InstancedMesh[]
  private light: THREE.InstancedMesh
  private geo: THREE.BufferGeometry[]

  /** `lane`: somewhere for one to drive. `wide`: how far on the same traffic comes again, or 0 if it stays put. */
  constructor(n: number, lane: (i: number, rare?: number) => Lane, rnd: () => number, neon: number[], private wide: number, paint: THREE.Material, beam: THREE.Material) {
    const taken = new Map<string, number[]>(), c = new THREE.Color(), looks: { color: number; neon: number }[][] = [[], [], [], [], [], []], rare = RARE.flatMap((o) => Array<(typeof RARE)[0]>(o.n).fill(o))
    for (let i = 0; i < n + rare.length; i++) {
      const own = rare[i - n], gap = own ? own.l + 6 : 11, q = lane(i, own?.kind), key = `${q.along} ${q.dir} ${Math.round(q.along ? q.z : q.x)} ${Math.round(q.y)}`, others = taken.get(key) ?? []; taken.set(key, others)
      // one speed to a lane, and room between them, so that none drives through another
      const apart = (a: number, b: number) => { const d = Math.abs(a - b); return wide ? Math.min(d % wide, wide - d % wide) : d }
      let p = 0, tries = 0; do p = (q.along ? q.x : q.z) + rnd() * 400; while (others.some((o) => apart(o, p) < gap) && ++tries < 14)
      if (tries >= 14) continue
      others.push(p)
      let h = 7; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 997
      const kind = own?.kind ?? KIND[Math.floor(rnd() * KIND.length)]
      this.at[kind].push({ x: q.along ? p : q.x, z: q.along ? q.z : p, y: q.y, along: q.along, v: q.dir * (own?.v ?? 11 + (h / 997) * 12) })
      looks[kind].push(own ?? { color: kind === 2 ? CAB : PAINTS[Math.floor(rnd() * PAINTS.length)], neon: neon[Math.floor(rnd() * neon.length)] })
    }
    this.geo = shapes()
    this.meshes = this.geo.map((g, k) => {
      const list = looks[k], mesh = new THREE.InstancedMesh(g, paint, list.length), glow = new Float32Array(list.length * 3)
      list.forEach((l, i) => { mesh.setColorAt(i, c.setHex(l.color)); c.setHex(l.neon).toArray(glow, i * 3) })
      g.setAttribute('aNeon', new THREE.InstancedBufferAttribute(glow, 3)); return mesh
    })
    const flat = new THREE.PlaneGeometry(6, 13).rotateX(-Math.PI / 2).translate(0, 0.35, -8.7); this.geo.push(flat)
    this.light = new THREE.InstancedMesh(flat, beam, this.at.reduce((a, l) => a + l.length, 0)); this.light.renderOrder = 1
    for (const m of [...this.meshes, this.light]) { m.frustumCulled = false; this.group.add(m) }
  }

  update(t: number, eye: { x: number; z: number }) {
    const lit = this.light.instanceMatrix.array as Float32Array, w = this.wide; let n = 0
    this.at.forEach((list, k) => {
      const a = this.meshes[k].instanceMatrix.array as Float32Array
      list.forEach((c, i) => {
        const o = ((c.v * t) % 400 + 400) % 400 - 200, s = Math.min(1, (200 - Math.abs(o)) / 14) // out of sight before it starts over
        let x = c.along ? c.x + o : c.x, z = c.along ? c.z : c.z + o
        if (w) { x += Math.round((eye.x - x) / w) * w; z += Math.round((eye.z - z) / w) * w }
        const d = c.v > 0 ? s : -s, y = c.y + Math.sin(t * 0.9 + c.x + c.z) * 0.16
        // turned so that its nose, -z, points the way it goes
        const m = c.along ? [0, 0, d, 0, 0, s, 0, 0, -d, 0, 0, 0, x, y, z, 1] : [-d, 0, 0, 0, 0, s, 0, 0, 0, 0, -d, 0, x, y, z, 1]
        a.set(m, i * 16); m[12] -= m[8] * NOSE[k]; m[14] -= m[10] * NOSE[k]; lit.set(m, n++ * 16)
      })
      this.meshes[k].instanceMatrix.needsUpdate = true
    })
    this.light.instanceMatrix.needsUpdate = true
  }

  dispose() { for (const o of [...this.geo, ...this.meshes, this.light]) o.dispose() }
}
