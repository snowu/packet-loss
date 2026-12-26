// Races in the city: a green ring on the roof where one begins, with an arrow to the way out, and a chequered hoop where it ends.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Roam } from '../sim/city'
import { RACE } from '../sim/config'

const GREEN = new THREE.Color(0x3dff8a), MOST = 12, SEEN = 230

export class RaceView {
  group = new THREE.Group()
  private rings: THREE.InstancedMesh
  private shafts: THREE.InstancedMesh
  private end = new THREE.Group()
  private owned: { dispose(): void }[] = []
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private v = new THREE.Vector3(); private k = new THREE.Vector3(1, 1, 1)

  constructor() {
    const own = <T extends { dispose(): void }>(o: T) => { this.owned.push(o); return o }
    const paint = own(new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(1.3) }))
    const tri = new THREE.Shape([new THREE.Vector2(-0.7, 0.1), new THREE.Vector2(0, 1.1), new THREE.Vector2(0.7, 0.1), new THREE.Vector2(0, 0.45)])
    const flat = [new THREE.RingGeometry(RACE.ring - 0.22, RACE.ring, 56), new THREE.ShapeGeometry(tri).translate(0, -0.5, 0)].map((g) => g.rotateX(-Math.PI / 2))
    const beam = (power: number) => own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: GREEN.clone().multiplyScalar(power) } },
      vertexShader: `varying float up, a; varying vec3 n, e; void main(){ up = uv.y; vec4 w = vec4(position, 1.);
#ifdef USE_INSTANCING
w = instanceMatrix * w;
#endif
vec4 v = modelViewMatrix * w; n = normalize(normalMatrix * normal); e = normalize(v.xyz); a = smoothstep(2.5, 11., -v.z); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'varying float up, a; varying vec3 n, e; uniform vec3 col; void main(){ float s = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(col * s * s * a * pow(1. - up, 1.6), 1.);\n#include <colorspace_fragment>\n}',
    }))
    const tube = (r: number, h: number) => own(new THREE.CylinderGeometry(r, r, h, 12, 1, true).translate(0, h / 2, 0))
    this.rings = new THREE.InstancedMesh(own(mergeGeometries(flat)), paint, MOST); this.shafts = new THREE.InstancedMesh(tube(0.22, 30), beam(0.5), MOST)
    const hoop = own(new THREE.TorusGeometry(2.3, 0.17, 10, 64)), check = own(new THREE.ShaderMaterial({
      uniforms: { col: { value: GREEN.clone().multiplyScalar(1.5) } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; uniform vec3 col; void main(){ float c = mod(floor(u.x * 28.) + floor(u.y * 4.), 2.); gl_FragColor = vec4(mix(vec3(.02, .03, .05), col, c), 1.);\n#include <colorspace_fragment>\n}',
    }))
    const o = new THREE.Mesh(hoop, check); o.position.y = 2.1; const light = new THREE.Mesh(tube(0.55, 60), beam(0.6)); light.position.y = 4.4
    this.end.add(o, light)
    for (const q of [this.rings, this.shafts, light]) { q.frustumCulled = false; if (q !== this.rings) q.renderOrder = 2 }
    this.rings.count = this.shafts.count = 0
    this.group.add(this.rings, this.shafts, this.end); this.owned.push(this.rings, this.shafts)
  }

  update(r: Roam, eye: { x: number; y: number; z: number }) {
    let n = 0
    for (const q of r.races.values()) {
      if (!q || n >= MOST || (r.race && r.race !== q) || Math.hypot(q.start.x - eye.x, q.start.z - eye.z) > SEEN) continue
      this.q.setFromAxisAngle(this.up, q.start.yaw); this.m.compose(this.v.set(q.start.x, q.start.y + 0.03, q.start.z), this.q, this.k)
      this.rings.setMatrixAt(n, this.m); this.shafts.setMatrixAt(n++, this.m)
    }
    for (const o of [this.rings, this.shafts]) { o.count = n; o.instanceMatrix.needsUpdate = true }
    const f = r.race?.finish; this.end.visible = !!f
    if (f) { this.end.position.set(f.x, f.y + 0.2, f.z); this.end.rotation.y = Math.atan2(eye.x - f.x, eye.z - f.z) } // it always faces you, so it can be run through from any side
  }

  remove() { this.group.removeFromParent(); for (const o of this.owned) o.dispose() }
}
