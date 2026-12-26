// Data packets to find, each under a thin shaft of light you can see from roofs away, and the red rings to take them to.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { World } from '../sim/world'
import { City } from '../sim/city'
import { RED } from './scene'
import { U } from './surface'

const COLOR = new THREE.Color(0x35f0ff)

export class PacketView {
  group = new THREE.Group()
  private core: THREE.InstancedMesh
  private cage: THREE.InstancedMesh
  private shaft: THREE.InstancedMesh
  private homes: THREE.InstancedMesh
  private rings: THREE.InstancedMesh[] = []
  private lit: (n: number) => boolean = () => true
  private burst: THREE.Points
  private pop = 9
  private size: number[]
  private owned: { dispose(): void }[] = []
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private k = new THREE.Vector3()

  constructor(private w: World) {
    const vast = w instanceof City, n = vast ? 64 : w.packets.length, own = <T extends { dispose(): void }>(o: T) => { this.owned.push(o); return o }
    this.size = w.packets.map(() => 1)
    const bright = own(new THREE.MeshBasicMaterial({ color: COLOR.clone().multiplyScalar(1.9) })), dark = own(new THREE.MeshLambertMaterial({ color: 0x1b2540, emissive: 0x0c4a58 }))
    // a lit core in a frame of bars, like a crate for something precious
    const bars: THREE.BufferGeometry[] = []
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const axis of [0, 1, 2]) { const g = new THREE.BoxGeometry(axis === 0 ? 0.52 : 0.045, axis === 1 ? 0.52 : 0.045, axis === 2 ? 0.52 : 0.045); g.translate(axis === 0 ? 0 : a * 0.24, axis === 1 ? 0 : (axis === 0 ? a : b) * 0.24, axis === 2 ? 0 : b * 0.24); bars.push(g) }
    const core = own(mergeGeometries([new THREE.OctahedronGeometry(0.17), new THREE.TorusGeometry(0.2, 0.012, 6, 28).toNonIndexed()].map((g) => g.index ? g.toNonIndexed() : g))), cage = own(mergeGeometries(bars))
    this.core = new THREE.InstancedMesh(core, bright, n); this.cage = new THREE.InstancedMesh(cage, dark, n)
    const beam = (color: THREE.Color, r: number, h: number, power: number, count: number) => new THREE.InstancedMesh(own(new THREE.CylinderGeometry(r, r, h, 12, 1, true).translate(0, h / 2, 0)), own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: color.clone().multiplyScalar(power) }, uTime: U.uTime },
      vertexShader: 'varying float h, a; varying vec3 n, e; void main(){ h = uv.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vec4 v = viewMatrix * w; n = normalize(normalMatrix * mat3(instanceMatrix) * normal); e = normalize(v.xyz); a = length(instanceMatrix[0].xyz) * smoothstep(2.5, 11., -v.z); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying float h, a; varying vec3 n, e; uniform vec3 col; uniform float uTime; void main(){ float s = abs(dot(normalize(n), normalize(e))); float dash = .75 + .25 * step(.5, fract(h * 26. - uTime * .7)); gl_FragColor = vec4(col * s * s * dash * a * pow(1. - h, 1.6), 1.);\n#include <colorspace_fragment>\n}',
    })), count)
    this.shaft = beam(COLOR, 0.16, 26, 0.55, n)
    const red = new THREE.Color(RED), ring = own(new THREE.RingGeometry(1.75, 2, 56).rotateX(-Math.PI / 2)), dot = own(new THREE.RingGeometry(0.45, 0.62, 40).rotateX(-Math.PI / 2)), paint = own(new THREE.MeshBasicMaterial({ color: red.clone().multiplyScalar(1.3) }))
    const homes = this.homes = beam(red, 0.5, 44, 0.5, vast ? 32 : w.homes.length)
    for (const g of [ring, dot]) { const o = new THREE.InstancedMesh(g, paint, vast ? 32 : w.homes.length); o.frustumCulled = false; this.group.add(o); this.rings.push(o); this.owned.push(o) }
    this.place()
    const at = new Float32Array(48 * 3), dir = new Float32Array(48 * 3)
    for (let i = 0; i < 48; i++) { const y = (i + 0.5) / 24 - 1, r = Math.sqrt(1 - y * y), a = i * 2.4; dir.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3) }
    const bg = own(new THREE.BufferGeometry()); bg.setAttribute('position', new THREE.BufferAttribute(at, 3)); bg.setAttribute('dir', new THREE.BufferAttribute(dir, 3))
    this.burst = new THREE.Points(bg, own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 1 }, col: { value: COLOR.clone().multiplyScalar(2) } }, vertexShader: 'attribute vec3 dir; uniform float t; void main(){ vec4 v = modelViewMatrix * vec4(dir * (.2 + 1.7 * (1. - pow(1. - t, 3.))), 1.); gl_PointSize = (1. - t) * 60. / max(.4, -v.z); gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform vec3 col; uniform float t; void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(col * (1. - t), 1.); }' })))
    this.burst.visible = false
    for (const o of [this.core, this.cage, this.shaft, homes, this.burst]) { o.frustumCulled = false; this.group.add(o) }
    this.shaft.renderOrder = homes.renderOrder = 2; this.cage.castShadow = true
    this.owned.push(this.core, this.cage, this.shaft, homes)
  }

  took(n: number) { const p = this.w.packets[n]; this.burst.position.set(p.x, p.y + 1, p.z); this.pop = 0; this.size[n] = 0 }

  /** Light only some of the rings. */
  open(on: (n: number) => boolean) {
    this.lit = on; this.place()
  }
  /** In a city with no end only what is near is drawn. */
  private far(o: { x: number; z: number }) { return this.w instanceof City && Math.hypot(o.x - this.eye.x, o.z - this.eye.z) > 260 }
  private eye = { x: 0, z: 0 }
  private place() {
    let n = 0
    this.w.homes.forEach((h, i) => {
      if (!this.lit(i) || this.far(h) || n >= this.homes.instanceMatrix.count) return
      this.homes.setMatrixAt(n, this.m.makeTranslation(h.x, h.y + 2.95, h.z)); for (const r of this.rings) r.setMatrixAt(n, this.m.makeTranslation(h.x, h.y + 0.02, h.z)); n++
    })
    for (const o of [this.homes, ...this.rings]) { o.count = n; o.instanceMatrix.needsUpdate = true }
  }

  update(t: number, dt: number, gone: (n: number) => boolean, eye = this.eye) {
    let n = 0
    if (this.w instanceof City && Math.hypot(eye.x - this.eye.x, eye.z - this.eye.z) > 12) { this.eye = { x: eye.x, z: eye.z }; this.place() }
    this.w.packets.forEach((p, i) => {
      if (this.far(p) || n >= this.core.instanceMatrix.count) return
      this.size[i] ??= gone(i) ? 0 : 1
      const s = this.size[i] += ((gone(i) ? 0 : 1) - this.size[i]) * (1 - Math.exp(-8 * dt)), k = gone(i) && s < 0.02 ? 0 : s
      this.q.setFromEuler(this.e.set(0.5, t * 0.9 + i, 0.6)); this.v.set(p.x, p.y + 1 + Math.sin(t * 1.7 + i) * 0.09, p.z)
      this.cage.setMatrixAt(n, this.m.compose(this.v, this.q, this.k.setScalar(k)))
      this.q.setFromEuler(this.e.set(0, -t * 1.6 + i, 0)); this.core.setMatrixAt(n, this.m.compose(this.v, this.q, this.k))
      this.shaft.setMatrixAt(n++, this.m.compose(this.v, this.q.identity(), this.k))
    })
    for (const o of [this.core, this.cage, this.shaft]) { o.count = n; o.instanceMatrix.needsUpdate = true }
    this.pop += dt * 2.2; this.burst.visible = this.pop < 1; (this.burst.material as THREE.ShaderMaterial).uniforms.t.value = Math.min(1, this.pop)
  }

  remove() { this.group.removeFromParent(); for (const o of this.owned) o.dispose() }
}
