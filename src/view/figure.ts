// The best run, as a runner made of light.
import * as THREE from 'three'
import { U } from './surface'

export class Figure {
  group = new THREE.Group()
  private limbs: { a: THREE.Group; b: THREE.Group; arm: boolean; q: number }[] = []
  private phase = 0
  private yaw = 0

  constructor() {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec3 n, e; varying float y; void main(){ vec4 w = modelMatrix * vec4(position, 1.); y = w.y; vec4 v = viewMatrix * w; n = normalize(normalMatrix * normal); e = -normalize(v.xyz); gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 n, e; varying float y; uniform float uTime; void main(){ float r = pow(1. - max(dot(normalize(n), normalize(e)), 0.), 1.6), s = .7 + .3 * step(.5, fract(y * 26. - uTime * 2.)); gl_FragColor = vec4(vec3(.12, .95, 1.1) * (.22 + r * 1.3) * s, .8);
        #include <colorspace_fragment>
      }`,
    })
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
