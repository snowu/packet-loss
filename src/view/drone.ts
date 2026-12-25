// The drone as you see it: hull, four ducted rotors, and a searchlight whose beam ends where it lands.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drone, Mind } from '../sim/drone'
import type { World } from '../sim/world'
import { U } from './surface'

/** Never red: red is for the way on. */
const LIGHT: Record<Mind, number> = { patrol: 0xbfe4ff, alert: 0xfff3a0, chase: 0xffc21f, search: 0xffd970 }
const V = THREE.Vector3, UP = new V(0, 1, 0), AHEAD = new V(0, 0, -1)
const SIZE = 1.2

let parts: { hull: THREE.BufferGeometry; trim: THREE.BufferGeometry; glow: THREE.BufferGeometry; discs: THREE.BufferGeometry } | null = null
function shapes() {
  if (parts) return parts
  const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o.translate(x, y, z) }
  const lathe = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n)
  const hull: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], discs: THREE.BufferGeometry[] = []
  // a flat, faceted shell in two halves with a seam between
  hull.push(put(lathe([[0, 0.2], [0.14, 0.195], [0.26, 0.15], [0.35, 0.06], [0.36, 0.03]], 10).scale(0.92, 1, 1.3)), put(lathe([[0.36, 0], [0.33, -0.06], [0.2, -0.13], [0, -0.14]], 10).scale(0.92, 1, 1.3)))
  trim.push(put(lathe([[0.335, 0.035], [0.345, 0.015], [0.335, -0.005]], 40).scale(0.92, 1, 1.3)))
  hull.push(put(new THREE.BoxGeometry(0.05, 0.16, 0.26).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, 0.5)), 0, 0.24, 0.24)) // tail fin
  for (const s of [-1, 1]) {
    trim.push(put(new THREE.BoxGeometry(0.02, 0.035, 0.3), s * 0.16, 0.17, 0.02), put(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 6), s * 0.1, 0.32, 0.3))
    glow.push(put(new THREE.BoxGeometry(0.09, 0.022, 0.012).rotateY(s * -0.42), s * 0.13, 0.07, -0.42), put(new THREE.BoxGeometry(0.012, 0.012, 0.16), s * 0.325, 0.045, 0.06))
    for (const f of [-1, 1]) {
      const x = s * 0.66, z = f * 0.52, l = Math.hypot(x, z)
      hull.push(put(new THREE.BoxGeometry(l - 0.5, 0.055, 0.1).rotateY(-Math.atan2(z, x)), x * 0.52, 0.02, z * 0.52))
      trim.push(put(new THREE.CylinderGeometry(0.018, 0.018, l - 0.5, 8).rotateZ(Math.PI / 2).rotateY(-Math.atan2(z, x)), x * 0.52, 0.06, z * 0.52))
      hull.push(put(lathe([[0.33, 0.07], [0.352, 0.05], [0.352, -0.06], [0.335, -0.075], [0.312, -0.06], [0.31, 0.05], [0.33, 0.07]], 36), x, 0.03, z)) // the duct
      for (let i = 0; i < 3; i++) trim.push(put(new THREE.BoxGeometry(0.62, 0.014, 0.022).rotateY((i * Math.PI) / 3 + 0.3), x, -0.03, z))
      trim.push(put(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 16), x, 0.0, z))
      glow.push(put(new THREE.TorusGeometry(0.353, 0.006, 4, 30, 1.5).rotateX(Math.PI / 2).rotateY(Math.atan2(-z, x) + 0.75), x, 0.03, z))
      discs.push(new THREE.CircleGeometry(0.305, 28).rotateX(-Math.PI / 2).translate(x, 0.045, z))
    }
  }
  const all = (g: THREE.BufferGeometry[]) => { const m = mergeGeometries(g); return m }
  return parts = { hull: all(hull), trim: all(trim), glow: all(glow), discs: all(discs) }
}

export class DroneView {
  group = new THREE.Group()
  private body = new THREE.Group()
  private eye = new THREE.Group()
  private beam: THREE.Mesh
  private flare: THREE.Sprite
  private color = new THREE.Color(LIGHT.patrol)
  private want = new THREE.Color()
  private lens: THREE.MeshBasicMaterial
  private glow: THREE.MeshBasicMaterial
  private spin = { value: 0 }
  private at = new V()
  private dir = new V()
  private lean = new V()
  private yaw = 0
  private far = 10
  private owned: { dispose(): void }[] = []

  constructor(env: THREE.Texture) {
    const g = shapes(), own = <T extends { dispose(): void }>(o: T) => { this.owned.push(o); return o }
    const hull = own(new THREE.MeshStandardMaterial({ color: 0x3a3d58, metalness: 0.75, roughness: 0.38, envMap: env, envMapIntensity: 1.1, flatShading: true }))
    const trim = own(new THREE.MeshStandardMaterial({ color: 0x14141f, metalness: 0.5, roughness: 0.55, envMap: env }))
    this.glow = own(new THREE.MeshBasicMaterial()); this.lens = own(new THREE.MeshBasicMaterial())
    const rotor = own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: this.spin },
      vertexShader: 'varying vec2 u; void main(){ u = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; uniform float t; void main(){ float r = length(u) * 2., a = atan(u.y, u.x); float b = pow(.5 + .5 * cos(a * 3. + t), 5.); gl_FragColor = vec4(vec3(.30, .33, .48) * (.5 + b), (.16 + .4 * b) * smoothstep(.12, .3, r)); }',
    }))
    this.body.add(new THREE.Mesh(g.hull, hull), new THREE.Mesh(g.trim, trim), new THREE.Mesh(g.glow, this.glow), new THREE.Mesh(g.discs, rotor))
    this.body.children[0].castShadow = true
    // the lamp hangs in a yoke and turns by itself
    const ball = own(new THREE.SphereGeometry(0.13, 28, 18)), rim = own(new THREE.TorusGeometry(0.085, 0.018, 8, 28)), glass = own(new THREE.CircleGeometry(0.08, 24))
    const lamp = new THREE.Mesh(glass, this.lens); lamp.rotation.y = Math.PI; lamp.position.z = -0.137
    const ring = new THREE.Mesh(rim, trim); ring.position.z = -0.115
    this.eye.add(new THREE.Mesh(ball, trim), ring, lamp); this.eye.position.y = -0.2
    this.group.scale.setScalar(SIZE); this.group.add(this.body, this.eye)

    const cone = own(new THREE.CylinderGeometry(1, 0.03, 1, 40, 12, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2))
    this.beam = new THREE.Mesh(cone, own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: this.color }, k: { value: 1 }, ground: { value: -99 }, uTime: U.uTime },
      vertexShader: 'varying vec3 n, e, w; varying float f; void main(){ f = -position.z; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; vec4 v = viewMatrix * p; n = normalize(normalMatrix * normal); e = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 n, e, w; varying float f; uniform vec3 col; uniform float k, ground, uTime;
        float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vn(vec3 x){ vec3 i = floor(x), q = fract(x); q = q * q * (3. - 2. * q); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), q.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), q.x), q.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), q.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), q.x), q.y), q.z); }
        void main(){ float d = length(e), s = pow(abs(dot(normalize(n), e / d)), 1.7); // thin at the edges, as a shaft of light is
          float dust = .55 + .9 * vn(w * vec3(1.1, .6, 1.1) + vec3(0., uTime * 1.6, 0.));
          gl_FragColor = vec4(col * s * dust * k * mix(.62, .10, sqrt(f)) * smoothstep(.4, 2.5, d) * (1. - smoothstep(.78, .99, f)) * smoothstep(.05, 1.6, w.y - ground), 1.);
          #include <colorspace_fragment>
        }`,
    })))
    this.beam.frustumCulled = false; this.beam.renderOrder = 3
    this.flare = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: own(halo()), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })))
    this.flare.renderOrder = 4
  }

  add(to: THREE.Object3D) { to.add(this.group, this.beam, this.flare) }
  show(on: boolean) { this.group.visible = this.beam.visible = this.flare.visible = on }
  remove() { for (const o of [this.group, this.beam, this.flare]) o.removeFromParent(); for (const o of this.owned) o.dispose(); for (const b of U.uBeam.value) b.w = 0 }

  /** `k`: how far between the last step and this one. */
  /** `slot`: which of the searchlights that light up the roof is this one's, or -1. */
  update(d: Drone, k: number, dt: number, t: number, cam: THREE.Vector3, w: World, slot: number) {
    const p = this.at.set(d.prev.x + (d.pos.x - d.prev.x) * k, d.prev.y + (d.pos.y - d.prev.y) * k + Math.sin(t * 2.1) * 0.06, d.prev.z + (d.pos.z - d.prev.z) * k)
    const ease = (r: number) => 1 - Math.exp(-r * dt)
    this.want.setHex(LIGHT[d.mind]); this.color.lerp(this.want, ease(10))
    const blink = d.mind === 'alert' ? 0.45 + 0.55 * Math.abs(Math.sin(t * 16)) : 1
    this.glow.color.copy(this.color).multiplyScalar(2.2 * blink); this.lens.color.copy(this.color).multiplyScalar(5 * blink)
    this.spin.value = (t * 31) % (Math.PI * 2)
    this.group.position.copy(p)
    // it leans into its flight and turns its nose to the light
    this.lean.lerp(new V(d.vel.x, 0, d.vel.z), ease(5))
    const face = Math.atan2(-d.aim.x, -d.aim.z), by = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw))
    if (Math.hypot(d.aim.x, d.aim.z) > 0.15) this.yaw += by * ease(4)
    this.body.quaternion.setFromUnitVectors(UP, new V(this.lean.x * 0.045, 1, this.lean.z * 0.045).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.yaw))
    this.dir.set(d.aim.x, d.aim.y, d.aim.z); this.eye.quaternion.setFromUnitVectors(AHEAD, this.dir)

    const from = p.clone(); from.y -= 0.2 * SIZE
    this.far += (d.reach - this.far) * ease(30)
    const wide = Math.tan(d.cone), end = from.clone().addScaledVector(this.dir, this.far), f = w.floor(end.x, end.z, end.y + 0.4, 0.05), flat = !!f && Math.abs(f.y - end.y) < 0.5
    this.beam.position.copy(from); this.beam.quaternion.copy(this.eye.quaternion); this.beam.scale.set(wide * this.far * 1.08, wide * this.far * 1.08, this.far * 1.08)
    ;(this.beam.material as THREE.ShaderMaterial).uniforms.ground.value = f && end.y - f.y < 3 ? f.y : -99
    if (slot >= 0) { U.uBeam.value[slot].set(from.x, from.y, from.z, flat ? this.far * 1.4 + 1.5 : this.far + 0.5); U.uBeamDir.value[slot].set(this.dir.x, this.dir.y, this.dir.z, Math.cos(d.cone)); U.uBeamCol.value[slot].copy(this.color).multiplyScalar(blink) }
    // looking into the lamp dazzles
    const to = cam.clone().sub(from), l = to.length(), into = Math.max(0, to.divideScalar(l || 1).dot(this.dir)), hit = d.lit ? 1 : 0.25
    // from inside, the beam is a haze you can still see to run through
    const inside = l < this.far * 1.1 ? THREE.MathUtils.smoothstep(into, Math.cos(d.cone * 1.35), Math.cos(d.cone * 0.8)) : 0
    ;(this.beam.material as THREE.ShaderMaterial).uniforms.k.value = blink * (1 - 0.78 * inside)
    this.flare.position.copy(from).addScaledVector(this.dir, 0.22); this.flare.scale.setScalar(0.8 + into ** 24 * (1.5 + l * 0.16) * hit)
    ;(this.flare.material as THREE.SpriteMaterial).color.copy(this.color).multiplyScalar((0.35 + into ** 12 * 1.1) * blink)
  }
}

export function halo() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.6)'); r.addColorStop(0.4, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
