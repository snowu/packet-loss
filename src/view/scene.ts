// Draws the world: every box in one instanced mesh, slopes, cables, the far city and the sky.
import * as THREE from 'three'
import type { Look, Solid, World } from '../sim/world'
import { MOODS, type Mood } from './mood'
import { SHEET, signs, tallAt, tallColor, wideAt, wideColor } from './signs'
import { setMood, sky, surface, U } from './surface'
import { Weather } from './weather'

export const RED = 0xff2a1a
interface Box { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; look: number; top: number; color: number; far?: boolean }
const LOOKS: Record<Look, number> = { tower: 0, roof: 0, prop: 1, duct: 2, wall: 3, red: 4, slope: 5, glass: 6 }
const STRIP = 9 // a strip of light

/** Red things with air beneath them are for sliding under. */
const hung = (w: World, s: Solid) => s.look === 'red' && s.h < 2 && Math.min(s.hx, s.hz) < 1 && !w.solids.some((o) => o !== s && Math.abs(w.topAt(o, s.x, s.z) - s.y) < 0.1 && w.outside(o, s.x, s.z) === 0)

const rng = (n: number) => () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)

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
        gl_FragColor = vec4(mix(vec3(.01, .01, .03), vec3(1.6, .10, .04), red), k * mix(.62, .42, red) * vBox.w);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

interface Sign { x: number; y: number; z: number; yaw: number; w: number; h: number; uv: [number, number, number, number]; color: string; out: number }

export class Scene {
  scene = new THREE.Scene()
  weather: Weather
  mood: Mood = MOODS.storm
  private key = new THREE.DirectionalLight(0xffffff, 1)
  private fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1)
  private dir = new THREE.Vector3(0, 1, 0)
  private dome = sky()
  private cars: { mesh: THREE.InstancedMesh; at: { x: number; z: number; along: boolean; v: number; y: number }[] } | null = null
  private owned: { dispose(): void }[] = []
  private levelGroup = new THREE.Group()
  private glows: { at: THREE.Vector3; color: THREE.Color; d: number }[] = []

  constructor(shadow: number, private lights: number, drops: number) {
    const s = this.scene, l = this.key
    this.weather = new Weather(drops)
    s.fog = new THREE.FogExp2(0, 0.004)
    s.add(this.dome, this.fill, l, l.target, this.levelGroup, this.weather.group)
    l.castShadow = true
    l.shadow.mapSize.set(shadow, shadow)
    const c = l.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 260
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.06
  }

  load(w: World, mood: Mood) {
    for (const o of this.owned.splice(0)) o.dispose()
    this.levelGroup.clear(); this.glows = []
    this.mood = mood; setMood(mood)
    const fog = this.scene.fog as THREE.FogExp2; fog.color.setHex(mood.haze); fog.density = mood.thick
    this.dir.set(...mood.keyDir).normalize(); this.key.color.setHex(mood.key); this.fill.color.setHex(mood.over); this.fill.groundColor.setHex(mood.under)
    this.weather.set(mood.rain, mood.storm)
    const mat = surface(this.lights), rnd = rng(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color()
    this.owned.push(mat)
    const boxes: Box[] = []
    let tone = 0
    for (const s of w.solids) {
      if (s.slope) continue
      const top = s.y + s.h
      const color = s.look === 'tower' ? mood.walls[++tone % 5]
        : s.look === 'red' ? RED : s.look === 'duct' ? 0x23223a : mood.prop
      boxes.push({ x: s.x, y: s.y + s.h / 2, z: s.z, w: s.hx * 2, h: s.h, d: s.hz * 2, yaw: s.yaw, look: s.look === 'tower' ? [0, 0.2, 0, 0.4][tone % 4] : s.look !== 'red' ? LOOKS[s.look] : s.h < 1.35 && Math.min(s.hx, s.hz) < 1 && s.h > 0.9 && !hung(w, s) ? 7 : hung(w, s) ? 8 : 4, top: hung(w, s) ? s.y : top, color })
      if (s.look === 'tower') { // a lip round the edge, so every drop reads
        for (const [ox, oz, ww, dd] of [[0, -s.hz + 0.03, s.hx * 2, 0.06], [0, s.hz - 0.03, s.hx * 2, 0.06], [-s.hx + 0.03, 0, 0.06, s.hz * 2], [s.hx - 0.03, 0, 0.06, s.hz * 2]]) {
          boxes.push({ x: s.x + ox * s.c + oz * s.s, y: top + 0.01, z: s.z - ox * s.s + oz * s.c, w: ww + 0.04, h: 0.05, d: dd + 0.06, yaw: s.yaw, look: STRIP, top: top + 0.1, color: 0 })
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
    this.hang(w, boxes, rnd)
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
      const sm = surface(this.lights); sm.color.setHex(mood.prop)
      const mesh = new THREE.Mesh(g, sm)
      mesh.position.set(s.x, s.y, s.z); mesh.rotation.y = s.yaw
      mesh.castShadow = mesh.receiveShadow = true
      this.levelGroup.add(mesh); this.owned.push(g, sm)
    }
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(1.05) })
    this.owned.push(red)
    for (const z of w.zips) {
      const g = new THREE.CylinderGeometry(0.024, 0.024, z.len, 6), mesh = new THREE.Mesh(g, red)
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
        put(s, 0, 0, top, s.hx * 2 + 0.08, 0.07, s.hz * 2 + 0.08, this.mood.prop) // a cap with a lip
        const k = rnd()
        if (k < 0.4) { const h = 2 + rnd() * 3.5; put(s, 0, 0, top, 0.07, h, 0.07, 0x1a1930, 2); put(s, 0, 0, top + h, 0.1, 0.1, 0.1, 0, STRIP); put(s, 0, 0, top + h * 0.72, 0.9, 0.05, 0.05, 0x1a1930, 2); put(s, 0, 0, top + h * 0.86, 0.55, 0.05, 0.05, 0x1a1930, 2) }
        else if (k < 0.75) put(s, 0, 0, top + 0.07, Math.min(0.8, s.hx), 0.3, Math.min(0.8, s.hz), 0x35335a, 2) // a fan housing
      }
      if (s.look === 'tower') {
        const n = Math.floor(s.hz / 3)
        for (let i = 0; i < n; i++) if (rnd() < 0.5) { // outside air units, hung below the lip
          const side = rnd() < 0.5 ? -1 : 1, z = (rnd() * 2 - 1) * (s.hz - 1.5)
          put(s, side * (s.hx + 0.3), z, top - 3 - Math.floor(rnd() * 4) * 3.4, 0.6, 0.8, 1.1, 0x6d6a96)
        }
        put(s, s.hx + 0.09, s.hz - 0.7, top - 40, 0.16, 39.4, 0.16, 0x35335a, 2) // a downpipe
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
        const color = this.mood.walls[Math.floor(rnd() * 5)]
        boxes.push({ x: px, y: (top + street) / 2, z: pz, w: bw, h: top - street, d: bd, yaw: 0, look: tall && rnd() < 0.55 ? 0.4 : [0, 0, 0.2, 0.4][Math.floor(rnd() * 4)], top, color, far: true })
        if (rnd() < 0.6) boxes.push({ x: px + (rnd() - 0.5) * bw * 0.5, y: top + 1.2, z: pz + (rnd() - 0.5) * bd * 0.5, w: 3 + rnd() * 4, h: 2.4 + rnd() * 2, d: 3 + rnd() * 4, yaw: 0, look: 1, top: top + 3, color: this.mood.prop, far: true })
      }
    }
    // the street, with a little traffic to make the drop feel deep
    const g = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.mood.deep).multiplyScalar(0.8) })
    const floor = new THREE.Mesh(g, mat); floor.position.set((x0 + x1) / 2, street, (z0 + z1) / 2)
    this.levelGroup.add(floor); this.owned.push(g, mat)
    // traffic: lamps on the street, and flyers keeping to the lanes between the blocks
    const cg = new THREE.BoxGeometry(1, 1, 1), cm = new THREE.MeshBasicMaterial(), n = 420
    const mesh = new THREE.InstancedMesh(cg, cm, n), at = [], c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const along = rnd() < 0.5, dir = rnd() < 0.5 ? -1 : 1, high = i % 3 === 0
      const gx = Math.floor((x0 - 100 + rnd() * (x1 - x0 + 200)) / cell) * cell + cell / 2, gz = Math.floor((z0 - 100 + rnd() * (z1 - z0 + 200)) / cell) * cell + cell / 2
      const y = !high ? street + 0.8 + Math.floor(rnd() * 3) * 9 : rnd() < 0.55 ? 34 + rnd() * 26 : -30 + rnd() * 8
      at.push({ x: along ? gx + rnd() * 400 : gx + dir * 2.2, z: along ? gz + dir * 2.2 : gz + rnd() * 400, along, v: dir * (10 + rnd() * 14), y })
      mesh.setColorAt(i, c.setHex(dir > 0 ? 0xfff0cf : [0xffb03d, this.mood.neon[0], this.mood.neon[4]][i % 3]).multiplyScalar(1.7))
    }
    mesh.frustumCulled = false
    this.levelGroup.add(mesh); this.owned.push(cg, cm, mesh)
    this.cars = { mesh, at }
  }

  /** Billboards standing beside the way, and neon down the sides of the towers. */
  private hang(w: World, boxes: Box[], rnd: () => number) {
    const set: Sign[] = [], way = [...w.route, ...w.short]
    const clear = (x: number, z: number, y: number, r: number) => {
      for (const s of w.solids) if (s.y + s.h > y - 4 && w.outside(s, x, z) < r) return false
      for (const z0 of w.zips) for (let k = 0; k <= 1; k += 0.05) if (Math.hypot(z0.a.x + (z0.b.x - z0.a.x) * k - x, z0.a.z + (z0.b.z - z0.a.z) * k - z) < r + 2) return false
      for (let i = 1; i < way.length; i++) for (let k = 0; k <= 1; k += 0.1) if (Math.hypot(way[i - 1].x + (way[i].x - way[i - 1].x) * k - x, way[i - 1].z + (way[i].z - way[i - 1].z) * k - z) < r + 3) return false
      return true
    }
    let n = 0
    const step = 9
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i], len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len > 60) continue
      for (let d = 0; d < len; d += step) {
        const k = d / len, dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, side = rnd() < 0.5 ? -1 : 1, off = 13 + rnd() * 17, big = rnd() < 0.4 ? 1.5 : 1
        const wide = 8.4 * big, x = a.x + (b.x - a.x) * k - dz * side * off, z = a.z + (b.z - a.z) * k + dx * side * off, y = a.y + (b.y - a.y) * k + 1.5 + rnd() * 5
        if (!clear(x, z, y, wide / 2 + 1) || set.some((s) => Math.hypot(s.x - x, s.z - z) < 17)) continue
        const yaw = Math.atan2(dz * side - dx * 0.75, -dx * side - dz * 0.75), id = n++ % SHEET.wide, h = wide / 2
        set.push({ x, y: y + h / 2, z, yaw, w: wide, h, uv: wideAt(id), color: wideColor(id), out: 1 })
        const base = y - 1.6, c = Math.cos(yaw), s = Math.sin(yaw), look = [0, 0.2, 0.4][n % 3]
        // it stands on a building of its own
        boxes.push({ x: x - s * 1.5, y: (base - 66) / 2, z: z - c * 1.5, w: wide + 2.4, h: base + 66, d: 8, yaw, look, top: base, color: this.mood.walls[n % 5] })
        boxes.push({ x: x - s * 0.24, y: y + h / 2, z: z - c * 0.24, w: wide + 0.4, h: h + 0.4, d: 0.36, yaw, look: 2, top: y + h, color: 0x17162c })
        for (const o of [-0.36, 0.36]) boxes.push({ x: x + c * o * wide - s * 0.5, y: y - 0.7, z: z - s * o * wide - c * 0.5, w: 0.2, h: 2.2, d: 0.2, yaw, look: 2, top: y, color: 0x17162c })
      }
    }
    // blades: they stick out from a wall, so you read them as you run at them
    let t = 0
    for (const s of w.solids) {
      if (s.look !== 'tower' || s.hz < 3) continue
      for (const side of [-1, 1]) for (const e of [-1, 1]) {
        if (rnd() < 0.35) continue
        const wd = 1.5, h = 6, ox = side * (s.hx + 0.25 + wd / 2), oz = e * (s.hz - 1.2), x = s.x + ox * s.c + oz * s.s, z = s.z - ox * s.s + oz * s.c, y = s.y + s.h - 1.6 - h / 2
        if (w.solids.some((o) => o !== s && o.y + o.h > y - h && w.outside(o, x, z) < 2.4) || way.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue
        const id = t++ % SHEET.tall
        for (const f of [0, Math.PI]) set.push({ x: x + Math.sin(s.yaw + f) * 0.09, y, z: z + Math.cos(s.yaw + f) * 0.09, yaw: s.yaw + f, w: wd, h, uv: tallAt(id), color: tallColor(id), out: f ? 0 : 0.6 })
        boxes.push({ x, y, z, w: wd + 0.1, h: h + 0.1, d: 0.14, yaw: s.yaw, look: 2, top: y + h / 2, color: 0x17162c })
      }
    }
    // and over the city further off
    for (const b of boxes.filter((o) => o.far && o.look < 0.5 && o.top > 8)) {
      if (rnd() < 0.55) continue
      const f = Math.floor(rnd() * 4) * Math.PI / 2, id = Math.floor(rnd() * SHEET.wide), half = (f % Math.PI ? b.w : b.d) / 2 + 0.3, wide = Math.min(b.w, b.d) * 0.9
      set.push({ x: b.x + Math.sin(f) * half, y: b.top - wide / 4 - 3, z: b.z + Math.cos(f) * half, yaw: f, w: wide, h: wide / 2, uv: wideAt(id), color: wideColor(id), out: 0 })
    }
    const g = new THREE.PlaneGeometry(1, 1), info = new Float32Array(set.length * 4), seed = new Float32Array(set.length)
    const mat = new THREE.ShaderMaterial({
      fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: signs() }, uTime: U.uTime },
      vertexShader: `attribute vec4 aUv; attribute float aSeed; varying vec2 q; varying vec2 px; varying float s;
        #include <fog_pars_vertex>
        void main(){ q = aUv.xy + uv * aUv.zw; px = uv * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); s = aSeed; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D t; uniform float uTime; varying vec2 q; varying vec2 px; varying float s;
        #include <common>
        #include <fog_pars_fragment>
        void main(){ vec3 c = texture2D(t, q).rgb; vec2 f = fwidth(px) + 1e-4, l = abs(fract(px * 14.) - .5) * 2.; float dots = mix(1., .62 + .5 * (1. - l.x * l.x) * (1. - l.y * l.y), clamp(1.4 - max(f.x, f.y) * 30., 0., 1.));
          float hum = .94 + .06 * sin(uTime * 3. + s * 40.); float bad = step(.86, s) * step(.93, sin(uTime * 1.7 + s * 50.) * sin(uTime * 5.3)); // a few are on their way out
          float scan = 1. + .16 * smoothstep(.05, 0., abs(fract(px.y * .12 - uTime * .22 + s) - .5));
          gl_FragColor = vec4(c * dots * hum * scan * (1. - bad * .7) * 1.75, 1.);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.InstancedMesh(g, mat, set.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    set.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(s.w, s.h, 1)))
      info.set(s.uv, i * 4); seed[i] = rnd()
      if (s.out) this.glows.push({ at: new THREE.Vector3(s.x + Math.sin(s.yaw), s.y, s.z + Math.cos(s.yaw)), color: new THREE.Color(s.color).multiplyScalar(s.out), d: 0 })
    })
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(info, 4)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
    mesh.frustumCulled = false; this.levelGroup.add(mesh); this.owned.push(g, mat, mesh)
  }

  private m = new THREE.Matrix4()
  update(t: number, dt: number, eye: THREE.Vector3, vel: THREE.Vector3) {
    this.dome.position.copy(eye); U.uTime.value = t % 3600
    this.weather.update(dt, eye, vel)
    const f = U.uFlash.value; this.key.intensity = this.mood.keyPower * (1 + f * 1.6); this.fill.intensity = this.mood.fill * (1 + f * 1.1)
    // the nearest signs shine on the roof; the last in line fades out, so none is seen to switch
    for (const g of this.glows) g.d = g.at.distanceTo(eye)
    this.glows.sort((a, b) => a.d - b.d)
    const edge = this.glows[this.lights]?.d ?? 99
    for (let i = 0; i < this.lights; i++) {
      const g = this.glows[i], k = g ? Math.max(0, Math.min(1, (edge - g.d) / 7)) : 0
      if (g) { U.uLight.value[i].set(g.at.x, g.at.y, g.at.z, k); U.uLightCol.value[i].copy(g.color) } else U.uLight.value[i].set(0, 999, 0, 0)
    }
    // keep shadows sharp round the runner, moving in whole texels so they do not swim
    const step = 96 / this.key.shadow.mapSize.x * 4
    const x = Math.round(eye.x / step) * step, y = Math.round(eye.y / step) * step, z = Math.round(eye.z / step) * step
    this.key.target.position.set(x, y - 4, z)
    this.key.position.set(x, y - 4, z).addScaledVector(this.dir, 130)
    if (this.cars) {
      this.cars.at.forEach((c, i) => {
        const o = ((c.v * t) % 400 + 400) % 400 - 200
        this.m.makeScale(c.along ? 4.4 : 0.5, 0.35, c.along ? 0.5 : 4.4).setPosition(c.along ? c.x + o : c.x, c.y, c.along ? c.z : c.z + o)
        this.cars!.mesh.setMatrixAt(i, this.m)
      })
      this.cars.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
