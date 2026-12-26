// The weather: rain that builds up and clears while you run, gusts that throw it sideways, fog that comes and goes, and lightning.
// It is all looks and sound. Nothing here may touch how anyone moves.
import * as THREE from 'three'
import type { Mood } from './mood'
import { U } from './surface'

const BOX = new THREE.Vector3(26, 18, 26)

export class Weather {
  group = new THREE.Group()
  private drizzle: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  bolt: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private wait = 6
  private t = 9
  /** how hard it is raining, 0 to 1 */
  rain = 0
  /** how hard a gust is blowing, 0 to 1 */
  gust = 0
  /** how much thicker the fog is, and how much of the moon gets through */
  fog = 1; light = 1
  /** from the lull (0) to the worst of it (1), and which way it is going */
  level = 0; private goal = 0; private hold = 0
  private blow = 6; private blown = 9; private long = 2; private way = 0
  private wet = 0
  private mood: Mood | null = null
  flashes = true
  /** Told how far off it struck. */
  onStrike: (far: number) => void = () => {}

  constructor(private drops: number) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const s = new Float32Array(drops * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random()
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4))
    this.drizzle = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...U, box: { value: BOX }, fall: { value: new THREE.Vector3(3.2, -21, 1.4) }, gone: { value: new THREE.Vector3() }, heavy: { value: 0 }, move: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec4 seed; uniform vec3 box, fall, gone, move, eye; uniform float heavy; varying float a; varying vec2 q;
        void main(){
          float own = .85 + .3 * seed.w; vec3 v = fall * own, p = mod(seed.xyz * box + gone * own - eye, box) - box * .5 + eye; // always round the eye, never following it
          vec3 rel = v - move, dir = normalize(rel), to = p - eye; float l = length(rel) * (.017 + .012 * heavy), d = length(to);
          vec3 wide = normalize(cross(dir, to)); p += dir * (position.y - .5) * l + wide * position.x * (.003 + d * .0009) * (.8 + .8 * heavy);
          q = position.xy; a = smoothstep(.7, 2.6, d) * (1. - smoothstep(9., 13., d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying float a; varying vec2 q; uniform vec3 uSky[4], uRim; uniform float uFlash, heavy;
        void main(){ gl_FragColor = vec4((mix(uSky[0], uRim, .4) * .55 + vec3(.16, .18, .24) + uFlash * .5), a * (.7 + .5 * heavy) * (1. - q.x * q.x) * q.y); 
        #include <colorspace_fragment>
        }`,
    }))
    this.drizzle.frustumCulled = false; this.drizzle.renderOrder = 5
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float k; void main(){ gl_FragColor = vec4(vec3(2.4, 2.6, 3.4) * k, k); }',
    }))
    this.bolt.frustumCulled = false; this.bolt.visible = false
    this.group.add(this.drizzle, this.bolt)
  }

  set(m: Mood) {
    this.mood = m; this.level = m.lull ? 0.35 : 0; this.goal = m.lull ? 1 : 0; this.hold = 9 + Math.random() * 8; this.wet = m.wet * (m.lull ? 1 : 0.8)
    this.drizzle.visible = m.rain > 0; this.drizzle.material.uniforms.gone.value.set(0, 0, 0)
    this.wait = 4 + Math.random() * 5; this.t = 9; this.bolt.visible = false; this.blow = 5 + Math.random() * 6; this.blown = 9; this.gust = 0
    this.turn(0)
  }

  /** The front coming over: it builds for some seconds, holds, and clears again. */
  private turn(dt: number) {
    const m = this.mood
    if (!m) return
    if ((this.hold -= dt) < 0) { this.goal = this.goal > 0.5 ? Math.random() * 0.25 : 0.75 + Math.random() * 0.25; this.hold = 16 + Math.random() * 12 }
    this.level += Math.max(-dt / 9, Math.min(dt / 7, this.goal - this.level))
    const k = m.rain ? this.level * this.level * (3 - 2 * this.level) : 0
    this.rain = m.lull + (m.rain - m.lull) * k
    this.wet += (m.wet * Math.min(1, 0.55 + this.rain * 1.3) - this.wet) * (1 - Math.exp(-dt / (this.rain > 0.2 ? 3 : 14))) // roofs dry slower than they get wet
    this.fog = m.rain ? 0.7 + 1.1 * k + 0.1 * Math.sin(U.uTime.value * 0.21) : 1; this.light = 1 - 0.45 * k; this.drizzle.material.uniforms.heavy.value = k
    U.uRain.value = this.rain; U.uWet.value = this.wet; U.uClouds.value = m.clouds + (Math.min(1, m.clouds + 0.3) - m.clouds) * k; U.uStars.value = m.stars * (1 - k); U.uHalo.value = m.disc.halo * (1.1 - 0.75 * k); U.uDiscCol.value.setHex(m.disc.color).multiplyScalar(1 - 0.75 * k) // cloud across the moon
    // at least one drop, so the first shower has nothing to get ready
    this.drizzle.geometry.instanceCount = Math.max(1, Math.round(this.drops * this.rain))
    // gusts: more of them the worse it is
    if ((this.blow -= dt * (0.4 + k)) < 0) { this.blow = 5 + Math.random() * 7; this.blown = 0; this.long = 1.6 + Math.random() * 1.8; this.way = Math.random() * 6.283 }
    this.blown += dt; const g = m.rain && this.blown < this.long ? Math.sin((this.blown / this.long) * Math.PI) ** 2 * (0.45 + 0.55 * k) : 0
    this.gust = g; const f = this.drizzle.material.uniforms, v = f.fall.value as THREE.Vector3
    v.set(3.2 + Math.cos(this.way) * 13 * g, -21 - 3 * k, 1.4 + Math.sin(this.way) * 13 * g); (f.gone.value as THREE.Vector3).addScaledVector(v, dt)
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
    this.turn(dt); const u = this.drizzle.material.uniforms, storm = (this.mood?.storm ?? 0) * (0.25 + 0.95 * this.level)
    u.eye.value.copy(eye); u.move.value.copy(vel)
    if (storm > 0 && this.flashes && dt) {
      this.wait -= dt * storm
      if (this.wait < 0) { this.wait = 7 + Math.random() * 13; this.strike(eye) }
    }
    this.t += dt
    // one swell and one echo of it: a flash, never a strobe
    const t = this.t, k = Math.min(1, t / 0.05) * Math.exp(-t * 6) + 0.55 * Math.max(0, Math.min(1, (t - 0.38) / 0.08)) * Math.exp(-Math.max(0, t - 0.38) * 4)
    U.uFlash.value = this.flashes && t < 3 ? k : 0
    this.bolt.visible = this.flashes && t < 0.75; this.bolt.material.uniforms.k.value = Math.min(1, k * 1.5)
  }
}
