// A runner made of light: your best run, or the rival.
import * as THREE from 'three'
import { U } from './surface'

const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion(), M = new THREE.Matrix4()

export class Figure {
  /** the streak, which stays where it was drawn */
  behind = new THREE.Group()
  group = new THREE.Group()
  private limbs: { a: THREE.Group; b: THREE.Group; arm: boolean; q: number }[] = []
  private phase = 0
  private yaw = 0
  private streak: THREE.InstancedMesh | null = null

  /** `streak`: how many pieces of light it leaves behind it */
  constructor(color = 0x1ff2ff, streak = 0) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uColor: { value: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) } },
      vertexShader: 'varying vec3 n, e; varying float y; void main(){ vec4 w = modelMatrix * vec4(position, 1.); y = w.y; vec4 v = viewMatrix * w; n = normalize(normalMatrix * normal); e = -normalize(v.xyz); gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 n, e; varying float y; uniform float uTime; uniform vec3 uColor; void main(){ float r = pow(1. - max(dot(normalize(n), normalize(e)), 0.), 1.6), s = .7 + .3 * step(.5, fract(y * 26. - uTime * 2.)); gl_FragColor = vec4(uColor * 1.1 * (.22 + r * 1.3) * s, .8);
        #include <colorspace_fragment>
      }`,
    })
    if (streak) {
      this.streak = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), streak)
      this.streak.frustumCulled = false; this.streak.count = 0; this.behind.add(this.streak)
    }
    const cap = (r: number, l: number, y: number, to: THREE.Object3D) => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m); b.position.y = y; to.add(b) }
    const top = new THREE.Group(); top.position.y = 0.92; top.rotation.x = -0.16; this.group.add(top)
    cap(0.145, 0.3, 0.3, top); cap(0.105, 0.05, 0.72, top)
    for (const arm of [true, false]) for (const q of [1, -1]) {
      const a = new THREE.Group(), b = new THREE.Group(), l = arm ? 0.27 : 0.42
      a.position.set(q * (arm ? 0.2 : 0.09), arm ? 0.5 : 0.92, 0); b.position.y = -l; a.add(b)
      cap(arm ? 0.045 : 0.07, l - 0.06, -l / 2, a); cap(arm ? 0.038 : 0.05, l - 0.04, -l / 2, b); (arm ? top : this.group).add(a)
      this.limbs.push({ a, b, arm, q })
    }
  }

  /** Where it has been: a line of light through these points, oldest first, thinning out behind and close to your eyes. */
  trail(p: { x: number; y: number; z: number }[], eye: THREE.Vector3) {
    const s = this.streak; if (!s) return
    s.count = Math.max(0, Math.min(s.instanceMatrix.count, p.length - 1))
    for (let i = 0; i < s.count; i++) {
      A.set(p[i].x, p[i].y + 0.9, p[i].z); B.set(p[i + 1].x, p[i + 1].y + 0.9, p[i + 1].z); const l = A.distanceTo(B), k = (0.02 + 0.05 * (i + 1) / s.count) * Math.max(0, Math.min(1, (A.distanceTo(eye) - 1.2) / 2.8))
      Q.setFromUnitVectors(Z, B.clone().sub(A).divideScalar(l || 1)); s.setMatrixAt(i, M.compose(A.add(B).multiplyScalar(0.5), Q, S.set(k, k, l)))
    }
    s.instanceMatrix.needsUpdate = true
  }

  update(dt: number, dx: number, dy: number, dz: number, over: number) {
    const v = Math.hypot(dx, dz) / over, air = Math.abs(dy) / over > 1.5
    if (v > 1) this.yaw = Math.atan2(-dx, -dz)
    this.group.rotation.y = this.yaw; this.phase += v * dt * 1.35
    for (const { a, b, arm, q } of this.limbs) {
      const s = Math.sin(this.phase + (q > 0 ? 0 : Math.PI) + (arm ? Math.PI : 0)), k = Math.min(1, v / 8)
      a.rotation.x = air ? (arm ? 0.9 : q * 0.8 + 0.2) : s * 0.95 * k; b.rotation.x = arm ? 1.4 : air ? -0.9 : -(0.3 + Math.max(0, -Math.cos(this.phase + (q > 0 ? 0 : Math.PI))) * 1.5) * k
    }
  }
}
