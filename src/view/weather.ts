// Rain that streaks past as you run, and lightning.
import * as THREE from 'three'
import { U } from './surface'

const BOX = new THREE.Vector3(26, 18, 26)

export class Weather {
  group = new THREE.Group()
  private rain: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  bolt: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private wait = 6
  private t = 9
  storm = 0
  flashes = true
  /** Told how far off it struck. */
  onStrike: (far: number) => void = () => {}

  constructor(private drops: number) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const s = new Float32Array(drops * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random()
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4))
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...U, box: { value: BOX }, fall: { value: new THREE.Vector3(3.2, -21, 1.4) }, move: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec4 seed; uniform vec3 box, fall, move, eye; uniform float uTime; varying float a; varying vec2 q;
        void main(){
          vec3 v = fall * (.85 + .3 * seed.w), p = mod(seed.xyz * box + v * uTime - eye, box) - box * .5 + eye; // always round the eye, never following it
          vec3 rel = v - move, dir = normalize(rel), to = p - eye; float l = length(rel) * .021, d = length(to);
          vec3 wide = normalize(cross(dir, to)); p += dir * (position.y - .5) * l + wide * position.x * (.003 + d * .0009);
          q = position.xy; a = smoothstep(.7, 2.6, d) * (1. - smoothstep(9., 13., d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying float a; varying vec2 q; uniform vec3 uSky[4], uRim; uniform float uFlash;
        void main(){ gl_FragColor = vec4((mix(uSky[0], uRim, .4) * .55 + vec3(.16, .18, .24) + uFlash * .5), a * .85 * (1. - q.x * q.x) * q.y); 
        #include <colorspace_fragment>
        }`,
    }))
    this.rain.frustumCulled = false; this.rain.renderOrder = 5
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float k; void main(){ gl_FragColor = vec4(vec3(2.4, 2.6, 3.4) * k, k); }',
    }))
    this.bolt.frustumCulled = false; this.bolt.visible = false
    this.group.add(this.rain, this.bolt)
  }

  set(rain: number, storm: number) {
    this.rain.geometry.instanceCount = Math.round(this.drops * rain); this.rain.visible = rain > 0; this.storm = storm
    this.wait = 4 + Math.random() * 5; this.t = 9; this.bolt.visible = false
  }

  strike(eye: THREE.Vector3, ang = Math.random() * Math.PI * 2) {
    const far = 230 + Math.random() * 260, pts: number[] = [], c = new THREE.Vector3(eye.x + Math.sin(ang) * far, 0, eye.z + Math.cos(ang) * far)
    U.uFlashAt.value.set(Math.sin(ang), 0.45, Math.cos(ang)).normalize()
    const rx = Math.cos(ang), rz = -Math.sin(ang)
    const fork = (x: number, y: number, to: number, w: number, lean: number) => {
      while (y > to) {
        const ny = y - 6 - Math.random() * 11, nx = x + (Math.random() - 0.5 + lean) * 15, n = w * 0.95
        const v = (px: number, py: number) => pts.push(c.x + rx * px, py, c.z + rz * px)
        v(x - w, y); v(x + w, y); v(nx + n, ny); v(x - w, y); v(nx + n, ny); v(nx - n, ny)
        if (w > 0.5 && Math.random() < 0.2) fork(nx, ny, ny - 30 - Math.random() * 50, w * 0.45, Math.random() < 0.5 ? -0.7 : 0.7)
        x = nx; y = ny; w = n
      }
    }
    fork(0, 230, -50, far * 0.0034, 0)
    this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry(); this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.t = 0; this.onStrike(far)
  }

  update(dt: number, eye: THREE.Vector3, vel: THREE.Vector3) {
    const u = this.rain.material.uniforms
    u.eye.value.copy(eye); u.move.value.copy(vel)
    if (this.storm > 0 && this.flashes && dt) {
      this.wait -= dt
      if (this.wait < 0) { this.wait = (7 + Math.random() * 13) / this.storm; this.strike(eye) }
    }
    this.t += dt
    // one swell and one echo of it: a flash, never a strobe
    const t = this.t, k = Math.min(1, t / 0.05) * Math.exp(-t * 6) + 0.55 * Math.max(0, Math.min(1, (t - 0.38) / 0.08)) * Math.exp(-Math.max(0, t - 0.38) * 4)
    U.uFlash.value = this.flashes && t < 3 ? k : 0
    this.bolt.visible = this.flashes && t < 0.75; this.bolt.material.uniforms.k.value = Math.min(1, k * 1.5)
  }
}
