// Draws the world: every box in one instanced mesh, slopes, cables, the far city and the sky.
import * as THREE from 'three'
import type { Look, Solid, World } from '../sim/world'

export const RED = 0xe8231b
interface Box { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; look: number; top: number; color: number; far?: boolean }
const HORIZON = new THREE.Color(0xd3e6f5)
const LOOKS: Record<Look, number> = { tower: 0, roof: 0, prop: 1, duct: 2, wall: 3, red: 4, slope: 5, glass: 6 }
const TOWERS = [0xffffff, 0xf4f6f9, 0xeef2f6, 0xfbf8f2, 0xe6edf4]
const ACCENTS = [0xff8a1f, 0x1f6fe0, 0xffc928, 0x19a89a]

/** Red things with air beneath them are for sliding under. */
const hung = (w: World, s: Solid) => s.look === 'red' && s.h < 2 && Math.min(s.hx, s.hz) < 1 && !w.solids.some((o) => o !== s && Math.abs(w.topAt(o, s.x, s.z) - s.y) < 0.1 && w.outside(o, s.x, s.z) === 0)

const rng = (n: number) => () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)

/** Panels, windows and grime worked out from world position, so one material does the lot. */
function surface() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSun = { value: SUN }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aInfo; varying vec2 vInfo; varying vec3 vW; varying vec3 vN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vInfo = aInfo;
        #ifdef USE_INSTANCING
          vW = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
        #else
          vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal);
        #endif`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vInfo; varying vec3 vW; varying vec3 vN;
        uniform vec3 uSun; vec3 gGlass = vec3(0.); float gPane = 0.;
        // what a window sees: sky, sun, and the city across the street
        vec3 mirror(vec3 r, float seed){
          vec3 c = mix(vec3(.66, .86, 1.), vec3(.05, .30, .74), pow(clamp(r.y * 1.5, 0., 1.), .55));
          float a = atan(r.x, r.z) * 9., b = floor(a), t = fract(sin(b * 91.7) * 437.5) * .26 - .10;
          c = mix(c, vec3(.30, .50, .70) + .14 * fract(b * .37), 1. - smoothstep(t - .015, t + .015, r.y));
          float s = max(dot(r, uSun), 0.); return c + vec3(1., .9, .72) * (pow(s, 350.) * 5. + pow(s, 18.) * .35);
        }
        float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        // a line every s, w wide, that fades out before it can shimmer
        float line(float x, float s, float w){ float f = fwidth(x); float d = abs(fract(x / s - .5) - .5) * s; return (1. - smoothstep(w, w + f * 1.2, d)) * clamp(1.6 - f * 5., 0., 1.); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float look = vInfo.x, down = vInfo.y - vW.y;
          vec3 n = normalize(vN); vec3 base = diffuseColor.rgb;
          vec3 side = normalize(vec3(-n.z, 0.0001, n.x)); float u = dot(vW, side);
          bool top = n.y > .6;
          if (look < .5) {
            if (top) {
              base = mix(base, vec3(.90, .92, .94), .6);
              vec2 q = vW.xz; base *= 1. - .05 * h21(floor(q / 3.)) ;
              base *= 1. - .16 * max(line(q.x, 3., .02), line(q.y, 3., .02));
            } else if (down > 1.4) {
              float far = clamp(fwidth(u) * 1.4 - .15, 0., 1.);
              vec2 cell = vec2(u / 2.4, (down - 1.4) / 3.4), id = floor(cell), f = fract(cell);
              float k = fwidth(u) / 2.4 + .004, j = fwidth(vW.y) / 3.4 + .004;
              float win = 0.;
              // three kinds of front: set-in windows, ribbons, and sheer glass
              vec4 g = look < .1 ? vec4(.10, .90, .20, .78) : look < .3 ? vec4(-.1, 1.1, .26, .80) : vec4(.018, .982, .03, .95);
              win = smoothstep(g.x, g.x + k, f.x) * (1. - smoothstep(g.y - k, g.y, f.x)) * smoothstep(g.z, g.z + j, f.y) * (1. - smoothstep(g.w - j, g.w, f.y));
              win = mix(win, look < .1 ? .46 : look < .3 ? .54 : .89, far);
              vec3 sky = mix(vec3(.30, .47, .64), vec3(.60, .78, .92), clamp(h21(id) * .5 + (1. - f.y) * .5, 0., 1.));
              vec3 eye = normalize(vW - cameraPosition);
              // each pane is hung a hair out of true, as real ones are
              vec3 pn = normalize(n + side * (h21(id) - .5) * .05 + vec3(0., (h21(id + 7.) - .5) * .04, 0.));
              vec3 r = reflect(eye, mix(pn, n, far)); float fr = (look < .3 ? .42 : .66) + (look < .3 ? .58 : .34) * pow(1. - abs(dot(eye, n)), 3.);
              vec3 room = mix(vec3(.05, .13, .22), vec3(.30, .42, .50), step(.72, h21(id + 3.)) * smoothstep(.3, .75, f.y));
              // a sill in light and a head in shade give the wall some depth
              if (look < .1) base *= 1. + .05 * smoothstep(.16, .2, f.y) * step(f.y, .2) - .16 * smoothstep(.78, .8, f.y) * step(f.y, .84);
              gPane = win; gGlass = mix(mix(room, sky, far), mirror(r, 0.), fr);
              base = mix(base, vec3(0.), win);
            }
          } else if (look < 1.5) { base *= 1. - .14 * (top ? 0. : line(vW.y, .22, .016)); }
          else if (look > 2.5 && look < 3.5) { base *= 1. - .1 * max(line(u, 2., .015), line(vW.y, 2., .015)); }
          else if (look > 6.5) { // hurdles and ducts: white, with red where you touch or duck
            float edge = look < 7.5 ? step(down, .3) : step(vInfo.y, vW.y);
            bool on = look < 7.5 ? (top || edge > .5) : (n.y < -.6 || (!top && vW.y < vInfo.y + .32));
            base = on ? base : vec3(.93, .95, .97) * (1. - .1 * line(u, 1.25, .012));
          }
          else if (look > 3.5 && look < 4.5) { base *= 1. - .16 * max(line(top ? vW.x : u, 2.5, .014), line(top ? vW.z : vW.y, 2.5, .014)); }
          else if (look > 4.5 && look < 5.5) { vec2 q = vW.xz; base = mix(base, vec3(.93, .97, 1.), max(line(q.x, 2.5, .05), line(q.y, 2.5, .05)) * .8); }
          else if (look > 5.5 && look < 6.5) { base = mix(base, top ? vec3(.42, .62, .78) : base, .85); }
          // soft dirt and bounce where a thing meets the roof is left to the shadows; the street end goes blue
          base = mix(base, vec3(.60, .74, .87), clamp((down - 14.) / 70., 0., look > 7.5 ? 0. : .55));
          float deep = clamp((down - 14.) / 70., 0., .55); gGlass = mix(gGlass, vec3(.60, .74, .87), deep);
          diffuseColor.rgb = base * (1. - gPane);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += gGlass * gPane * .92;
        if (diffuseColor.r > diffuseColor.g * 3.) totalEmissiveRadiance += diffuseColor.rgb * .3; // the way on stays bright, even in shade`)
  }
  return m
}

function sky() {
  return new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, horizon: { value: HORIZON } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `varying vec3 d; uniform vec3 sun, horizon;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0., s = .5; for (int i = 0; i < 5; i++) { a += s * n(p); p = p * 2.07 + 3.1; s *= .5; } return a; }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(horizon, vec3(.10, .40, .82), pow(clamp(y * 1.5, 0., 1.), .62));
        vec2 q = v.xz / (y + .16); float cl = smoothstep(.52, .86, fbm(q * vec2(1.1, 2.2) + 4.)) * smoothstep(.02, .3, y);
        c = mix(c, vec3(1.), cl * .75);
        float s = max(dot(v, sun), 0.); c += vec3(1., .93, .8) * (pow(s, 900.) * 3. + pow(s, 24.) * .22);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
}

export const SUN = new THREE.Vector3(0.52, 0.66, 0.54).normalize()

/** Soft shade, and a blush of colour, where things meet the roof. Worked out from the box itself, so it costs one flat quad each. */
function contact() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color() } }]),
    vertexShader: `attribute vec4 aBox; varying vec2 q; varying vec4 vBox; varying vec3 vC;
      #include <fog_pars_vertex>
      void main(){ q = position.xz * (aBox.xy + aBox.z) * 2.; vBox = aBox; vC = instanceColor;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 q; varying vec4 vBox; varying vec3 vC;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec2 e = abs(q) - vBox.xy; float d = length(max(e, 0.)) / vBox.z; if (d >= 1.) discard;
        float k = pow(1. - d, 2.4); float red = step(vC.g * 3., vC.r);
        gl_FragColor = vec4(mix(vec3(.10, .15, .24), vec3(.95, .16, .08), red * .8), k * mix(.42, .30, red) * vBox.w);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

export class Scene {
  scene = new THREE.Scene()
  private sun = new THREE.DirectionalLight(0xfff1d8, 3.1)
  private dome = sky()
  private cars: { mesh: THREE.InstancedMesh; at: { x: number; z: number; along: boolean; v: number; y: number }[] } | null = null
  private owned: { dispose(): void }[] = []
  private levelGroup = new THREE.Group()

  constructor(shadow: number) {
    const s = this.scene
    s.fog = new THREE.FogExp2(HORIZON.getHex(), 0.0036)
    s.background = HORIZON
    s.add(this.dome, new THREE.HemisphereLight(0xbfdcff, 0xe9dccb, 1.75), this.sun, this.sun.target, this.levelGroup)
    const l = this.sun
    l.castShadow = true
    l.shadow.mapSize.set(shadow, shadow)
    const c = l.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 260
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.06
  }

  load(w: World) {
    for (const o of this.owned.splice(0)) o.dispose()
    this.levelGroup.clear()
    const mat = surface(), rnd = rng(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color()
    this.owned.push(mat)
    const boxes: Box[] = []
    let accent = 0, tone = 0
    for (const s of w.solids) {
      if (s.slope) continue
      const top = s.y + s.h
      const color = s.look === 'tower' ? (++tone % 5 === 0 ? ACCENTS[accent++ % 4] : TOWERS[tone % 5])
        : s.look === 'red' ? RED : s.look === 'wall' ? 0xf2f5f8 : s.look === 'duct' ? 0x5a6672 : s.look === 'glass' ? 0xdfe8ef : 0xe9eef3
      boxes.push({ x: s.x, y: s.y + s.h / 2, z: s.z, w: s.hx * 2, h: s.h, d: s.hz * 2, yaw: s.yaw, look: s.look === 'tower' ? [0, 0.2, 0, 0.4][tone % 4] : s.look !== 'red' ? LOOKS[s.look] : s.h < 1.35 && Math.min(s.hx, s.hz) < 1 && s.h > 0.9 && !hung(w, s) ? 7 : hung(w, s) ? 8 : 4, top: hung(w, s) ? s.y : top, color })
      if (s.look === 'tower') { // a lip round the edge, so every drop reads
        for (const [ox, oz, ww, dd] of [[0, -s.hz + 0.1, s.hx * 2, 0.2], [0, s.hz - 0.1, s.hx * 2, 0.2], [-s.hx + 0.1, 0, 0.2, s.hz * 2], [s.hx - 0.1, 0, 0.2, s.hz * 2]]) {
          boxes.push({ x: s.x + ox * s.c + oz * s.s, y: top + 0.03, z: s.z - ox * s.s + oz * s.c, w: ww + 0.06, h: 0.1, d: dd + 0.06, yaw: s.yaw, look: 1, top: top + 0.1, color: 0xffffff })
        }
      }
    }
    for (const p of w.pads) {
      boxes.push({ x: p.x, y: p.y + 0.05, z: p.z, w: p.w, h: 0.1, d: p.d, yaw: p.yaw, look: 4, top: p.y + 0.1, color: RED })
      boxes.push({ x: p.x, y: p.y + 0.08, z: p.z, w: p.w * 0.7, h: 0.1, d: p.d * 0.5, yaw: p.yaw, look: 4, top: p.y + 0.14, color: 0xff6a4d })
    }
    this.shade(w)
    this.trim(w, boxes, rnd)
    this.city(w, boxes, rnd)
    const geo = new THREE.BoxGeometry(1, 1, 1)
    this.owned.push(geo)
    for (const far of [false, true]) {
      const set = boxes.filter((b) => !!b.far === far), g = geo.clone()
      this.owned.push(g)
      const mesh = new THREE.InstancedMesh(g, mat, set.length), info = new Float32Array(set.length * 2)
      set.forEach((b, i) => {
        q.setFromAxisAngle(up, b.yaw)
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, b.h, b.d)))
        mesh.setColorAt(i, col.setHex(b.color))
        info[i * 2] = b.look; info[i * 2 + 1] = b.top
      })
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2))
      mesh.castShadow = !far; mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.levelGroup.add(mesh)
      this.owned.push(mesh)
    }
    // slopes
    for (const s of w.solids) {
      if (!s.slope) continue
      const g = new THREE.BoxGeometry(s.hx * 2, 1, s.hz * 2), p = g.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? s.h + s.slope * p.getZ(i) : 0)
      g.computeVertexNormals()
      const info = new Float32Array(p.count * 2)
      for (let i = 0; i < p.count; i++) { info[i * 2] = 5; info[i * 2 + 1] = s.y + s.h + 8 }
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2))
      const sm = surface(); sm.color.setHex(0x6db4e6)
      const mesh = new THREE.Mesh(g, sm)
      mesh.position.set(s.x, s.y, s.z); mesh.rotation.y = s.yaw
      mesh.castShadow = mesh.receiveShadow = true
      this.levelGroup.add(mesh); this.owned.push(g, sm)
    }
    const red = new THREE.MeshLambertMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.25 })
    this.owned.push(red)
    for (const z of w.zips) {
      const g = new THREE.CylinderGeometry(0.035, 0.035, z.len, 6), mesh = new THREE.Mesh(g, red)
      mesh.position.set((z.a.x + z.b.x) / 2, (z.a.y + z.b.y) / 2, (z.a.z + z.b.z) / 2)
      mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3(z.dir.x, z.dir.y, z.dir.z))
      mesh.castShadow = true
      this.levelGroup.add(mesh); this.owned.push(g)
    }
    const last = w.gates[w.gates.length - 1]
    if (w.gates.length > 1) { // the finish: a ring painted on the roof
      const g = new THREE.RingGeometry(3.4, 4, 48).rotateX(-Math.PI / 2), g2 = new THREE.CircleGeometry(1.2, 32).rotateX(-Math.PI / 2)
      for (const k of [g, g2]) {
        const mesh = new THREE.Mesh(k, red)
        mesh.position.set(last.x - Math.sin(last.yaw) * 4, last.y + 0.03, last.z - Math.cos(last.yaw) * 4)
        this.levelGroup.add(mesh); this.owned.push(k)
      }
    }
  }

  /** A quad of contact shade under everything that stands on, or hangs over, a floor. */
  private shade(w: World) {
    const set: { s: Solid; y: number; r: number; k: number }[] = []
    for (const s of w.solids) {
      if (s.look === 'tower' || s.look === 'roof' || s.slope) continue
      let y = -Infinity
      for (const o of w.solids) if (o !== s && !o.slope && w.outside(o, s.x, s.z) === 0) { const t = w.topAt(o, s.x, s.z); if (t < s.y + 0.1 && t > y) y = t }
      const gap = s.y - y
      if (gap < 1.6) set.push({ s, y, r: Math.min(2.6, 0.5 + s.h * 0.55) + gap * 0.5, k: gap > 0.1 ? 0.75 : 1 })
      // buildings a wall grows out of have no floor here: nothing to shade
    }
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = contact(), mesh = new THREE.InstancedMesh(g, mat, set.length)
    const box = new Float32Array(set.length * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    set.forEach(({ s, y, r, k }, i) => {
      box.set([s.hx, s.hz, r, k], i * 4)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, y + 0.012, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3((s.hx + r) * 2, 1, (s.hz + r) * 2)))
      mesh.setColorAt(i, c.setHex(s.look === 'red' ? RED : 0x808080))
    })
    g.setAttribute('aBox', new THREE.InstancedBufferAttribute(box, 4))
    mesh.frustumCulled = false; mesh.renderOrder = 1
    this.levelGroup.add(mesh); this.owned.push(g, mat, mesh)
  }

  /** Things to look at that nobody can touch: masts, ducts on plant, pipes along the outside of a roof. */
  private trim(w: World, boxes: Box[], rnd: () => number) {
    const put = (s: Solid, ox: number, oz: number, y: number, ww: number, h: number, d: number, color: number, look = 1) =>
      boxes.push({ x: s.x + ox * s.c + oz * s.s, y: y + h / 2, z: s.z - ox * s.s + oz * s.c, w: ww, h, d, yaw: s.yaw, look, top: y + h, color })
    for (const s of w.solids) {
      const top = s.y + s.h
      if (s.look === 'prop' && s.h > 0.9) {
        put(s, 0, 0, top, s.hx * 2 + 0.08, 0.07, s.hz * 2 + 0.08, 0xffffff) // a cap with a lip
        const k = rnd()
        if (k < 0.4) { const h = 2 + rnd() * 3.5; put(s, 0, 0, top, 0.07, h, 0.07, 0x4d5863, 2); put(s, 0, 0, top + h * 0.72, 0.9, 0.05, 0.05, 0x4d5863, 2); put(s, 0, 0, top + h * 0.86, 0.55, 0.05, 0.05, 0x4d5863, 2) }
        else if (k < 0.75) put(s, 0, 0, top + 0.07, Math.min(0.8, s.hx), 0.3, Math.min(0.8, s.hz), 0x9aa7b3, 2) // a fan housing
      }
      if (s.look === 'tower') {
        const n = Math.floor(s.hz / 3)
        for (let i = 0; i < n; i++) if (rnd() < 0.5) { // outside air units, hung below the lip
          const side = rnd() < 0.5 ? -1 : 1, z = (rnd() * 2 - 1) * (s.hz - 1.5)
          put(s, side * (s.hx + 0.3), z, top - 3 - Math.floor(rnd() * 4) * 3.4, 0.6, 0.8, 1.1, 0xdfe6ec)
        }
        put(s, s.hx + 0.09, s.hz - 0.7, top - 40, 0.16, 39.4, 0.16, 0xb9c4ce, 2) // a downpipe
      }
    }
  }

  private city(w: World, boxes: Box[], rnd: () => number) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const s of w.solids) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z) }
    const near = (x: number, z: number) => {
      let d = Infinity
      for (const s of w.solids) if (s.look === 'tower' || s.slope) d = Math.min(d, w.outside(s, x, z))
      for (const c of w.zips) for (let k = 0; k <= 1; k += 0.1) d = Math.min(d, Math.hypot(c.a.x + (c.b.x - c.a.x) * k - x, c.a.z + (c.b.z - c.a.z) * k - z) - 4)
      return d
    }
    const cell = 34, street = -66
    for (let x = Math.floor((x0 - 330) / cell) * cell; x < x1 + 330; x += cell) for (let z = Math.floor((z0 - 330) / cell) * cell; z < z1 + 330; z += cell) {
      const parts = rnd() < 0.35 ? 2 : 1
      for (let i = 0; i < parts; i++) {
        const bw = 13 + rnd() * 11, bd = 13 + rnd() * 11, px = x + (rnd() - 0.5) * 6, pz = z + (rnd() - 0.5) * 6
        const d = near(px, pz) - Math.max(bw, bd) * 0.71
        if (d < 3) continue
        const tall = d > 45 && rnd() < 0.3
        const top = tall ? 14 + rnd() * 62 : d > 14 ? -34 + rnd() * 34 : -52 + rnd() * 18
        const color = rnd() < 0.07 ? ACCENTS[Math.floor(rnd() * 4)] : TOWERS[Math.floor(rnd() * 5)]
        boxes.push({ x: px, y: (top + street) / 2, z: pz, w: bw, h: top - street, d: bd, yaw: 0, look: tall && rnd() < 0.55 ? 0.4 : [0, 0, 0.2, 0.4][Math.floor(rnd() * 4)], top, color, far: true })
        if (rnd() < 0.6) boxes.push({ x: px + (rnd() - 0.5) * bw * 0.5, y: top + 1.2, z: pz + (rnd() - 0.5) * bd * 0.5, w: 3 + rnd() * 4, h: 2.4 + rnd() * 2, d: 3 + rnd() * 4, yaw: 0, look: 1, top: top + 3, color: 0xe9eef3, far: true })
      }
    }
    // the street, with a little traffic to make the drop feel deep
    const g = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0xa9bccb })
    const floor = new THREE.Mesh(g, mat); floor.position.set((x0 + x1) / 2, street, (z0 + z1) / 2)
    this.levelGroup.add(floor); this.owned.push(g, mat)
    const cg = new THREE.BoxGeometry(2, 1.6, 4.4), cm = new THREE.MeshLambertMaterial(), n = 260
    const mesh = new THREE.InstancedMesh(cg, cm, n), at = [], c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const along = rnd() < 0.5, lane = rnd() < 0.5 ? -2.2 : 2.2
      const gx = Math.floor((x0 - 100 + rnd() * (x1 - x0 + 200)) / cell) * cell + cell / 2, gz = Math.floor((z0 - 100 + rnd() * (z1 - z0 + 200)) / cell) * cell + cell / 2
      at.push({ x: along ? gx + rnd() * 400 : gx + lane, z: along ? gz + lane : gz + rnd() * 400, along, v: Math.sign(lane) * (8 + rnd() * 8), y: street + 0.8 })
      mesh.setColorAt(i, c.setHex([0xffffff, 0x2a3440, 0xe8231b, 0xffc928, 0x1f6fe0][Math.floor(rnd() * 5)]))
    }
    mesh.frustumCulled = false
    this.levelGroup.add(mesh); this.owned.push(cg, cm, mesh)
    this.cars = { mesh, at }
  }

  private m = new THREE.Matrix4()
  update(t: number, eye: THREE.Vector3) {
    this.dome.position.copy(eye)
    // keep shadows sharp round the runner, moving in whole texels so they do not swim
    const step = 96 / this.sun.shadow.mapSize.x * 4
    const x = Math.round(eye.x / step) * step, y = Math.round(eye.y / step) * step, z = Math.round(eye.z / step) * step
    this.sun.target.position.set(x, y - 4, z)
    this.sun.position.set(x, y - 4, z).addScaledVector(SUN, 130)
    if (this.cars) {
      this.cars.at.forEach((c, i) => {
        const o = ((c.v * t) % 400 + 400) % 400 - 200
        this.m.makeRotationY(c.along ? Math.PI / 2 : 0).setPosition(c.along ? c.x + o : c.x, c.y, c.along ? c.z : c.z + o)
        this.cars!.mesh.setMatrixAt(i, this.m)
      })
      this.cars.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
