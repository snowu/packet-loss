// Draws the world: every box in one instanced mesh, slopes, cables, the far city and the sky.
import * as THREE from 'three'
import { air, blades, lifts, lines, rises } from './lifts'
import { Endless, type Part } from '../sim/endless'
import type { Look, Solid, World } from '../sim/world'
import { bevelled, lend, Kit } from './kit'
import { MOODS, type Mood } from './mood'
import { holo, murals, paint, post, signs, tall, wide as screen } from './signs'
import { Cell, City } from '../sim/city'
import { PITCH } from '../sim/blocks'
import { beams, BLINK, Cars, metal, type Lane } from './cars'
import { setMood, sky, surface, tarmac, U } from './surface'
import { Weather } from './weather'

export const RED = 0xff2a1a
const HOT = new THREE.Color(RED).multiplyScalar(1.05)
interface Box { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; look: number; top: number; color: number; far?: boolean }
const LOOKS: Record<Look, number> = { tower: 0, roof: 0, prop: 1, duct: 2, wall: 3, red: 4, slope: 5, glass: 6, fence: 2, tiles: 13 }
const STRIP = 9 // a strip of light

/** Red things with air beneath them are for sliding under. */
const hung = (w: World, s: Solid) => s.look === 'red' && s.h < 2 && Math.min(s.hx, s.hz) < 1 && !w.all.some((o) => o !== s && Math.abs(w.topAt(o, s.x, s.z) - s.y) < 0.1 && w.outside(o, s.x, s.z) === 0)

/** What a red thing across the way is made as: something you would find on a roof. Always the same one in the same place. */
export const FORMS = { over: ['main', 'lines'], deep: ['trunk', 'lines', 'trunk'], under: ['air', 'spiral', 'bridge'] } as const
export function form(w: World, s: Solid) {
  if (s.look !== 'red') return null
  if (Math.min(s.hx, s.hz) >= 1 && s.h > 0.95 && s.h < 4.5 && !s.slope) return 'chiller'
  const d = Math.min(s.hx, s.hz) * 2, l = Math.max(s.hx, s.hz) * 2, set = hung(w, s) ? (s.h > 0.9 && d > 0.9 ? FORMS.under : null) : s.h > 0.75 && s.h < 1.4 && d > 0.5 && d < 2 && l > 2 ? (d < 1.05 ? FORMS.over : FORMS.deep) : null
  return set && set[Math.floor(Math.abs(Math.sin(Math.round(s.x) * 12.9 + Math.round(s.z) * 7.3 + 1) * 43.7)) % set.length]
}
/** The long walls to run along, standing free. */
const screenish = (s: Solid) => s.look === 'red' && s.h > 8 && Math.min(s.hx, s.hz) > 0.3 && Math.min(s.hx, s.hz) < 0.6 && Math.max(s.hx, s.hz) > 2.5
interface Far { at: number[]; tint: number[]; info: number[]; n: number }
/** Every part of town is built its own way: small windows in brick, glass, or sheds of ribbed sheet. */
const FRONTS = { old: [0, 0, 0, 0.2], core: [0.4, 0.2, 0.4, 0.4], works: [0.45, 0.45, 0.2, 0.45] }, SHADES = { old: [0x9a5548, 0x84505a, 0xa87058, 0x6e4a5c, 0x96666a], core: null, works: [0x5f7a78, 0x86705c, 0x54708a, 0x8a7a54, 0x646c7c] }
const front = (w: World, tone: number) => (w instanceof Cell ? FRONTS[w.block.at] : [0, 0.2, 0, 0.4])[tone % 4]
const shadeOf = (at: keyof typeof SHADES, tone: number, walls: number[]) => { const own = SHADES[at]; return own ? new THREE.Color(walls[tone % 5]).lerp(new THREE.Color(own[tone % 5]), 0.6).getHex() : walls[tone % 5] }
const shade = (w: World, tone: number, walls: number[]) => (w instanceof Cell ? shadeOf(w.block.at, tone, walls) : walls[tone % 5])
/** The bars of a gate: plain red, with nothing hung on them. */
const slim = (s: Solid) => s.look === 'red' && (Math.max(s.hx, s.hz) < 0.2 || s.h < 0.4 && Math.min(s.hx, s.hz) < 0.15)

const rng = (n: number) => () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)

/** Soft shade, and a blush of colour, where things meet the roof. Worked out from the box itself, so it costs one flat quad each. */
function contact() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color() } }]),
    vertexShader: `attribute vec4 aBox; varying vec2 q; varying vec4 vBox; varying vec3 vC;
      #include <fog_pars_vertex>
      void main(){ q = position.xz * (aBox.xy + aBox.z) * 2.; vBox = aBox; vC = instanceColor;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 q; varying vec4 vBox; varying vec3 vC; uniform float uSense;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec2 e = abs(q) - vBox.xy; float d = length(max(e, 0.)) / vBox.z; if (d >= 1.) discard;
        float k = pow(1. - d, 2.4); float red = step(vC.g * 3., vC.r) * uSense;
        gl_FragColor = vec4(mix(vec3(.01, .01, .03), vec3(1.6, .10, .04), red), k * mix(.62, .13, red) * vBox.w);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.uniforms.uSense = U.uSense
  return m
}

/** One stretch of the city: all of it, or a piece of a course that is still being built. */
type Put = (s: Solid, ox: number, oz: number, y: number, w: number, h: number, d: number, color: number, look?: number) => void
interface Block { cell?: Cell; stand?: THREE.InstancedMesh; art: { x: number; y: number; z: number; yaw: number; w: number; h: number; id: number }[]; fronts: { x: number; y: number; z: number; yaw: number; w: number; h: number }[]; part: Part | null; group: THREE.Group; owned: { dispose(): void }[]; kit: Kit; glows: { at: THREE.Vector3; color: THREE.Color; d: number }[]; near: [THREE.InstancedMesh, THREE.InstancedMesh][]; paint: { s: Solid; top: number; k: number; u: number; v: number }[]; work: Generator | null }
interface Sign { x: number; y: number; z: number; yaw: number; w: number; h: number; uv: [number, number, number, number]; color: string; out: number }

const BOX = new THREE.BoxGeometry(1, 1, 1), SOFT = bevelled()
/** The grid the streets lie on, and how far down they are. */
const CELL = 34, STREET = -66
/** How much of an endless course is drawn. The way beyond `ahead` + `side` must be known, or it could run into a building.
    A piece also holds city well ahead of it, so it is kept long after it is passed. */
/** The same for the endless city, to the middle of a block. */
const CITY = { seen: 190, gone: 240, plain: 115, line: 480, far: 1800 }
const VIEW = { ahead: 340, behind: 470, side: 235 }

export class Scene {
  scene = new THREE.Scene()
  weather: Weather
  mood: Mood = MOODS.storm
  private key = new THREE.DirectionalLight(0xffffff, 1)
  private fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1)
  private dir = new THREE.Vector3(0, 1, 0)
  private dome = sky()
  private cars: Cars | null = null
  private owned: { dispose(): void }[] = []
  private level = new THREE.Group()
  private blocks: Block[] = []
  /** the block being built */
  private now!: Block
  private mats = new Map<string, THREE.Material>()
  private whole!: World
  private trash: { dispose(): void }[] = []
  private loading = false
  private lamps: Block['glows'] = []
  private taken = new Set<string>()
  private boards: { x: number; z: number }[] = []
  private floor!: THREE.Mesh
  /** 1 draws every small part; less, only those close by */
  detail = 1

  constructor(shadow: number, private lights: number, drops: number) {
    const s = this.scene, l = this.key
    this.weather = new Weather(drops)
    s.fog = new THREE.FogExp2(0, 0.004)
    s.add(this.dome, this.fill, l, l.target, this.level, this.weather.group)
    l.castShadow = true
    l.shadow.mapSize.set(shadow, shadow)
    const c = l.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 260
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.06
  }

  /** `bare`: only the light and the sky, for a place that is drawn some other way. */
  load(w: World, mood: Mood, bare = false) {
    this.trash.push(...this.owned.splice(0), ...this.blocks.flatMap((b) => b.owned))
    this.loading = true; this.level.clear(); this.blocks = []; this.lamps = []; this.taken.clear(); this.boards = []; this.gables = 0; this.line = null; this.whole = w
    this.mood = mood; setMood(mood)
    const fog = this.scene.fog as THREE.FogExp2; fog.color.setHex(mood.haze); fog.density = mood.thick
    this.dir.set(...mood.keyDir).normalize(); this.key.color.setHex(mood.key); this.fill.color.setHex(mood.over); this.fill.groundColor.setHex(mood.under)
    this.weather.set(mood)
    if (bare) { this.cars = null; this.loading = false; return }
    this.street(w)
    // materials last: throwing one away would mean compiling it again for the next place
    this.slab().color.setHex(mood.prop); this.worn().color.setHex(mood.prop).lerp(new THREE.Color(0xffffff), 0.2)
    this.warm()
    if (w instanceof City) this.round(w.start.x, w.start.z, true); else if (w instanceof Endless) this.follow(0); else this.open(null)
  }

  /** Still putting the place up: call `build` until it is not. */
  get busy() { return this.loading && (this.loading = this.blocks.some((b) => b.work)) }

  private open(part: Part | null, cell?: Cell) {
    const b: Block = { cell, art: [], fronts: [], part, group: new THREE.Group(), owned: [], kit: new Kit(), glows: [], near: [], paint: [], work: null }
    b.work = this.raise(part ?? cell ?? this.whole, (part ?? cell)?.n ?? 0); this.level.add(b.group); this.blocks.push(b)
    return b
  }

  /** Keep the pieces round someone this far along: ask for those ahead, throw away those behind. */
  follow(dist: number) {
    const w = this.whole
    if (!(w instanceof Endless)) return
    while (this.blocks.length && this.blocks[0].part!.to < dist - VIEW.behind) { const b = this.blocks.shift()!; b.group.removeFromParent(); this.trash.push(...b.owned); this.lamps = [] }
    const last = this.blocks[this.blocks.length - 1]?.part?.n ?? -1
    // the last one there is has no neighbour yet, so it cannot be drawn
    const next = w.parts.find((p, i) => p.n > last && i < w.parts.length - 1)
    if (next && next.from < dist + VIEW.ahead) { this.open(next); if (!dist) this.follow(dist) }
  }

  /** The same for a city that goes on in every direction: the blocks round a spot, nearest first. */
  round(x: number, z: number, all = false) {
    const w = this.whole
    if (!(w instanceof City)) return
    this.skyline(w, x, z)
    const far = (c: Cell) => Math.hypot(c.x - x, c.z - z), old = this.blocks.findIndex((b) => far(b.cell!) > CITY.gone)
    if (old >= 0) { const [b] = this.blocks.splice(old, 1); b.group.removeFromParent(); this.trash.push(...b.owned); this.lamps = [] }
    if (!all && this.blocks.some((b) => b.work)) return // one at a time, so the nearest is always next
    const next = [...w.cells.values()].filter((c) => far(c) < CITY.seen && c.settled && !this.blocks.some((b) => b.cell === c)).sort((a, b) => far(a) - far(b))
    for (const c of all ? next : next.slice(0, 1)) this.open(null, c)
  }

  /** They have been put down somewhere else: what is close by there comes first, behind the dark if it has to be built. */
  jump(x: number, z: number) {
    const w = this.whole; if (!(w instanceof City)) return
    const missing = [...w.cells.values()].filter((c) => Math.hypot(c.x - x, c.z - z) < 110 && c.settled && !this.blocks.some((b) => b.cell === c))
    for (const c of missing) this.open(null, c)
    this.loading = missing.length > 0
  }

  /** Get on with whatever is half built, for about this long. */
  build(ms: number) {
    // freeing buffers stalls the graphics card, so what is thrown away goes a few at a time
    for (const o of this.trash.splice(0, this.loading ? 60 : 3)) o.dispose()
    const b = this.blocks.find((k) => k.work), end = performance.now() + ms
    if (!b) return
    this.now = b
    do { if (b.work!.next().done) { b.work = null; this.lamps = []; return } } while (performance.now() < end)
  }

  /** One of each kind of mesh, down in the street, so nothing has to be compiled the first time it comes up. */
  private warm() {
    const g = new THREE.BoxGeometry(0.1, 0.1, 0.1), info = new Float32Array(48)
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); this.owned.push(g)
    for (const mat of [this.slab(), this.red(), ...Object.values(this.lifters())]) { const m = new THREE.Mesh(g, mat); m.position.y = -90; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.level.add(m) }
    const pg = new THREE.PlaneGeometry(0.1, 0.1), pm = new THREE.InstancedMesh(pg, this.mural(), 1); pg.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(2), 2)); pm.position.y = -90; pm.receiveShadow = true; pm.frustumCulled = false; this.level.add(pm); this.owned.push(pg, pm)
  }

  private mat<T extends THREE.Material>(name: string, make: () => T) { let m = this.mats.get(name); if (!m) { m = make(); this.mats.set(name, m) } return m as T }
  private slab() { return this.mat('slab', () => surface(this.lights)) }
  private worn() { return this.mat('paint', () => { const mat = new THREE.MeshLambertMaterial({ map: paint(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * .25 + aCell;') }
      return mat }) }
  private mural() { return this.mat('mural', () => { const t = murals(), mat = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.26, color: 0xb8b4c0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    mat.onBeforeCompile = (sh) => { sh.uniforms.uSense = U.uSense; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * .5 + aCell; vEmissiveMapUv = vMapUv;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSense;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float grey = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .10, .06) * (.35 + grey), uSense * .85); }')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;') }
    return mat }) }
  private lifters() { return { lines: this.mat('lines', lines), blades: this.mat('blades', blades), air: this.mat('air', air) } }
  private red() { return this.mat('red', () => new THREE.MeshBasicMaterial({ color: this.tint() })) }
  /** Cables and the finish are plain light: red with the instinct, pale without. */
  private tint(c = new THREE.Color()) { return c.setHex(0xaeb6d6).lerp(HOT, U.uSense.value) }
  /** Whether everything you can use shows red. It comes and goes softly. */
  sense = false

  /** Build one block, a small step at a time. */
  private *raise(w: World, n: number): Generator {
    const mood = this.mood
    const mat = this.mat('far', () => surface(this.lights)), rnd = rng(11 + n * 9973), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color()
    const boxes: Box[] = []
    let tone = n * 7
    for (const s of w.solids) {
      if (s.slope || s.look === 'fence' || form(w, s)) continue // modelled, in `trim`
      const top = s.y + s.h
      const color = s.look === 'tower' ? shade(w, ++tone, mood.walls)
        : s.look === 'red' ? RED : s.look === 'duct' ? 0x23223a : mood.prop
      boxes.push({ x: s.x, y: s.y + s.h / 2, z: s.z, w: s.hx * 2, h: s.h, d: s.hz * 2, yaw: s.yaw, look: s.look === 'tower' ? front(w, tone) : s.look === 'roof' ? 1 : s.look !== 'red' ? LOOKS[s.look] : slim(s) ? 4 : s.h < 1.35 && Math.min(s.hx, s.hz) < 1 && s.h > 0.9 && !hung(w, s) ? 7 : hung(w, s) ? 8 : 4, top: hung(w, s) ? s.y : top, color })
      if (s.look === 'roof' && s.h < 1) { // a walkway hung in the air: a beam under each edge, and light along it
        for (const o of [-1, 1]) { const ox = o * (s.hx - 0.35), x = s.x + ox * s.c, z = s.z - ox * s.s; boxes.push({ x, y: s.y - 0.16, z, w: 0.22, h: 0.32, d: s.hz * 2 - 0.1, yaw: s.yaw, look: 2, top: s.y, color: 0x23223a }, { x, y: s.y - 0.34, z, w: 0.08, h: 0.05, d: s.hz * 2 - 0.4, yaw: s.yaw, look: STRIP, top: s.y - 0.3, color: 0 }) }
      }
      if (s.look === 'tower' || s.look === 'roof') { // a lip round the edge, so every drop reads
        for (const [ox, oz, ww, dd] of [[0, -s.hz + 0.03, s.hx * 2, 0.06], [0, s.hz - 0.03, s.hx * 2, 0.06], [-s.hx + 0.03, 0, 0.06, s.hz * 2], [s.hx - 0.03, 0, 0.06, s.hz * 2]]) {
          boxes.push({ x: s.x + ox * s.c + oz * s.s, y: top + 0.01, z: s.z - ox * s.s + oz * s.c, w: ww + 0.04, h: 0.05, d: dd + 0.06, yaw: s.yaw, look: STRIP, top: top + 0.1, color: 0 })
        }
      }
    }
    for (const p of w.pads) {
      boxes.push({ x: p.x, y: p.y + 0.05, z: p.z, w: p.w, h: 0.1, d: p.d, yaw: p.yaw, look: 4, top: p.y + 0.1, color: RED })
      boxes.push({ x: p.x, y: p.y + 0.08, z: p.z, w: p.w * 0.7, h: 0.1, d: p.d * 0.5, yaw: p.yaw, look: 4, top: p.y + 0.14, color: 0xff6a4d })
    }
    for (const f of w.fans) for (let k = 0; k < 4; k++) { // the rim of a fan
      const a = f.yaw + k * Math.PI / 2; boxes.push({ x: f.x + Math.sin(a) * f.r, y: f.y + 0.03, z: f.z + Math.cos(a) * f.r, w: f.r * 2 + 0.12, h: 0.12, d: 0.12, yaw: a, look: 4, top: f.y + 0.1, color: RED })
    }
    yield
    this.shade(w); yield
    yield* this.trim(w, n, boxes, rnd)
    if (w instanceof Cell) this.crown(w, boxes, rnd); else yield* this.city(w, boxes, rnd)
    yield* this.hang(w, boxes, rnd)
    const round = this.mat('bevel', () => surface(this.lights, 'bevel')), parts = this.mat('part', () => surface(this.lights, 'part'))
    yield
    // near boxes go in blocks, so those behind you are skipped
    const blocks = new Map<string, Box[]>()
    for (const b of boxes) { const k = b.far ? 'far' : w instanceof Cell ? `${b.x > w.x} ${b.z > w.z}` : `${Math.floor(b.x / 40)} ${Math.floor(b.z / 40)}`; blocks.set(k, [...(blocks.get(k) ?? []), b]) }
    for (const [name, set] of blocks) {
      const far = name === 'far', g = lend(far ? BOX : SOFT)
      this.now.owned.push(g)
      const mesh = new THREE.InstancedMesh(g, far ? mat : round, set.length), info = new Float32Array(set.length * 2)
      set.forEach((b, i) => {
        q.setFromAxisAngle(up, b.yaw)
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, b.h, b.d)))
        mesh.setColorAt(i, col.setHex(b.color))
        info[i * 2] = b.look; info[i * 2 + 1] = b.top
      })
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2))
      mesh.castShadow = !far; mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.now.group.add(mesh)
      this.now.owned.push(mesh)
      if (!far) { // rounded edges are too fine to see from a way off: plain boxes stand in
        const g2 = lend(BOX); g2.setAttribute('aInfo', g.attributes.aInfo)
        const plain = new THREE.InstancedMesh(g2, mat, 0); plain.instanceMatrix = mesh.instanceMatrix; plain.instanceColor = mesh.instanceColor; plain.count = set.length
        plain.boundingSphere = mesh.boundingSphere; plain.castShadow = plain.receiveShadow = true; plain.visible = false
        this.now.group.add(plain); this.now.owned.push(g2, plain); this.now.near.push([mesh, plain])
      }
      yield
    }
    this.marks(); this.gallery(); yield
    if (w instanceof Cell) this.now.stand = this.stand(w, mat)
    yield* this.now.kit.build(parts, this.now.group, this.now.owned, this.lights > 4)
    // slopes
    for (const s of w.solids) {
      if (!s.slope) continue
      const g = new THREE.BoxGeometry(s.hx * 2, 1, s.hz * 2), p = g.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? s.h + s.slope * p.getZ(i) : 0)
      g.computeVertexNormals()
      const info = new Float32Array(p.count * 2)
      for (let i = 0; i < p.count; i++) { info[i * 2] = LOOKS[s.look === 'tiles' ? 'tiles' : 'slope']; info[i * 2 + 1] = s.y + s.h + 8 }
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2))
      const mesh = new THREE.Mesh(g, this.slab())
      mesh.position.set(s.x, s.y, s.z); mesh.rotation.y = s.yaw
      mesh.castShadow = mesh.receiveShadow = true
      this.now.group.add(mesh); this.now.owned.push(g)
    }
    const red = this.red()
    lifts(w, this.lifters(), this.now.group, this.now.owned)
    for (const z of w.zips) {
      if (rises(z)) continue
      const g = new THREE.CylinderGeometry(0.018, 0.018, z.len, 6), mesh = new THREE.Mesh(g, red)
      mesh.position.set((z.a.x + z.b.x) / 2, (z.a.y + z.b.y) / 2, (z.a.z + z.b.z) / 2)
      mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3(z.dir.x, z.dir.y, z.dir.z))
      mesh.castShadow = true
      this.now.group.add(mesh); this.now.owned.push(g)
    }
    const last = w.gates[w.gates.length - 1]
    if (w.gates.length > 1) { // the finish: a ring painted on the roof
      const g = new THREE.RingGeometry(3.4, 4, 48).rotateX(-Math.PI / 2), g2 = new THREE.CircleGeometry(1.2, 32).rotateX(-Math.PI / 2)
      for (const k of [g, g2]) {
        const mesh = new THREE.Mesh(k, red)
        mesh.position.set(last.x - Math.sin(last.yaw) * 4, last.y + 0.03, last.z - Math.cos(last.yaw) * 4)
        this.now.group.add(mesh); this.now.owned.push(k)
      }
    }
  }

  /** A quad of contact shade under everything that stands on, or hangs over, a floor. */
  private shade(w: World) {
    const set: { s: Solid; y: number; r: number; k: number }[] = []
    for (const s of w.solids) {
      if (s.look === 'tower' || s.look === 'roof' || s.slope) continue
      let y = -Infinity
      for (const o of w.all) if (o !== s && !o.slope && w.outside(o, s.x, s.z) === 0) { const t = w.topAt(o, s.x, s.z); if (t < s.y + 0.1 && t > y) y = t }
      const gap = s.y - y
      if (gap < 1.6) set.push({ s, y, r: Math.min(2.6, 0.5 + s.h * 0.55) + gap * 0.5, k: gap > 0.1 ? 0.75 : 1 })
      // buildings a wall grows out of have no floor here: nothing to shade
    }
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = this.mat('contact', contact), mesh = new THREE.InstancedMesh(g, mat, set.length)
    const box = new Float32Array(set.length * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    set.forEach(({ s, y, r, k }, i) => {
      box.set([s.hx, s.hz, r, k], i * 4)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, y + 0.012, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3((s.hx + r) * 2, 1, (s.hz + r) * 2)))
      mesh.setColorAt(i, c.setHex(s.look === 'red' ? RED : 0x808080))
    })
    g.setAttribute('aBox', new THREE.InstancedBufferAttribute(box, 4))
    mesh.computeBoundingSphere(); mesh.renderOrder = 1
    this.now.group.add(mesh); this.now.owned.push(g, mesh)
  }

  /** Things to look at that nobody can touch: window frames, balconies, plant, pipes, and steel behind the red. */
  private *trim(w: World, n: number, boxes: Box[], rnd: () => number) {
    const kit = this.now.kit, mood = this.mood, metal = mood.prop
    const put = (s: Solid, ox: number, oz: number, y: number, ww: number, h: number, d: number, color: number, look = 1) =>
      boxes.push({ x: s.x + ox * s.c + oz * s.s, y: y + h / 2, z: s.z - ox * s.s + oz * s.c, w: ww, h, d, yaw: s.yaw, look, top: y + h, color })
    const free = (s: Solid, x: number, z: number, y0: number, y1: number, r: number) => !w.all.some((o) => o !== s && o.y < y1 && o.y + o.h > y0 && w.outside(o, x, z) < r)
    const way = w.lines.flat()
    let tone = n * 7
    for (const s of w.solids) {
      yield
      const top = s.y + s.h, made = form(w, s)
      if (made === 'chiller') { // bays of it, as near square as they go
        const nx = Math.max(1, Math.round(s.hx / 1.25)), nz = Math.max(1, Math.round(s.hz / 1.25)), bx = s.hx * 2 / nx, bz = s.hz * 2 / nz
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const ox = -s.hx + (i + 0.5) * bx, oz = -s.hz + (k + 0.5) * bz; kit.put('chiller', s.x + ox * s.c + oz * s.s, s.y, s.z - ox * s.s + oz * s.c, s.yaw, 0xffffff, [bx, s.h, bz], top) }
        continue
      }
      if (made || s.look === 'fence') { // lengths of it, side by side
        const across = s.hx >= s.hz, l = (across ? s.hx : s.hz) * 2, d = (across ? s.hz : s.hx) * 2, end = made === 'trunk' ? (l < 4 ? l : Math.min(1.8, l / 3)) : 0, n = end === l ? 0 : Math.max(1, Math.round((l - end) / (made ? 2 : 1.35))), one = n ? (l - end) / n : 0
        if (end) { const near = Math.round(s.x + s.z) % 2 ? 1 : -1, pair = end === l && l > 2.6 ? 2 : 1 // a vent unit at one end, or one or two of them by themselves
          for (let i = 0; i < pair; i++) { const o = near * (l / 2 - (i + 0.5) * (end / pair)), ox = across ? o : 0, oz = across ? 0 : o; kit.put('unit', s.x + ox * s.c + oz * s.s, s.y, s.z - ox * s.s + oz * s.c, s.yaw + (across ? 0 : Math.PI / 2), 0xffffff, [end / pair, s.h, d], top) } }
        const from = end && Math.round(s.x + s.z) % 2 === 0 ? end - l / 2 : -l / 2
        for (let i = 0; i < n; i++) { const o = from + (i + 0.5) * one, ox = across ? o : 0, oz = across ? 0 : o; kit.put(made === 'air' && i % 4 === 1 ? 'grille' : made || 'fence', s.x + ox * s.c + oz * s.s, s.y, s.z - ox * s.s + oz * s.c, s.yaw + (across ? 0 : Math.PI / 2), made ? 0xffffff : metal, [one, s.h, made ? d : 1], top) }
        if (!made) { const e = across ? s.hx : s.hz; kit.put('fence', s.x + (across ? e * s.c : e * s.s), s.y, s.z + (across ? -e * s.s : e * s.c), s.yaw + (across ? 0 : Math.PI / 2), metal, [0.02, s.h, 1], top) }
        continue
      }
      if (slim(s)) continue
      if (s.look === 'prop' && s.h > 0.9) {
        put(s, 0, 0, top - 0.02, s.hx * 2 + 0.08, 0.07, s.hz * 2 + 0.08, metal) // a cap with a lip
        for (const x of [-1, 1]) for (const z of [-1, 1]) put(s, x * (s.hx - 0.03), z * (s.hz - 0.03), s.y, 0.12, s.h, 0.12, 0x35335a, 2) // corner posts
        if (Math.min(s.hx, s.hz) > 0.3) for (const [nx, nz, half, out] of [[0, 1, s.hx, s.hz], [0, -1, s.hx, s.hz], [1, 0, s.hz, s.hx], [-1, 0, s.hz, s.hx]]) {
          const wx = nx * s.c + nz * s.s, wz = -nx * s.s + nz * s.c, yaw = Math.atan2(wx, wz), n = Math.max(1, Math.round((half * 2 - 0.3) / 1.5)), one = (half * 2 - 0.3) / n, tall = Math.min(s.h - 0.35, 1.7)
          for (let i = 0; i < n; i++) {
            const o = -half + 0.15 + (i + 0.5) * one, x = s.x + wx * out - wz * o, z = s.z + wz * out + wx * o, y = s.y + 0.18 + tall / 2, q = rnd()
            if (q < 0.72) kit.put('louvre', x, y, z, yaw, metal, [one * 0.9, tall, 1]); else if (q < 0.88 && s.h > 1.5) kit.put('meter', x, s.y + 1.25, z, yaw, metal)
          }
        }
        const k = rnd(), fit = Math.min(1.3, Math.min(s.hx, s.hz) * 1.5)
        if (k < 0.4 && Math.min(s.hx, s.hz) > 0.35) { kit.put('mast', s.x, top, s.z, s.yaw, metal, Math.min(0.75, fit)); put(s, 0, 0, top + 9.8 * Math.min(0.75, fit), 0.1, 0.1, 0.1, 0, STRIP) }
        else if (k < 0.85) kit.put('fan', s.x, top + 0.04, s.z, s.yaw, metal, [fit, Math.min(1, fit), fit])
        else for (const e of [-0.25, 0.25]) kit.put('cowl', s.x + e * s.hx * 2 * s.c, top, s.z - e * s.hx * 2 * s.s, s.yaw + Math.floor(rnd() * 4) * Math.PI / 2, metal, Math.min(1, fit))
      }
      if (screenish(s)) { this.behind(w, s, boxes, rnd, put); continue }
      // red walls are panels on a steel frame, and the frame stands on feet
      if (s.look === 'red' && s.h > 1.6 && Math.min(s.hx, s.hz) < 0.6) {
        const wide = s.hx > s.hz, l = wide ? s.hx : s.hz, t = (wide ? s.hz : s.hx) - 0.05, n = Math.max(2, Math.round(l / 1.5))
        for (let i = 0; i <= n; i++) { const o = -l + (i / n) * l * 2; for (const e of [-1, 1]) put(s, wide ? o : e * t, wide ? e * t : o, s.y - 0.02, wide ? 0.09 : 0.14, 0.12, wide ? 0.14 : 0.09, 0x23223a, 2) }
        for (const e of [-1, 1]) put(s, wide ? e * (l + 0.02) : 0, wide ? 0 : e * (l + 0.02), s.y, wide ? 0.1 : t * 2 + 0.16, s.h + 0.06, wide ? t * 2 + 0.16 : 0.1, 0x23223a, 2)
      }
      if (s.look === 'red') { // clad every side that shows
        const low = hung(w, s) ? 0 : 0.02
        for (const [nx, nz, half, out] of [[0, 1, s.hx, s.hz], [0, -1, s.hx, s.hz], [1, 0, s.hz, s.hx], [-1, 0, s.hz, s.hx]]) {
          if (half < 0.6) continue
          const wx = nx * s.c + nz * s.s, wz = -nx * s.s + nz * s.c, yaw = Math.atan2(wx, wz), climb = s.h > 3 && half * 2 < 3.4, hurdle = s.h < 1.6
          const big = !climb && s.h >= 4, tall = climb ? 1.1 : hurdle ? s.h : big ? 1.9 : 2.2, rows = hurdle ? 1 : Math.max(1, Math.round((s.h - 0.16) / tall)), h = (s.h - 0.16 - low) / rows, n = climb ? 1 : Math.max(1, Math.round((half * 2 - 0.16) / (hurdle || big ? 1.9 : 2.5))), one = (half * 2 - 0.16) / n
          if (big) for (let i = 0; i <= n; i += 1) if (i % 3 === 0 || i === n) { const o = Math.max(-half + 0.1, Math.min(half - 0.1, -half + 0.08 + i * one)), x = s.x + wx * out - wz * o, z = s.z + wz * out + wx * o; if (!w.all.some((t) => t !== s && t.y < top - 1 && t.y + t.h > top - 1 && w.outside(t, x + wx * 0.06, z + wz * 0.06) === 0)) kit.put('post', x, s.y + s.h / 2, z, yaw, 0xffffff, [0.16, s.h, 0.09], top) }
          for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
            const o = -half + 0.08 + (i + 0.5) * one, x = s.x + wx * out - wz * o, z = s.z + wz * out + wx * o, y = top - 0.08 - (k + 0.5) * h
            if (w.all.some((t) => t !== s && t.y < y - h * 0.4 && t.y + t.h > y + h * 0.4 && w.outside(t, x + wx * 0.06, z + wz * 0.06) === 0)) continue
            const q = rnd(); kit.put(climb ? 'rungs' : hurdle ? 'flank' : s.h < 4 ? 'plate' : q < 0.5 ? 'cab' : q < 0.78 ? 'cabfan' : 'cabbox', x, y, z, yaw, 0xffffff, [one * 0.985, h * 0.985, 1], top)
          }
        }
      }
      if (s.look !== 'tower') continue
      put(s, 0, 0, top - 0.24, s.hx * 2 + 0.16, 0.2, s.hz * 2 + 0.16, metal) // folded metal over the edge
      const kind = tone = tone + 1, look = front(w, kind), wall = shade(w, kind, mood.walls)
      put(s, 0, 0, top - 0.55, s.hx * 2 + 0.24, 0.16, s.hz * 2 + 0.24, wall) // a cornice, with a smaller one under it
      put(s, 0, 0, top - 1.2, s.hx * 2 + 0.14, 0.1, s.hz * 2 + 0.14, wall)
      if (w instanceof Cell && w.block.at === 'old') { put(s, 0, 0, top - 0.95, s.hx * 2 + 0.56, 0.22, s.hz * 2 + 0.56, 0xb9a2a0); put(s, 0, 0, top - 4.9, s.hx * 2 + 0.22, 0.2, s.hz * 2 + 0.22, 0xb9a2a0) } // stone bands
      // the four walls, on the same grid the windows are drawn on
      for (const [nx, nz, half, out] of [[0, 1, s.hx, s.hz], [0, -1, s.hx, s.hz], [1, 0, s.hz, s.hx], [-1, 0, s.hz, s.hx]]) {
        const wx = nx * s.c + nz * s.s, wz = -nx * s.s + nz * s.c, tx = -wz, tz = wx, yaw = Math.atan2(wx, wz)
        const cx = s.x + wx * out, cz = s.z + wz * out, mid = cx * tx + cz * tz
        // over a narrow street nobody sees far down the front
        const floors = w.homes.length && w.all.some((o) => o !== s && o.look === 'tower' && w.outside(o, cx + wx * 6, cz + wz * 6) < 1) ? 2 : 5
        for (let id = Math.ceil((mid - half) / 2.4); (id + 1) * 2.4 <= mid + half; id++) {
          const o = (id + 0.5) * 2.4 - mid, x = cx + tx * o, z = cz + tz * o
          if (look === 0.4) { // sheer glass: fins the height of the wall
            const e = o - 1.2, fx = cx + tx * e, fz = cz + tz * e
            if (Math.abs(e) < half && free(s, fx + wx * 0.2, fz + wz * 0.2, top - 30, top - 1.4, 0.3)) boxes.push({ x: fx + wx * 0.05, y: top - 17.4, z: fz + wz * 0.05, w: 0.07, h: 32, d: 0.2, yaw, look: 2, top: top + 0, color: 0x35335a })
            continue
          }
          for (let k = 0; k < floors; k++) {
            const y = top - 1.4 - 3.4 * (k + 0.48)
            if (!free(s, x + wx * 0.3, z + wz * 0.3, y - 1.3, y + 1.2, 1.1)) continue
            if (look === 0) kit.put('frame', x, y, z, yaw, wall, 1, top)
            const q = rnd(), clear = !way.some((p) => Math.abs(p.y - y) < 4 && Math.hypot(p.x - x, p.z - z) < 4)
            if (!clear) continue
            if (look === 0 && q < 0.16) kit.put('balcony', x, y, z, yaw, wall, 1, top)
            else if (q < 0.26) kit.put('ac', x, y - (look ? 1.35 : 1.45), z, yaw, metal, 0.95, top)
            else if (q > 0.965 && k < 4) kit.put('stairs', x, y - 1.1, z, yaw, metal, 1, top)
          }
        }
        if (look === 0.2) for (let k = 0; k < 6; k++) { // ribbons: every floor is a ledge
          const y = top - 1.4 - 3.4 * k - 0.5
          if (free(s, cx + wx * 0.2, cz + wz * 0.2, y - 0.3, y + 0.3, 0.2)) boxes.push({ x: cx, y, z: cz, w: half * 2 + 0.2, h: 0.16, d: 0.34, yaw, look: 1, top: y + 0.08, color: wall })
        }
        const px = cx + tx * (half - 0.7), pz = cz + tz * (half - 0.7)
        if (rnd() < 0.7 && free(s, px + wx * 0.2, pz + wz * 0.2, top - 15, top - 0.6, 0.6)) for (let k = 0; k < 2; k++) kit.put('pipes', px, top - 0.9 - k * 6.8, pz, yaw, metal, 1, top)
      }
      // flat things on the roof itself, off to the sides of where you run
      for (let i = 0; i < Math.min(5, s.hx * s.hz * 0.05); i++) {
        const ox = (rnd() * 2 - 1) * (s.hx - 1.2), oz = (rnd() * 2 - 1) * (s.hz - 1.4), x = s.x + ox * s.c + oz * s.s, z = s.z - ox * s.s + oz * s.c
        if (s.hx > 1.6 && s.hz > 1.8 && free(s, x, z, top - 0.1, top + 2, 1.2)) kit.put(rnd() < 0.5 ? 'hatch' : 'grate', x, top, z, s.yaw + (rnd() < 0.5 ? Math.PI / 2 : 0), metal)
      }
      for (let i = 0; i < 2; i++) { const ox = (rnd() < 0.5 ? -1 : 1) * (s.hx - 0.9), oz = (rnd() * 2 - 1) * (s.hz - 1), x = s.x + ox * s.c + oz * s.s, z = s.z - ox * s.s + oz * s.c; if (s.hx > 1.5 && s.hz > 1.5 && free(s, x, z, top - 0.1, top + 1, 0.4)) kit.put('drain', x, top, z, 0, metal) }
      if (Math.min(s.hx, s.hz) > 2.4) this.now.paint.push({ s, top, k: Math.floor(rnd() * 8), u: rnd(), v: rnd() })
      const e = rnd() < 0.5 ? -1 : 1, along = rnd() < 0.6 ? 'runs' : 'tray'
      for (let o = -s.hz + 1.8; o < s.hz - 1.8; o += 3) { const ox = e * (s.hx - 0.45), x = s.x + ox * s.c + o * s.s, z = s.z - ox * s.s + o * s.c; if (free(s, x, z, top - 0.1, top + 1, 0.4)) kit.put(along, x, top, z, s.yaw, metal) }
    }
  }

  /** The murals on the walls of buildings. */
  private gallery() {
    const set = this.now.art; if (!set.length) return
    const g = new THREE.PlaneGeometry(1, 1), cell = new Float32Array(set.length * 2), mesh = new THREE.InstancedMesh(g, this.mural(), set.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    set.forEach((s, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(s.w, s.h, 1))); cell[i * 2] = (s.id % 2) / 2; cell[i * 2 + 1] = s.id < 2 ? 0.5 : 0 })
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2)); mesh.receiveShadow = true; mesh.computeBoundingSphere()
    this.now.group.add(mesh); this.now.owned.push(g, mesh)
  }

  /** Worn paint on the roofs: numbers, a landing pad, hatching. */
  private marks() {
    const set = this.now.paint.filter(({ s, top }) => s.look === 'tower' && top > -60), g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), uv = new Float32Array(set.length * 2)
    const mat = this.worn()
    const mesh = new THREE.InstancedMesh(g, mat, set.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    set.forEach(({ s, top, k, u, v }, i) => {
      const size = Math.min(k === 0 ? 9 : 5, Math.min(s.hx, s.hz) * 1.5), ox = (u * 2 - 1) * (s.hx - size / 2 - 0.3), oz = (v * 2 - 1) * (s.hz - size / 2 - 0.3)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x + ox * s.c + oz * s.s, top + 0.006, s.z - ox * s.s + oz * s.c), q.setFromAxisAngle(up, s.yaw + (k % 3 === 2 ? Math.PI / 2 : 0)), new THREE.Vector3(size, 1, size)))
      uv[i * 2] = (k % 4) / 4; uv[i * 2 + 1] = 0.75 - Math.floor(k / 4) / 4
    })
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(uv, 2)); mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.renderOrder = 0
    this.now.group.add(mesh); this.now.owned.push(g, mesh)
  }

  /** Roofs nobody runs on get the full clutter, and the nearest fronts get their frames. */
  private furnish(b: Box, rnd: () => number, near: boolean, keep = false, blind?: number) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw)
    const kit = this.now.kit, metal = this.mood.prop, spots: [number, number][] = [[-0.26, -0.26], [0.26, -0.26], [0.26, 0.26], [-0.26, 0.26]]
    const put = (p: Parameters<Kit['put']>[0], fx: number, fz: number, scale = 1, yaw = Math.floor(rnd() * 4) * Math.PI / 2, up = 0) => kit.put(p, b.x + fx * b.w * c + fz * b.d * s, b.top + up, b.z - fx * b.w * s + fz * b.d * c, yaw + b.yaw, metal, scale)
    if (keep) { put('fan', -0.3, -0.25, 1.4, 0); put('vent', 0.1, -0.3); put('vent', 0.2, -0.3) }
    else for (const [x, z] of spots) { const k = rnd(); if (k < 0.2) put('tank', x, z); else if (k < 0.38) put('hut', x, z); else if (k < 0.5) put('mast', x, z, 1 + rnd() * 0.6); else if (k < 0.7) { put('fan', x, z, 1.9); put('fan', x * 0.5, z, 1.9) } else if (k < 0.85) put('dish', x, z, 1.5, rnd() * 6) ; if (rnd() < 0.6) put('vent', x * 1.5, z * 0.8, 1.2) }
    if (!near) return
    for (const [lx, lz, half, out] of [[0, 1, b.w / 2, b.d / 2], [0, -1, b.w / 2, b.d / 2], [1, 0, b.d / 2, b.w / 2], [-1, 0, b.d / 2, b.w / 2]]) {
      const nx = lx * c + lz * s, nz = -lx * s + lz * c, yaw = Math.atan2(nx, nz); if (blind !== undefined && Math.cos(yaw - blind) > 0.9) continue // a side with nothing on it
      const tx = -nz, tz = nx, cx = b.x + nx * out, cz = b.z + nz * out, mid = cx * tx + cz * tz
      for (let o = -half + 1.2; o <= half - 1.1; o += (half * 2 - 2.4) / Math.max(1, Math.round((half * 2 - 2.4) / 2.4))) kit.put('rail', cx + tx * o - nx * 0.15, b.top, cz + tz * o - nz * 0.15, yaw, metal)
      if (b.look !== 0) continue
      for (let id = Math.ceil((mid - half) / 2.4); (id + 1) * 2.4 <= mid + half; id++) for (let k = 0; k < 4; k++) {
        const o = (id + 0.5) * 2.4 - mid, x = cx + tx * o, z = cz + tz * o, y = b.top - 1.4 - 3.4 * (k + 0.48), q = rnd()
        kit.put('frame', x, y, z, yaw, b.color, 1, b.top)
        if (q < 0.14) kit.put('balcony', x, y, z, yaw, b.color, 1, b.top); else if (q < 0.26) kit.put('ac', x, y - 1.45, z, yaw, metal, 0.95, b.top); else if (q > 0.97) kit.put('stairs', x, y - 1.1, z, yaw, metal, 1, b.top)
      }
    }
  }

  private extent(w: World) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const s of w.solids) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z) }
    return [x0, x1, z0, z1]
  }

  /** Plain boxes for the modelled plant on a block, to show instead of it from far off. */
  private stand(w: Cell, mat: THREE.Material) {
    const set = w.solids.filter((s) => form(w, s)), g = lend(BOX), mesh = new THREE.InstancedMesh(g, mat, set.length), info = new Float32Array(set.length * 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(this.mood.prop)
    set.forEach((s, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y + s.h / 2, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(s.hx * 2, s.h, s.hz * 2))); mesh.setColorAt(i, c); info[i * 2] = 1; info[i * 2 + 1] = s.y + s.h })
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2)); mesh.visible = false; mesh.computeBoundingSphere(); this.now.group.add(mesh); this.now.owned.push(g, mesh)
    return mesh
  }

  /** The city beyond the blocks that are drawn: plain towers about as high as what will stand there, all in one go. */
  private line: { mesh: THREE.InstancedMesh; info: THREE.InstancedBufferAttribute; key: string; ready: Map<string, Far>; todo: [number, number][] } | null = null
  private skyline(w: City, x: number, z: number) {
    const ci = Math.round(x / PITCH), cj = Math.round(-z / PITCH), first = !this.line
    if (!this.line) {
      const g = lend(BOX), info = new THREE.InstancedBufferAttribute(new Float32Array(CITY.far * 2), 2); g.setAttribute('aInfo', info)
      const mesh = new THREE.InstancedMesh(g, this.mat('far', () => surface(this.lights)), CITY.far); mesh.setColorAt(0, new THREE.Color()); mesh.frustumCulled = false
      this.level.add(mesh); this.owned.push(g, mesh); this.line = { mesh, info, key: '', ready: new Map(), todo: [] }
    }
    const l = this.line, drawn = new Set(this.blocks.filter((b) => !b.work).map((b) => b.cell!.key)), key = `${ci} ${cj} ${[...drawn].join()}`
    // worked out a block at a time, so that crossing an avenue never costs a frame
    if (l.key === key) { const next = l.todo.pop(); if (!next) return; l.ready.set(next.join(), this.far(w, ...next)); if (l.todo.length) return }
    const n = Math.ceil(CITY.line / PITCH), want = new Set<string>(), at = l.mesh.instanceMatrix.array as Float32Array, tint = l.mesh.instanceColor!.array as Float32Array, info = l.info.array as Float32Array; let k = 0
    l.key = key; l.todo = []
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const id = `${i},${j}`; if (Math.hypot((i - ci) * PITCH, (j - cj) * PITCH) > CITY.line) continue
      want.add(id); if (first) l.ready.set(id, this.far(w, i, j))
      const f = l.ready.get(id); if (!f) { l.todo.push([i, j]); continue }
      if (drawn.has(id) || k + f.n > CITY.far) continue
      at.set(f.at, k * 16); tint.set(f.tint, k * 3); info.set(f.info, k * 2); k += f.n
    }
    for (const id of l.ready.keys()) if (!want.has(id)) l.ready.delete(id)
    l.mesh.count = k; l.mesh.instanceMatrix.needsUpdate = l.info.needsUpdate = true; l.mesh.instanceColor!.needsUpdate = true
  }
  /** One block of it: the bulk of what will stand there. */
  private far(w: City, i: number, j: number): Far {
    const m = new THREE.Matrix4(), c = new THREE.Color(), size = new THREE.Vector3(), at: number[] = [], tint: number[] = [], info: number[] = []
    const put = (px: number, pz: number, wide: number, deep: number, top: number, look: number, color: number, yaw = 0) => {
      m.makeRotationY(yaw); m.scale(size.set(wide, top - STREET, deep)).setPosition(px, (top + STREET) / 2, pz); at.push(...m.elements); c.setHex(color); tint.push(c.r, c.g, c.b); info.push(look, top)
    }
    const cx = i * PITCH, cz = -j * PITCH, y = w.level(i, j), odd = Math.abs(i * 7 + j * 13), t = w.tall(i, j), kind = w.what(i, j).at, wall = [0, 1, 2, 3, 4].map((e) => shadeOf(kind, e, this.mood.walls)); let e = odd
    for (const o of w.bulk(i, j)) { put(cx + o.x, cz + o.z, o.hx * 2, o.hz * 2, y + o.top, FRONTS[kind][e % 4], wall[e % 5], o.yaw); e++ }
    for (const o of w.tops(i, j)) { put(cx + o.x, cz + o.z, 6.6, 6.6, o.base + o.h + (o.at === 'old' ? 1.5 : 0), FRONTS[kind][e % 4], wall[e % 5]); e++ }
    if (t) { put(t.x, t.z, t.w, t.w, t.top, 0, wall[odd % 5]); if (t.w > 5) put(t.x, t.z, t.w * 0.72, t.w * 0.72, t.top + 7, 0, wall[odd % 5]) }
    return { at, tint, info, n: info.length / 2 }
  }

  /** The tall ones between the blocks: stepped tops, and screens down their sides. */
  private crown(w: Cell, boxes: Box[], rnd: () => number) {
    for (const s of w.solids) {
      const top = s.y + s.h
      if (s.look !== 'tower' || top < w.ground + 20) continue
      const color = shade(w, Math.floor(rnd() * 5), this.mood.walls); let wide = s.hx * 2, y = top
      if (wide < 5) { // a works chimney: hoops, a lip and a ring of lamps
        for (let h = top - 1.2, k = 0; k < 5; k++, h -= 7) boxes.push({ x: s.x, y: h, z: s.z, w: wide + (k ? 0.3 : 0.7), h: k ? 0.3 : 1.1, d: wide + (k ? 0.3 : 0.7), yaw: 0, look: 2, top: h, color: 0x2c2a44 })
        for (const h of [top - 2.4, top - 16.4]) boxes.push({ x: s.x, y: h, z: s.z, w: wide + 0.4, h: 0.16, d: wide + 0.4, yaw: 0, look: STRIP, top: h, color: 0 })
        continue
      }
      for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) { wide *= 0.72; const h = 4 + rnd() * 8; boxes.push({ x: s.x, y: y + h / 2, z: s.z, w: wide, h, d: wide, yaw: 0, look: 0, top: y + h, color }); y += h }
      if (rnd() < 0.6) boxes.push({ x: s.x, y: y + 6, z: s.z, w: 0.3, h: 12, d: 0.3, yaw: 0, look: 2, top: y + 12, color: 0x1a1930 })
      const ww = s.hx * 2 - 0.8
      for (let k = 0; k < 4; k++) if (rnd() < 0.7) { const yaw = k * Math.PI / 2; this.now.fronts.push({ x: s.x + Math.sin(yaw) * (s.hx + 0.12), y: w.ground + 11 + rnd() * Math.max(0, s.h + s.y - w.ground - 18), z: s.z + Math.cos(yaw) * (s.hx + 0.12), yaw, w: ww, h: ww / 2 }) }
    }
  }

  /** The rest of the city. A piece of a course fills in what the pieces before it left empty. */
  private *city(w: World, boxes: Box[], rnd: () => number) {
    const [x0, x1, z0, z1] = this.extent(w), out = w === this.whole ? 330 : VIEW.side, all = this.whole
    const near = (x: number, z: number) => {
      let d = Infinity
      for (const s of all.solids) if (s.look === 'tower' || s.slope) d = Math.min(d, w.outside(s, x, z))
      for (const c of all.zips) for (let k = 0; k <= 1; k += 0.1) d = Math.min(d, Math.hypot(c.a.x + (c.b.x - c.a.x) * k - x, c.a.z + (c.b.z - c.a.z) * k - z) - 4)
      return d
    }
    const cell = CELL, street = STREET
    for (let x = Math.floor((x0 - out) / cell) * cell; x < x1 + out; x += cell) for (let z = Math.floor((z0 - out) / cell) * cell; z < z1 + out; z += cell) {
      const key = `${x} ${z}`
      if (this.taken.has(key)) continue
      this.taken.add(key); yield
      const parts = rnd() < 0.35 ? 2 : 1
      for (let i = 0; i < parts; i++) {
        const bw = 13 + rnd() * 11, bd = 13 + rnd() * 11, px = x + (rnd() - 0.5) * 6, pz = z + (rnd() - 0.5) * 6
        const d = near(px, pz) - Math.max(bw, bd) * 0.71
        if (d < 3) continue
        const tall = d > 45 && rnd() < 0.3
        // a climb stands alone: the city keeps its head down until well away from it
        const high = all.climb ? (d < 42 ? -14 : d < 110 ? -2 + (d - 42) * 0.25 : 24) - rnd() * 9 : Infinity
        const top = Math.min(high, tall ? 14 + rnd() * 62 : d > 12 ? (rnd() < 0.5 ? -9 + rnd() * 10 : -34 + rnd() * 28) : -52 + rnd() * 18)
        const color = this.mood.walls[Math.floor(rnd() * 5)]
        boxes.push({ x: px, y: (top + street) / 2, z: pz, w: bw, h: top - street, d: bd, yaw: 0, look: tall && rnd() < 0.55 ? 0.4 : [0, 0, 0.2, 0.4][Math.floor(rnd() * 4)], top, color, far: true })
        const it = boxes[boxes.length - 1]
        if (d < 60 && !tall) { this.furnish(it, rnd, d < 32 && top > -24); continue }
        if (tall) { // stepped crowns, so the skyline is not all flat tops
          let w0 = bw, d0 = bd, y = top
          for (let k = Math.floor(rnd() * 4); k > 0; k--) { w0 *= 0.72; d0 *= 0.72; const h = 5 + rnd() * 9; boxes.push({ x: px, y: y + h / 2, z: pz, w: w0, h, d: d0, yaw: 0, look: it.look, top: y + h, color, far: true }); y += h }
          if (rnd() < 0.5) boxes.push({ x: px, y: y + 7, z: pz, w: 0.35, h: 14, d: 0.35, yaw: 0, look: 2, top: y + 14, color: 0x1a1930, far: true })
          continue
        }
        if (rnd() < 0.6) boxes.push({ x: px + (rnd() - 0.5) * bw * 0.5, y: top + 1.2, z: pz + (rnd() - 0.5) * bd * 0.5, w: 3 + rnd() * 4, h: 2.4 + rnd() * 2, d: 3 + rnd() * 4, yaw: 0, look: 1, top: top + 3, color: this.mood.prop, far: true })
      }
    }
  }

  private street(w: World) {
    const roll = w instanceof Endless || w instanceof City, [x0, x1, z0, z1] = roll ? [-6, 6, -6, 6] : this.extent(w), cell = w instanceof City ? PITCH : CELL, street = STREET, rnd = rng(5)
    // the street, with a little traffic to make the drop feel deep
    const g = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), mat = this.mat('street' + cell, () => tarmac(cell))
    const floor = new THREE.Mesh(g, mat); floor.position.set((x0 + x1) / 2, street, (z0 + z1) / 2)
    this.floor = floor; this.level.add(floor); this.owned.push(g)
    // traffic: some of it down in the street, and flyers keeping to the lanes between the blocks. In the city those keep clear of the towers in the middle of the crossings
    const town = w instanceof City, side = town ? 6.2 : 2.2
    const lane = (i: number, rare?: number): Lane => {
      const along = rnd() < 0.5, dir = rnd() < 0.5 ? -1 : 1, high = i % 5 < 2
      const gx = Math.floor((x0 - 100 + rnd() * (x1 - x0 + 200)) / cell) * cell + cell / 2, gz = Math.floor((z0 - 100 + rnd() * (z1 - z0 + 200)) / cell) * cell + cell / 2
      if (rare) { // the police and the medics have lanes of their own under the rest; the haulers keep above it all, in the city over the blocks
        const big = rare === 5, y = (big ? (town ? 108 : 76) : town ? 57 : 61) + (along ? 0 : big ? 11 : 4.5), off = big ? (town ? -cell / 2 : 0) : dir * side
        return { x: along ? gx : gx + off, z: along ? gz + off : gz, y, along, dir: big ? 1 : dir }
      }
      const y = !high ? street + 0.6 + Math.floor(rnd() * 3) * 9 : town ? 66 + Math.floor(rnd() * 4) * 9 : rnd() < 0.55 ? 34 + Math.floor(rnd() * 3) * 9 : -30
      return { x: along ? gx : gx + dir * side, z: along ? gz + dir * side : gz, y: along ? y : y + 4.5, along, dir } // the two ways across each other never meet
    }
    // never through a way you run
    const ways = roll ? [] : w.ways.flat(), clear = (i: number, rare?: number) => {
      const wide = rare === 5 ? 14 : 8
      for (let k = 0; ; k++) { const q = lane(i, rare); if (k > 20 || !ways.some((o) => Math.abs(q.along ? o.z - q.z : o.x - q.x) < wide && q.y > o.y - 6 && q.y < o.y + 10)) return q }
    }
    this.cars = new Cars(300, clear, rnd, [this.mood.neon[0], this.mood.neon[4], this.mood.neon[1]], roll ? (town ? PITCH * 6 : CELL * 18) : 0, this.mat('cars', metal), this.mat('beams', beams))
    this.level.add(this.cars.group); this.owned.push(this.cars)
  }

  /** A wall to run along is a big screen seen from behind. It faces the street, and it stands on something. */
  /** Now and then the wall is the blind side of a building instead, with a mural on it so you know it for a way on. `e`: the side away from the runner. */
  private gable(w: World, s: Solid, boxes: Box[], rnd: () => number, put: Put, e: number) {
    const wide = s.hx > s.hz, l = wide ? s.hx : s.hz, t = wide ? s.hz : s.hx, top = s.y + s.h, wx = wide ? e * s.s : e * s.c, wz = wide ? e * s.c : -e * s.s, d = 7
    const at = (o: number, out: number): [number, number] => [s.x + wx * out - wz * o, s.z + wz * out + wx * o]
    // the longest stretch behind it with nothing standing there and nobody running through
    if (w instanceof Cell) return false // people come from every side there: nothing may stand that is not solid
    let best = 0, from = 0, run = 0
    for (let k = -l; k <= l + 0.01; k += 0.5) {
      const ok = [1, 2.5, 4.5, d].every((q) => { const [x, z] = at(k, q); return !w.all.some((o) => o !== s && w.outside(o, x, z) < 0.35) && (q < 2 || !w.lines.some((line) => line.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6))) })
      if (ok) { run += 0.5; if (run > best) { best = run; from = k - run + 0.5 } } else run = 0
    }
    const span = best - 0.5, mid = from + span / 2
    if (span < l * 1.4) return false
    // the first of every three on a course; about half, by where it stands, on an endless one
    if (w instanceof Endless ? Math.abs(Math.sin(Math.round(s.x) * 12.9 + Math.round(s.z) * 7.3)) * 43.7 % 1 > 0.5 : this.gables++ % 3) return false
    const yaw = Math.atan2(wx, wz), [bx, bz] = at(mid, d / 2), brick = [0x5e3a40, 0x543c50, 0x64483f][Math.floor(rnd() * 3)]
    boxes.push({ x: bx, y: (top - 66) / 2, z: bz, w: span, h: top + 66, d, yaw, look: rnd() < 0.5 ? 0 : 0.2, top, color: this.mood.walls[Math.floor(rnd() * 5)] }); this.furnish(boxes[boxes.length - 1], rnd, true, true, yaw + Math.PI)
    const [cx, cz] = at(mid, 0); boxes.push({ x: cx, y: (s.y - 66) / 2, z: cz, w: span, h: s.y + 66, d: t * 2, yaw, look: 12, top: s.y, color: brick }) // and on down to the street
    put(s, 0, 0, s.y, s.hx * 2 + 0.03, s.h, s.hz * 2 + 0.03, brick, 12)
    put(s, 0, 0, top - 0.02, s.hx * 2 + 0.2, 0.16, s.hz * 2 + 0.2, 0x6a6884, 2) // the coping
    const h = Math.min(l - 0.4, s.h - 1.6), n = Math.max(1, Math.round((l * 2 - 0.6) / (h * 2))), ww = (l * 2 - 0.6) / n, first = Math.floor(rnd() * 4)
    for (let i = 0; i < n; i++) {
      const o = -l + 0.3 + (i + 0.5) * ww, [x, z] = at(o, -t - 0.03); this.now.art.push({ x, y: top - 0.8 - h / 2, z, yaw: yaw + Math.PI, w: Math.min(ww, h * 2.3) - 0.2, h, id: (first + i) % 4 })
      for (const k of [-0.25, 0.25]) { // lamps on arms, shining down on it
        const side = o + k * ww, [ax, az] = at(side, -t - 0.35), [hx, hz] = at(side, -t - 0.75)
        boxes.push({ x: ax, y: top + 0.2, z: az, w: 0.05, h: 0.05, d: 0.9, yaw, look: 2, top: top + 0.2, color: 0x23223a }, { x: hx, y: top + 0.14, z: hz, w: 0.7, h: 0.1, d: 0.22, yaw, look: 2, top: top + 0.2, color: 0x23223a }, { x: hx, y: top + 0.08, z: hz, w: 0.62, h: 0.03, d: 0.16, yaw, look: STRIP, top: top + 0.1, color: 0 })
      }
      const [gx, gz] = at(o, -t - 1.2); this.now.glows.push({ at: new THREE.Vector3(gx, top - 1.5, gz), color: new THREE.Color(0xffd9a0).multiplyScalar(1.1), d: 0 })
    }
    return true
  }
  private gables = 0

  private behind(w: World, s: Solid, boxes: Box[], rnd: () => number, put: Put) {
    const kit = this.now.kit, wide = s.hx > s.hz, l = wide ? s.hx : s.hz, t = wide ? s.hz : s.hx, top = s.y + s.h, dark = 0x17162c
    // which side do they run on? the one with the way close by
    const near = [Infinity, Infinity]
    for (const line of w.lines) for (let i = 1; i < line.length; i++) for (let k = 0; k <= 1; k += 0.1) {
      const dx = line[i - 1].x + (line[i].x - line[i - 1].x) * k - s.x, dz = line[i - 1].z + (line[i].z - line[i - 1].z) * k - s.z, ox = dx * s.c - dz * s.s, oz = dx * s.s + dz * s.c
      const along = wide ? ox : oz, off = wide ? oz : ox; if (Math.abs(along) < l + 1) near[off > 0 ? 0 : 1] = Math.min(near[off > 0 ? 0 : 1], Math.abs(off))
    }
    const used = near.map((d) => d < 5), both = used[0] === used[1]
    if (!both && this.gable(w, s, boxes, rnd, put, used[0] ? -1 : 1)) return
    for (const e of [1, -1]) {
      const wx = wide ? e * s.s : e * s.c, wz = wide ? e * s.c : -e * s.s, yaw = Math.atan2(wx, wz), at = (o: number, out: number) => [s.x + wx * (t + out) - wz * o, s.z + wz * (t + out) + wx * o]
      const open = !w.all.some((o) => { const [x, z] = at(0, 2.5); return o !== s && o.y + o.h > top - 6 && w.outside(o, x, z) < 1.5 })
      if (!both && !used[e > 0 ? 0 : 1] && open) { // the street side: the picture, in a frame, lit from below
        const h = Math.min(l, s.h - 1), ww = Math.min(l * 2, h * 2), [x, z] = at(0, 0.1)
        this.now.fronts.push({ x, y: top - 0.15 - h / 2, z, yaw, w: ww - 0.3, h: h - 0.15 })
        // it stands on a building of its own if there is room for one, or on legs
        const d = 7, [bx, bz] = at(0, d / 2 - t * 2 - 0.6), room = !(w instanceof Cell) && !w.all.some((o) => o !== s && o.y + o.h > s.y - 3 && [-1, -0.5, 0, 0.5, 1].some((k) => [0.4, d - 1].some((q) => { const [px, pz] = at(k * (l + 1), q); return w.outside(o, px, pz) < 0.6 })))
        if (room) { boxes.push({ x: bx, y: (s.y - 66) / 2, z: bz, w: l * 2 + 2.4, h: s.y + 66, d, yaw, look: [0, 0.2, 0.4][Math.floor(rnd() * 3)], top: s.y + 0.05, color: this.mood.walls[Math.floor(rnd() * 5)] }); this.furnish(boxes[boxes.length - 1], rnd, true, true) }
        else for (const k of [-0.8, 0, 0.8]) put(s, wide ? k * l : 0, wide ? 0 : k * l, -66, 0.6, s.y + 66, 0.6, dark, 2)
        continue
      }
      const n = Math.max(2, Math.round(l * 2 / 1.9)), one = l * 2 / n, rows = Math.max(2, Math.round(s.h / 1.9)), h = s.h / rows
      for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
        const [x, z] = at(-l + (i + 0.5) * one, 0), y = s.y + (k + 0.5) * h, q = rnd()
        if (w.all.some((o) => o !== s && o.y < y - h * 0.4 && o.y + o.h > y + h * 0.4 && w.outside(o, x + wx * 0.06, z + wz * 0.06) === 0)) continue
        kit.put(q < 0.5 ? 'cab' : q < 0.78 ? 'cabfan' : 'cabbox', x, y, z, yaw, 0xffffff, [one * 0.985, h * 0.985, 1], top)
      }
      const posts = Math.max(1, Math.round(n / 3)) // every third seam, where the cabinets hang on steel
      for (let i = 0; i <= posts; i++) { const [x, z] = at(Math.max(-l + 0.1, Math.min(l - 0.1, -l + Math.round(i * n / posts) * one)), 0); kit.put('post', x, s.y + s.h / 2, z, yaw, 0xffffff, [0.16, s.h, 0.09], top) }
      for (let i = 0; i < posts; i++) { // braced, bay by bay, and light getting round the edges
        const a = -l + Math.round(i * n / posts) * one, b = -l + Math.round((i + 1) * n / posts) * one, tall = s.h / Math.max(1, Math.round(s.h / (b - a) / 0.8))
        for (let y = s.y + tall / 2, k = i; y < top; y += tall, k++) if (k % 2) { const [x, z] = at((a + b) / 2, 0.03); kit.put('brace', x, y, z, yaw, 0xffffff, [b - a, tall, 1], top) }
      }
    }
    for (const e of [-1, 1]) put(s, wide ? e * (l + 0.03) : 0, wide ? 0 : e * (l + 0.03), s.y, wide ? 0.08 : t * 2 + 0.12, s.h + 0.05, wide ? t * 2 + 0.12 : 0.08, dark, 2)
    for (const e of [-1, 1]) for (const f of [-1, 1]) put(s, wide ? e * (l + 0.05) : f * (t + 0.05), wide ? f * (t + 0.05) : e * (l + 0.05), s.y, 0.05, s.h, 0.05, 0, STRIP)
    put(s, 0, 0, top, wide ? l * 2 : t * 2 + 0.1, 0.06, wide ? t * 2 + 0.1 : l * 2, dark, 2)
    for (const f of [-1, 1]) put(s, wide ? 0 : f * (t + 0.07), wide ? f * (t + 0.07) : 0, top - 0.02, wide ? l * 2 : 0.05, 0.05, wide ? 0.05 : l * 2, 0, STRIP)
  }

  /** Billboards standing beside the way, and neon down the sides of the towers. */
  private *hang(w: World, boxes: Box[], rnd: () => number) {
    const set: Sign[] = [], light: Sign[] = [], first = Math.floor(rnd() * screen.n) // a different run of adverts each time
    const clear = (x: number, z: number, y: number, r: number) => {
      for (const s of w.all) if (s.y + s.h > y - 4 && w.outside(s, x, z) < r) return false
      for (const z0 of w.cables) for (let k = 0; k <= 1; k += 0.05) if (Math.hypot(z0.a.x + (z0.b.x - z0.a.x) * k - x, z0.a.z + (z0.b.z - z0.a.z) * k - z) < r + 2) return false
      for (const way of w.lines) for (let i = 1; i < way.length; i++) for (let k = 0; k <= 1; k += 0.1) if (Math.hypot(way[i - 1].x + (way[i].x - way[i - 1].x) * k - x, way[i - 1].z + (way[i].z - way[i - 1].z) * k - z) < r + 3) return false
      return true
    }
    let n = 0
    const step = 9
    if (!(w instanceof Cell)) for (const way of w.ways) for (let i = 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i], len = Math.hypot(b.x - a.x, b.z - a.z)
      yield
      if (len > 60) continue
      for (let d = 0; d < len; d += step) {
        const k = d / len, dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, side = rnd() < 0.5 ? -1 : 1, off = 13 + rnd() * 17, big = rnd() < 0.4 ? 1.5 : 1
        const kind = rnd() < 0.2 ? 'post' : rnd() < 0.2 ? 'holo' : 'wide', wide = (kind === 'wide' ? 8.4 : 5) * big, x = a.x + (b.x - a.x) * k - dz * side * off, z = a.z + (b.z - a.z) * k + dx * side * off, y = a.y + (b.y - a.y) * k + 1.5 + rnd() * 5
        if (!clear(x, z, y, wide / 2 + 1) || this.boards.some((s) => Math.hypot(s.x - x, s.z - z) < 17)) continue
        this.boards.push({ x, z }); if (this.boards.length > 200) this.boards.shift()
        const yaw = Math.atan2(dz * side - dx * 0.75, -dx * side - dz * 0.75), id = (first + n++ * 5) % screen.n, h = kind === 'wide' ? wide / 2 : wide * 2
        const base = y - 1.6, c = Math.cos(yaw), s = Math.sin(yaw), look = [0, 0.2, 0.4][n % 3]
        if (kind === 'holo') { // a picture of light, over a projector
          const i = n % holo.n, size = 9 * big
          light.push({ x, y: y + 1 + size / 2, z, yaw, w: size, h: size, uv: holo.at(i), color: holo.color(i), out: 0.8 })
          boxes.push({ x, y: (base - 66) / 2, z, w: 9, h: base + 66, d: 9, yaw, look, top: base, color: this.mood.walls[n % 5] }); this.furnish(boxes[boxes.length - 1], rnd, true, true)
          boxes.push({ x, y: base + 0.6, z, w: 2.6, h: 1.2, d: 2.6, yaw, look: 2, top: base + 1.2, color: 0x17162c }, { x, y: base + 1.24, z, w: 1.8, h: 0.08, d: 1.8, yaw, look: STRIP, top: base + 1.3, color: 0 })
          continue
        }
        const fam = kind === 'post' ? post : screen, i = kind === 'post' ? n % post.n : id
        set.push({ x, y: y + h / 2, z, yaw, w: wide, h, uv: fam.at(i), color: fam.color(i), out: 1 })
        this.now.kit.put('truss', x - s * 0.3, y + h / 2, z - c * 0.3, yaw, this.mood.prop, [wide / 8.4, h / 4.2, big])
        // it stands on a building of its own
        boxes.push({ x: x - s * 1.5, y: (base - 66) / 2, z: z - c * 1.5, w: wide + 2.4, h: base + 66, d: 8, yaw, look, top: base, color: this.mood.walls[n % 5] }); this.furnish(boxes[boxes.length - 1], rnd, true, true)
        boxes.push({ x: x - s * 0.24, y: y + h / 2, z: z - c * 0.24, w: wide + 0.4, h: h + 0.4, d: 0.36, yaw, look: 2, top: y + h, color: 0x17162c })
        for (const o of [-0.36, 0.36]) boxes.push({ x: x + c * o * wide - s * 0.5, y: y - 0.7, z: z - s * o * wide - c * 0.5, w: 0.2, h: 2.2, d: 0.2, yaw, look: 2, top: y, color: 0x17162c })
      }
    }
    for (const f of this.now.fronts) { const id = (first + n++ * 5) % screen.n; set.push({ ...f, uv: screen.at(id), color: screen.color(id), out: 1.2 }) }
    // blades: they stick out from a wall, so you read them as you run at them
    let t = 0
    for (const s of w.solids) {
      if (s.look !== 'tower' || s.hz < 3) continue
      for (const side of [-1, 1]) for (const e of [-1, 1]) {
        if (rnd() < 0.35) continue
        const wd = 1.5, h = 6, ox = side * (s.hx + 0.25 + wd / 2), oz = e * (s.hz - 1.2), x = s.x + ox * s.c + oz * s.s, z = s.z - ox * s.s + oz * s.c, y = s.y + s.h - 1.6 - h / 2
        if (w.all.some((o) => o !== s && o.y + o.h > y - h && w.outside(o, x, z) < 2.4) || w.lines.some((way) => way.some((p) => Math.hypot(p.x - x, p.z - z) < 4))) continue
        const id = (first + t++ * 3) % tall.n
        for (const f of [0, Math.PI]) set.push({ x: x + Math.sin(s.yaw + f) * 0.09, y, z: z + Math.cos(s.yaw + f) * 0.09, yaw: s.yaw + f, w: wd, h, uv: tall.at(id), color: tall.color(id), out: f ? 0 : 0.6 })
        boxes.push({ x, y, z, w: wd + 0.1, h: h + 0.1, d: 0.14, yaw: s.yaw, look: 2, top: y + h / 2, color: 0x17162c })
      }
    }
    // and over the city further off
    for (const b of boxes.filter((o) => o.far && o.look < 0.5 && o.top > 8)) {
      if (rnd() < 0.55) continue
      const f = Math.floor(rnd() * 4) * Math.PI / 2, id = Math.floor(rnd() * screen.n), half = (f % Math.PI ? b.w : b.d) / 2 + 0.3, wide = Math.min(b.w, b.d) * 0.9
      set.push({ x: b.x + Math.sin(f) * half, y: b.top - wide / 4 - 3, z: b.z + Math.cos(f) * half, yaw: f, w: wide, h: wide / 2, uv: screen.at(id), color: screen.color(id), out: 0 })
      if (rnd() < 0.18) { const i = Math.floor(rnd() * holo.n), size = 24; light.push({ x: b.x, y: b.top + 3 + size / 2, z: b.z, yaw: 0, w: size, h: size, uv: holo.at(i), color: holo.color(i), out: 0 }) }
    }
    this.hologram(light, rnd)
    const g = new THREE.PlaneGeometry(1, 1), info = new Float32Array(set.length * 4), seed = new Float32Array(set.length)
    const mat = this.mat('signs', () => new THREE.ShaderMaterial({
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
    }))
    const mesh = new THREE.InstancedMesh(g, mat, set.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    set.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(s.w, s.h, 1)))
      info.set(s.uv, i * 4); seed[i] = rnd()
      if (s.out) this.now.glows.push({ at: new THREE.Vector3(s.x + Math.sin(s.yaw), s.y, s.z + Math.cos(s.yaw)), color: new THREE.Color(s.color).multiplyScalar(s.out), d: 0 })
    })
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(info, 4)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
    mesh.computeBoundingSphere(); this.now.group.add(mesh); this.now.owned.push(g, mesh)
  }

  /** Pictures of light: always facing you, flickering, with the city showing through. */
  private hologram(set: Sign[], rnd: () => number) {
    if (!set.length) return
    const g = new THREE.PlaneGeometry(1, 1), at = new Float32Array(set.length * 4), uv = new Float32Array(set.length * 4), n = set.length
    const mat = this.mat('holo', () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: signs() }, uTime: U.uTime },
      vertexShader: `attribute vec4 aAt, aUv; attribute float aSeed; varying vec2 p, q; varying float s, far;
        void main(){ s = aSeed; p = uv; vec3 o = aAt.xyz + vec3(0., sin(uTime * .8 + s * 30.) * aAt.w * .02, 0.), to = cameraPosition - o; to.y = 0.; to = normalize(to + vec3(1e-4)); far = distance(cameraPosition, o);
          q = aUv.xy + uv * aUv.zw; gl_Position = projectionMatrix * viewMatrix * vec4(o + (vec3(to.z, 0., -to.x) * position.x + vec3(0., position.y, 0.)) * aAt.w, 1.); }`.replace('attribute vec4 aAt', 'uniform float uTime; attribute vec4 aAt'),
      fragmentShader: `uniform sampler2D t; uniform float uTime; varying vec2 p, q; varying float s, far;
        void main(){ float row = floor(p.y * 64.), slip = step(.985, fract(sin(row * 7.3 + floor(uTime * 9.) * 3.1 + s) * 437.5)) * .012; vec3 c = texture2D(t, q + vec2(slip, 0.)).rgb;
          float line = .72 + .28 * sin(p.y * 400. - uTime * 5.) * clamp(1.6 - far / 40., 0., 1.), sweep = 1. + .7 * smoothstep(.07, 0., abs(fract(p.y - uTime * .13 + s) - .5)), blink = 1. - .55 * step(.96, sin(uTime * 2.3 + s * 60.) * sin(uTime * 7.1 + s));
          float beam = .035 * smoothstep(.5, 0., abs(p.x - .5) - p.y * .1) * (1. - p.y);
          gl_FragColor = vec4((c * line * sweep + vec3(.4, .8, 1.) * beam) * blink * .95 * exp(-far * .0035), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    const seed = new Float32Array(n), mesh = new THREE.InstancedMesh(g, mat, n)
    set.forEach((s, i) => { at.set([s.x, s.y, s.z, s.w], i * 4); uv.set(s.uv, i * 4); seed[i] = rnd(); if (s.out) this.now.glows.push({ at: new THREE.Vector3(s.x, s.y, s.z), color: new THREE.Color(s.color).multiplyScalar(s.out), d: 0 }) })
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
    mesh.frustumCulled = false; mesh.renderOrder = 3; this.now.group.add(mesh); this.now.owned.push(g, mesh)
  }

  update(t: number, dt: number, eye: THREE.Vector3, vel: THREE.Vector3) {
    this.dome.position.copy(eye); U.uTime.value = t % 3600
    const want = this.sense ? 1 : 0, had = U.uSense.value
    if (had !== want) { U.uSense.value = Math.abs(had - want) < 0.02 ? want : had + (want - had) * (1 - Math.exp(-5 * dt)); this.tint((this.red() as THREE.MeshBasicMaterial).color) }
    this.weather.update(dt, eye, vel); for (const b of this.blocks) {
      const off = b.cell ? Math.max(Math.abs(b.cell.x - eye.x), Math.abs(b.cell.z - eye.z)) : 0, plain = off > CITY.plain
      b.kit.cull(eye, (this.lights > 4 ? b.cell ? 38 : 58 : 30) * this.detail, !plain, b.cell ? 10 : Infinity); if (b.stand) b.stand.visible = plain
      for (const [soft, plain] of b.near) { const o = soft.boundingSphere!, close = b.cell ? Math.max(Math.abs(o.center.x - eye.x), Math.abs(o.center.z - eye.z)) < 46 : o.center.distanceTo(eye) - o.radius < 45; soft.visible = close; plain.visible = !close }
    }
    const f = U.uFlash.value, air = this.weather; (this.scene.fog as THREE.FogExp2).density = this.mood.thick * air.fog; this.key.intensity = this.mood.keyPower * (1 + f * 1.6) * air.light; this.fill.intensity = this.mood.fill * (1 + f * 1.1) * (0.6 + 0.4 * air.light)
    // the nearest signs shine on the roof; the last in line fades out, so none is seen to switch
    if (!this.lamps.length) this.lamps = this.blocks.flatMap((b) => b.work ? [] : b.glows)
    const glows = this.lamps
    for (const g of glows) g.d = g.at.distanceTo(eye)
    glows.sort((a, b) => a.d - b.d)
    const edge = glows[this.lights]?.d ?? 99
    for (let i = 0; i < this.lights; i++) {
      const g = glows[i], k = g ? Math.max(0, Math.min(1, (edge - g.d) / 7)) : 0
      if (g) { U.uLight.value[i].set(g.at.x, g.at.y, g.at.z, k); U.uLightCol.value[i].copy(g.color) } else U.uLight.value[i].set(0, 999, 0, 0)
    }
    // keep shadows sharp round the runner, moving in whole texels so they do not swim
    const step = 96 / this.key.shadow.mapSize.x * 4
    const x = Math.round(eye.x / step) * step, y = Math.round(eye.y / step) * step, z = Math.round(eye.z / step) * step
    this.key.target.position.set(x, y - 4, z)
    this.key.position.set(x, y - 4, z).addScaledVector(this.dir, 130)
    BLINK.value = this.weather.flashes ? 1 : 0
    if (this.cars) {
      if (this.whole instanceof Endless || this.whole instanceof City) this.floor.position.set(eye.x, STREET, eye.z) // on an endless course the street and its traffic come along
      this.cars.update(t, eye)
    }
  }
}
