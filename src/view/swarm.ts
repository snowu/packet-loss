// The swarm on an endless run: a flock of small, quick drones that fills the air behind you.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Chase } from '../sim/endless'
import { halo } from './drone'
import { U } from './surface'

const A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 }
const COUNT = 110, LAMP = new THREE.Color(0xffc21f) // never red: red is for the way on

function shape() {
  const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o.translate(x, y, z) }
  const hull = [put(new THREE.OctahedronGeometry(0.2, 1).scale(0.8, 0.5, 1.3)), put(new THREE.BoxGeometry(0.03, 0.14, 0.16), 0, 0.12, 0.16)]
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    hull.push(put(new THREE.BoxGeometry(0.34, 0.03, 0.05).rotateY(-Math.atan2(z * 0.8, x)), x * 0.2, 0.02, z * 0.17))
    hull.push(put(new THREE.CylinderGeometry(0.17, 0.155, 0.06, 12, 1, true), x * 0.36, 0.03, z * 0.3), put(new THREE.CircleGeometry(0.155, 12).rotateX(-Math.PI / 2), x * 0.36, 0.035, z * 0.3))
  }
  return mergeGeometries(hull)
}

export class Swarm {
  group = new THREE.Group()
  private body: THREE.InstancedMesh
  private eyes: THREE.Points
  private at = new Float32Array(COUNT * 3)
  private each: { x: number; y: number; f: number; a: number; b: number; s: number }[] = []
  private owned: { dispose(): void }[] = []
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private one = new THREE.Vector3()
  private lead = 60
  private over = 0

  constructor(env: THREE.Texture) {
    const g = shape(), mat = new THREE.MeshStandardMaterial({ color: 0x3a3d58, metalness: 0.7, roughness: 0.4, envMap: env, flatShading: true, side: THREE.DoubleSide })
    this.body = new THREE.InstancedMesh(g, mat, COUNT); this.body.frustumCulled = false
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.at, 3))
    const map = halo(), pm = new THREE.PointsMaterial({ map, color: LAMP.clone().multiplyScalar(2), size: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    this.eyes = new THREE.Points(pg, pm); this.eyes.frustumCulled = false
    this.group.add(this.body, this.eyes); this.owned.push(g, mat, this.body, pg, map, pm)
    let n = 77; const r = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    for (let i = 0; i < COUNT; i++) {
      const front = i < 14 // a few race ahead of the rest, wide to either side
      this.each.push({ x: (r() < 0.5 ? -1 : 1) * (front ? 4.5 + r() * 4 : r() ** 0.7 * 12), y: front ? 1.5 + r() * 3.5 : 1 + r() * 9, f: front ? 7 * r() : -r() * 32, a: r() * 6.3, b: r() * 6.3, s: 0.8 + r() * 0.7 })
    }
  }
  remove() { this.group.removeFromParent(); for (const o of this.owned) o.dispose(); for (const b of U.uBeam.value) b.w = 0 }

  update(r: Chase, dt: number, t: number, cam: THREE.Vector3) {
    this.lead += (Math.max(1.5, r.lead) - this.lead) * (1 - Math.exp(-5 * dt))
    this.over = r.over === 'swarm' ? this.over + dt * 14 : 0 // and over you they go
    const head = r.dist - this.lead + this.over
    this.each.forEach((o, i) => {
      const d = head + o.f, a = r.spotAt(d, A), b = r.spotAt(d + 2.5, B), back = Math.min(0, d) // before the start there is only sky
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz); if (l < 0.01) { dx = 0; dz = -1 } else { dx /= l; dz /= l }
      const side = o.x + Math.sin(t * 1.7 + o.a) * 0.9 + Math.sin(t * 3.9 + o.b) * 0.3, y = a.y + 0.6 + o.y + Math.sin(t * 2.3 + o.b) * 0.5
      const x = a.x - dz * side + dx * back, z = a.z + dx * side + dz * back
      this.e.set(-0.25 + Math.sin(t * 2.9 + o.a) * 0.08, Math.atan2(-dx, -dz), Math.cos(t * 1.7 + o.a) * -0.3, 'YXZ')
      this.body.setMatrixAt(i, this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.one.setScalar(o.s)))
      this.at[i * 3] = x + dx * 0.32 * o.s; this.at[i * 3 + 1] = y; this.at[i * 3 + 2] = z + dz * 0.32 * o.s
    })
    this.body.instanceMatrix.needsUpdate = true; this.eyes.geometry.attributes.position.needsUpdate = true
    // two of them hold a searchlight on you, so the roof ahead brightens as they close in
    for (let k = 0; k < 2; k++) {
      const a = r.spotAt(head), side = k ? 5 : -5, to = this.v.set(cam.x - a.x - side, cam.y - 1.4 - a.y - 6, cam.z - a.z), far = to.length()
      U.uBeam.value[k].set(a.x + side, a.y + 6, a.z, far * 1.4 + 6); to.x += Math.sin(t * 1.1 + k * 2) * 1.6; to.z += Math.cos(t * 0.9 + k) * 1.6; to.normalize()
      U.uBeamDir.value[k].set(to.x, to.y, to.z, Math.cos(0.14)); U.uBeamCol.value[k].copy(LAMP).multiplyScalar(Math.max(0, 1 - this.lead / 34) * 0.9)
    }
  }
}
