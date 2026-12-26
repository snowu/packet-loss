// Finishing: glow round bright things, a little blur and colour split at the edges when you are fast, and grain.
import * as THREE from 'three'

const VERT = 'varying vec2 uv_; void main(){ uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'

export class Post {
  on = true
  strength = 0.7
  fast = 0
  private main: THREE.WebGLRenderTarget
  /** like `main`, and a few pixels big: somewhere to draw things for the first time */
  private tiny: THREE.WebGLRenderTarget
  private mips: THREE.WebGLRenderTarget[] = []
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad = new THREE.Mesh(new THREE.BufferGeometry())
  private down: THREE.ShaderMaterial
  private up: THREE.ShaderMaterial
  private out: THREE.ShaderMaterial

  constructor(private gl: THREE.WebGLRenderer, private touch: boolean) {
    this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.frustumCulled = false
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...opt, samples: 4 })
    this.tiny = new THREE.WebGLRenderTarget(4, 4, { ...opt, samples: 4 })
    for (let i = 0; i < 5; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false }))
    const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra })
    this.down = mat({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `varying vec2 uv_; uniform sampler2D t; uniform vec2 px; uniform float first;
      void main(){ vec3 c = texture2D(t, uv_).rgb * 4.;
        c += texture2D(t, uv_ + px).rgb + texture2D(t, uv_ - px).rgb + texture2D(t, uv_ + vec2(px.x, -px.y)).rgb + texture2D(t, uv_ - vec2(px.x, -px.y)).rgb; c /= 8.;
        if (first > .5) { float b = max(c.r, max(c.g, c.b)); c = min(c, vec3(6.)) * smoothstep(.55, 1.25, b); }
        gl_FragColor = vec4(c, 1.); }`)
    this.up = mat({ t: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 uv_; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.); c += texture2D(t, uv_ + vec2(px.x, 0.) * 2.).rgb + texture2D(t, uv_ - vec2(px.x, 0.) * 2.).rgb + texture2D(t, uv_ + vec2(0., px.y) * 2.).rgb + texture2D(t, uv_ - vec2(0., px.y) * 2.).rgb;
        c += 2. * (texture2D(t, uv_ + px).rgb + texture2D(t, uv_ - px).rgb + texture2D(t, uv_ + vec2(px.x, -px.y)).rgb + texture2D(t, uv_ - vec2(px.x, -px.y)).rgb);
        gl_FragColor = vec4(c / 12., 1.); }`, { blending: THREE.AdditiveBlending, transparent: true })
    this.out = mat({ t: { value: this.main.texture }, b: { value: this.mips[0].texture }, k: { value: 0.7 }, fast: { value: 0 }, time: { value: 0 } }, `varying vec2 uv_; uniform sampler2D t, b; uniform float k, fast, time;
      void main(){ vec2 o = uv_ - .5; float r = dot(o, o); vec2 s = o * r * smoothstep(.10, .34, r) * .09 * fast; vec3 c = vec3(0.);
        if (fast > .02) { ${touch ? 'for (int i = 0; i < 3; i++) { vec2 q = uv_ - s * float(i) * 1.3; c += texture2D(t, q).rgb; } c /= 3.;' : 'for (int i = 0; i < 6; i++) { vec2 q = uv_ - s * float(i) * .7; c.r += texture2D(t, q - s * .5).r; c.g += texture2D(t, q).g; c.b += texture2D(t, q + s * .5).b; } c /= 6.;'} }
        else c = texture2D(t, uv_).rgb;
        c += texture2D(b, uv_).rgb * k; c *= 1. - r * .62;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float n = fract(sin(dot(gl_FragCoord.xy + mod(time * 60., 97.), vec2(12.9898, 78.233))) * 43758.5453); gl_FragColor.rgb += (n - .5) * .022;
      }`)
    gl.autoClear = true
  }

  size(w: number, h: number) {
    this.main.setSize(w, h); let k = this.touch ? 4 : 2
    for (const m of this.mips) { m.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))); k *= 2 }
  }

  /** Compile what `o` needs, in the background where the browser can. */
  warm(o: THREE.Object3D, scene: THREE.Scene, cam: THREE.Camera) {
    this.gl.setRenderTarget(this.main); const p = this.gl.compileAsync(o, cam, scene); this.gl.setRenderTarget(null)
    return p
  }

  private woken = new WeakMap<THREE.Material, Set<string>>()
  /** What is in the scene that has never been drawn: one thing for each shader it needs. */
  private asleep(scene: THREE.Scene) {
    const list: { o: THREE.Mesh; m: THREE.Material; key: string }[] = [], met = new Set<string>()
    scene.traverse((k) => {
      const o = k as THREE.Mesh & THREE.InstancedMesh & THREE.Points
      if (!o.isMesh && !o.isPoints && !(k as THREE.Line).isLine && !(k as THREE.Sprite).isSprite) return
      const key = [o.isInstancedMesh, !!o.instanceColor, o.castShadow, o.receiveShadow, !!o.geometry.attributes.color].join()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!this.woken.get(m)?.has(key) && !met.has(m.uuid + key)) { met.add(m.uuid + key); list.push({ o, m, key }) }
    })
    return list
  }

  /** Get everything ready to be drawn without holding the page still. A shader takes the graphics driver a while to make, and drawing
      with one that is not ready stops the whole browser: so ask for them all, wait, then draw each thing once, one a step, a few pixels big. */
  *wake(scene: THREE.Scene, cam: THREE.Camera): Generator {
    if (!this.asleep(scene).length) return
    let made = false
    const end = performance.now() + 15000, done = () => { made = true } // never wait for ever: a slow first picture beats none
    for (const m of [this.down, this.up, this.out]) { this.quad.material = m; this.gl.setRenderTarget(m === this.out ? null : this.mips[0]); this.gl.compile(this.quad, this.cam) }
    yield
    this.warm(scene, scene, cam).then(done, done)
    while (!made && performance.now() < end) yield
    const t = this.tiny
    for (const { o, m, key } of this.asleep(scene)) {
      const seen = new Map<THREE.Object3D, boolean>(), cull = o.frustumCulled
      scene.traverse((k) => { if ((k as THREE.Mesh).geometry) { seen.set(k, k.visible); k.visible = false } })
      for (let k: THREE.Object3D | null = o; k; k = k.parent) { if (!seen.has(k)) seen.set(k, k.visible); k.visible = true }
      o.frustumCulled = false
      this.gl.setRenderTarget(t); this.gl.render(scene, cam); this.gl.setRenderTarget(null)
      o.frustumCulled = cull
      for (const [k, v] of seen) k.visible = v
      yield* this.settle(end)
      const had = this.woken.get(m) ?? new Set(); had.add(key); this.woken.set(m, had)
    }
    if (this.ran) return
    this.ran = true
    for (const [m, to] of [[this.down, this.mips[1]], [this.up, this.mips[0]], [this.out, null]] as const) { m.uniforms.t.value = this.mips[2].texture; this.pass(m, to); yield* this.settle(end) }
    this.out.uniforms.t.value = this.main.texture
  }

  private ran = false;
  /** Wait for the graphics card to be through with what it was given. Handed more than it can keep up with, it stalls the page. */
  *settle(end = performance.now() + 5000): Generator {
    const g = this.gl.getContext() as WebGL2RenderingContext, f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)
    g.flush(); yield
    while (f && !g.isContextLost() && g.getSyncParameter(f, g.SYNC_STATUS) !== g.SIGNALED && performance.now() < end) yield
    g.deleteSync(f)
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) {
    this.quad.material = m; this.gl.setRenderTarget(to); this.gl.autoClear = clear; this.gl.render(this.quad, this.cam); this.gl.autoClear = true
  }

  render(scene: THREE.Scene, cam: THREE.Camera, time: number) {
    if (!this.on) { this.gl.setRenderTarget(null); this.gl.render(scene, cam); return }
    this.gl.setRenderTarget(this.main); this.gl.render(scene, cam)
    let from = this.main
    const auto = this.gl.shadowMap.autoUpdate; this.gl.shadowMap.autoUpdate = false
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = from.texture; u.px.value.set(1 / from.width, 1 / from.height); u.first.value = i ? 0 : 1; this.pass(this.down, m); from = m })
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i], u = this.up.uniforms; u.t.value = m.texture; u.px.value.set(0.5 / m.width, 0.5 / m.height); this.pass(this.up, this.mips[i - 1], false) }
    const u = this.out.uniforms; u.k.value = this.strength; u.fast.value = this.fast; u.time.value = time % 100
    this.pass(this.out, null); this.gl.shadowMap.autoUpdate = auto
  }
}
