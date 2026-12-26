// The course builder. Fly about, put pieces down, pull them into shape, and drop in to try them.
import * as THREE from 'three'
import { around, called, clean, compile, MOST, write, type Piece, type Plan, type Spot } from '../sim/plan'
import type { World } from '../sim/world'
import type { Plain } from '../view/plain'
import { ITEMS, make, sizes, title, topOf } from './kit'
import { align, askew, foot, gaps, riders, verdict, type Gap, type Line } from './snap'

interface Grip { mesh: THREE.Mesh; kind: 'w' | 'l' | 'h' | 'lift' | 'end' | 'next'; sign: number }
/** What is in hand, waiting to be put down: pieces round a middle, with what they stand on at 0. */
interface Hand { name: string; pieces: Piece[]; item: number; roof: boolean }
type Drag = { how: 'box'; x: number; y: number } | { how: 'move'; from: THREE.Vector3; y: number; was: Map<number, Piece>; start: Spot | null; seat: { x: number; z: number; up: number } | null } | { how: 'pull'; grip: Grip; axis: THREE.Vector3; origin: THREE.Vector3; t0: number; was: Piece; spot: Spot; many: Map<number, Piece> }

const UP = new THREE.Vector3(0, 1, 0), rad = (d: number) => (d * Math.PI) / 180
const START = -1, NEXT = 7 // metres to the next roof: an easy jump
const FAR: Spot = { x: 1e6, y: 0, z: 0, turn: 0 }
const cross = () => { const a = 0.3, b = 1.1, s = new THREE.Shape(); [[a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const shape = (s: string) => s.slice(s.indexOf('"start"'))
const num = (n: number) => String(Math.round(n * 100) / 100)

export class Editor {
  active = false
  plan!: Plan
  world!: World
  /** asked for from here */
  onTest = (_from: Spot | null) => {}
  onQuit = () => {}
  /** `moved`: more than its name has changed, so old times no longer count */
  onSave = (_p: Plan, _moved: boolean) => {}
  trail: number[] = []
  private root: HTMLElement
  private picked = new Set<number>()
  private hand: Hand | null = null
  private ghosts: Piece[] = []
  private clip: Piece[] = []
  private turn = 0
  private lift = 0 // the wheel's say in where it goes: up, and away
  private push = 0
  private wheelN = 0
  private settle = 0 // the wheel is done once this runs out
  private tagT = 0
  private pressed = { x: 0, y: 0 }
  private level = 0 // the height new things go down at, out in the open
  private base = 0 // what the piece in hand would stand on
  private yaw = 0
  private pitch = -0.5
  private eye = new THREE.Vector3(14, 12, 16)
  private keys = new Set<string>()
  private mouse = new THREE.Vector2()
  private over = false
  private look = false
  private swing: THREE.Vector3 | null = null // what the view turns about, while it does
  private pan: THREE.Vector3 | null = null // the spot being dragged under the mouse
  private zoom = { left: 0, to: new THREE.Vector3() }
  private glide: { eye: THREE.Vector3; yaw: number; pitch: number } | null = null
  private drift = new THREE.Vector3() // how fast the keys have it flying
  private hitch: number | null = null // the roof the piece in hand was last lined up with
  private lines: Line[] = []
  private near: Gap[] = []
  private drag: Drag | null = null
  private undo: string[] = []
  private redo: string[] = []
  private last = ''
  private grips: Grip[] = []
  private tools = new THREE.Group()
  private outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd23d, depthTest: false, transparent: true }))
  private guide = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff7be0, depthTest: false, transparent: true }))
  private span = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }))
  private path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6dffb0 }))
  private ray = new THREE.Raycaster()
  private saidT = 0
  private fine = false
  private ctrl = false
  private dirty = false

  constructor(private cam: THREE.PerspectiveCamera, private view: HTMLElement, scene: THREE.Scene, private plain: Plain) {
    this.root = document.querySelector('#edit')!
    this.outline.renderOrder = 6; this.outline.frustumCulled = this.path.frustumCulled = false
    this.guide.renderOrder = this.span.renderOrder = 6; this.guide.frustumCulled = this.span.frustumCulled = false
    scene.add(this.tools, this.outline, this.path, this.guide, this.span)
    const cube = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(0.6, 1.5, 12)
    const mat = (color: number) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })
    const blue = mat(0x2fe9f5), gold = mat(0xffd23d), green = mat(0x6dffb0), plus = new THREE.ExtrudeGeometry(cross(), { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15).rotateX(-Math.PI / 2)
    for (const [kind, sign] of [['w', 1], ['w', -1], ['l', 1], ['l', -1], ['h', 1], ['end', 1], ['lift', 1], ['next', 0], ['next', 1], ['next', 2], ['next', 3]] as const) {
      const mesh = new THREE.Mesh(kind === 'lift' ? cone : kind === 'next' ? plus : cube, kind === 'lift' ? gold : kind === 'next' ? green : blue); mesh.renderOrder = 7
      this.grips.push({ mesh, kind, sign }); this.tools.add(mesh)
    }
    this.off()
    addEventListener('keydown', (e) => this.key(e))
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.key === 'Alt') this.fine = false; if (e.key === 'Control' || e.key === 'Meta') this.ctrl = false })
    addEventListener('blur', () => { this.keys.clear(); this.look = this.fine = this.ctrl = false; this.swing = this.pan = null })
    view.addEventListener('pointerdown', (e) => this.down(e))
    view.addEventListener('pointermove', (e) => this.move(e))
    view.addEventListener('pointerleave', () => { this.over = false })
    addEventListener('pointerup', (e) => this.up(e))
    view.addEventListener('wheel', (e) => this.wheel(e), { passive: false })
    addEventListener('beforeunload', (e) => { if (this.active && this.ctrl) e.preventDefault() }) // Ctrl and W together would shut the page: ask first
    this.root.addEventListener('click', (e) => this.click(e))
    this.root.addEventListener('change', (e) => this.typed(e.target as HTMLInputElement))
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.target.blur() })
  }

  /** Start on a course. */
  open(p: Plan) {
    this.plan = p; this.last = write(p); this.undo = []; this.redo = []; this.picked.clear(); this.trail = []; this.turn = p.start.turn; this.level = p.start.y
    const y = rad(p.start.turn), s = p.start // behind and above the start, looking the way it faces
    this.eye.set(s.x + Math.sin(y) * 16 + Math.cos(y) * 8, s.y + 13, s.z + Math.cos(y) * 16 - Math.sin(y) * 8); this.yaw = y + 0.35; this.pitch = -0.5
  }

  on(at?: { x: number; y: number; z: number; yaw: number }) {
    this.active = true; this.keys.clear(); this.drag = null; this.look = this.ctrl = this.fine = false; this.swing = this.pan = this.glide = null; this.drift.set(0, 0, 0); this.zoom.left = 0; this.root.hidden = false; this.seen(true)
    if (at) { this.yaw = at.yaw; this.pitch = -0.35; this.eye.set(at.x + Math.sin(at.yaw) * 6, at.y + 5, at.z + Math.cos(at.yaw) * 6) }
    this.path.geometry.dispose(); this.path.geometry = new THREE.BufferGeometry(); this.path.geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.trail, 3))
    this.rebuild(); this.bars()
  }
  off() { if (this.active) this.flush(); this.active = false; this.hand = null; this.ghosts = []; this.lines = []; this.near = []; this.root.hidden = true; this.seen(false); this.view.style.cursor = '' }

  private seen(on: boolean) { for (const o of [this.tools, this.outline, this.path, this.guide, this.span]) o.visible = on }

  // ---- the course ----
  private rebuild() {
    const c = compile(this.plan); this.world = c.world
    const g = this.ghosts.length ? { ...this.plan, pieces: [...this.plan.pieces, ...this.ghosts] } : null
    const d = g ? compile(g) : c
    this.plain.show(g ?? this.plan, d.world, d.owner, true)
    this.dirty = false
  }

  /** A change is done: remember how it was, save, and show it. */
  private commit() {
    this.settle = 0
    this.plan.pieces = this.plan.pieces.map(clean)
    const now = write(this.plan)
    if (now !== this.last) { const moved = shape(now) !== shape(this.last); this.undo.push(this.last); if (this.undo.length > 200) this.undo.shift(); this.redo = []; this.last = now; this.onSave(this.plan, moved) }
    this.rebuild(); this.bars()
  }
  private back(from: string[], to: string[]) {
    this.flush()
    const s = from.pop(); if (!s) return
    const moved = shape(s) !== shape(this.last)
    to.push(this.last); this.last = s
    const o = JSON.parse(s) as { name: string; start: number[]; pieces: [Piece['k'], ...number[]][] }
    this.plan.name = o.name; [this.plan.start.x, this.plan.start.y, this.plan.start.z, this.plan.start.turn] = o.start
    this.plan.pieces = o.pieces.map(([k, x, y, z, turn, w, l, h]) => ({ k, x, y, z, turn, w, l, h }))
    this.picked.clear(); this.onSave(this.plan, moved); this.rebuild(); this.bars()
  }

  /** Finish what the wheel was doing. */
  private flush() { if (this.settle > 0) this.commit() }

  private get one(): Piece | null { const [i] = this.picked; return this.picked.size === 1 && i !== START ? this.plan.pieces[i] : null }
  private sel(): Piece[] { return [...this.picked].filter((i) => i !== START).map((i) => this.plan.pieces[i]) }
  private snap(n: number) { const s = this.fine ? 0.1 : 0.5; return Math.round(n / s) * s }

  // ---- hands ----
  private aim(yaw = this.yaw, pitch = this.pitch) { return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)) }
  private cast() { this.ray.setFromCamera(this.mouse, this.cam); return this.ray.ray }
  private point(e: PointerEvent) { this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); this.over = true; this.fine = e.altKey }

  private down(e: PointerEvent) {
    if (!this.active) return
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.flush(); this.point(e); this.pressed = { x: e.clientX, y: e.clientY }
    try { this.view.setPointerCapture(e.pointerId) } catch { /* gone already */ }
    this.glide = null
    if (e.button === 1 || (!e.button && this.keys.has('Space'))) { this.pan = this.focal(); return }
    if (e.button === 2) { this.look = true; this.swing = this.focal(); return }
    if (e.button) return
    if (this.hand) { this.hover(); this.drop(e.shiftKey); return }
    const ray = this.cast(), g = this.grab()
    if (g) {
      if (g.kind === 'next') return this.extend(g.sign)
      const p = this.one, axis = new THREE.Vector3(), y = rad(p?.turn ?? 0)
      if (g.kind === 'w') axis.set(Math.cos(y), 0, -Math.sin(y)).multiplyScalar(g.sign); else if (g.kind === 'l') axis.set(-Math.sin(y), 0, -Math.cos(y)).multiplyScalar(g.sign); else axis.copy(UP)
      const origin = g.mesh.position.clone()
      this.drag = { how: 'pull', grip: g, axis, origin, t0: this.along(ray, origin, axis), was: { ...(p ?? this.plan.pieces[0]) }, spot: { ...this.plan.start }, many: this.copies() }
      return
    }
    const hit = this.plain.pick(ray)
    if (!hit) { if (!e.shiftKey) this.picked.clear(); this.drag = { how: 'box', x: e.clientX, y: e.clientY }; this.bars(); return }
    const copy = (e.ctrlKey || e.metaKey) && hit.piece !== START
    if (e.shiftKey) { if (this.picked.has(hit.piece)) this.picked.delete(hit.piece); else this.picked.add(hit.piece) } else if (!this.picked.has(hit.piece)) this.picked = new Set([hit.piece])
    const copied = copy && this.room(this.grasp().length)
    if (copied) { // leave these where they are, and drag copies of them away
      const all = this.grasp(), n = this.plan.pieces.length; this.plan.pieces.push(...all.map((p) => ({ ...p }))); this.picked = new Set(all.map((_, i) => n + i)); this.dirty = true
    }
    if (copy || this.picked.has(hit.piece)) this.drag = this.lug(hit.at, ray, copied ? [...this.picked] : this.load())
    this.bars()
  }
  /** Everything that goes along when the picked pieces move: what stands on a picked roof goes too. */
  private load(): number[] {
    const all = new Set(this.picked)
    for (const i of this.picked) if (i !== START && this.plan.pieces[i].k === 'roof') for (const n of riders(this.plan.pieces, this.plan.pieces[i], this.plan.start)) all.add(n)
    return [...all]
  }
  /** What a copy of the picked pieces takes with it: a roof has its furniture, but not the checkpoints. */
  private grasp() { return this.load().filter((i) => i !== START && (this.picked.has(i) || this.plan.pieces[i].k !== 'check')).map((i) => this.plan.pieces[i]) }
  private lug(from: THREE.Vector3, ray: THREE.Ray, all: number[]): Drag {
    const was = new Map(all.filter((i) => i !== START).map((i) => [i, { ...this.plan.pieces[i] }])), start = all.includes(START) ? { ...this.plan.start } : null
    // one thing by itself follows whatever is under the mouse, standing on it
    const p: Spot | undefined = was.size + (start ? 1 : 0) === 1 ? start ?? [...was.values()][0] : undefined
    let seat = null
    if (p && !(this.one && ['roof', 'glass'].includes(this.one.k))) {
      const on = this.plain.pick(ray, true, new Set(all)), under = this.floor(p.x, p.y + 0.6, p.z, new Set(all))
      if (on?.up && under !== null) seat = { x: p.x - on.at.x, z: p.z - on.at.z, up: p.y - under }
    }
    return { how: 'move', from, y: from.y, was, start, seat }
  }
  /** The top of what is right below a spot. */
  private floor(x: number, y: number, z: number, skip?: Set<number>) { const h = this.plain.pick(new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)), true, skip); return h && h.up && y - h.at.y < 40 ? h.at.y : null }
  private copies() { return new Map([...this.picked].filter((i) => i !== START).map((i) => [i, { ...this.plan.pieces[i] }])) }

  private move(e: PointerEvent) {
    if (!this.active) return
    this.point(e)
    if (this.pan) { this.slide(this.pan); return }
    if (this.look) { this.turnView(e.movementX, e.movementY); return }
    this.pullOn()
  }
  /** Carry on with whatever is being dragged, from where the mouse is now. */
  private pullOn() {
    const d = this.drag
    if (!d || d.how === 'box') return
    const ray = this.cast()
    if (d.how === 'move') {
      const skip = new Set([...d.was.keys(), ...(d.start ? [START] : [])]), on = d.seat && this.plain.pick(ray, true, skip), a = d.start && !d.was.size ? d.start : [...d.was.values()][0]
      let dx = 0, dy = 0, dz = 0
      if (d.seat && on?.up) { const g = this.grid(on.at.x + d.seat.x, on.at.z + d.seat.z, on.piece); dx = g.x - a.x; dz = g.z - a.z; dy = on.at.y + d.seat.up - a.y } else {
        const at = this.flat(ray, d.y); if (!at) return
        const g = this.grid(a.x + at.x - d.from.x, a.z + at.z - d.from.z); dx = g.x - a.x; dz = g.z - a.z
      }
      const goes = this.sel().length ? [...this.picked].filter((i) => i !== START).map((i) => ({ ...(d.was.get(i) ?? this.plan.pieces[i]) })) : []
      for (const p of goes) { p.x += dx; p.y += dy; p.z += dz }
      const by = this.line2(goes, skip); dx += by.x; dz += by.z
      for (const [i, p] of d.was) Object.assign(this.plan.pieces[i], p, { x: p.x + dx, y: p.y + dy, z: p.z + dz })
      if (d.start) Object.assign(this.plan.start, d.start, { x: d.start.x + dx, y: d.start.y + dy, z: d.start.z + dz })
    } else this.pull(d, ray)
    this.dirty = true; this.tag()
  }

  /** The nearest spot on the half metre grid: that of the roof underneath, if there is one. */
  private grid(x: number, z: number, host?: number) {
    const o = host !== undefined && host >= 0 ? this.plan.pieces[host] : null
    if (!o || askew(o.turn, 0) < 0.01) return { x: this.snap(x), z: this.snap(z) }
    const c = Math.cos(rad(o.turn)), s = Math.sin(rad(o.turn)), u = this.snap((x - o.x) * c - (z - o.z) * s), v = this.snap((x - o.x) * s + (z - o.z) * c)
    return { x: o.x + u * c + v * s, z: o.z - u * s + v * c }
  }
  /** Line these up with what is near them, unless Alt is down. */
  private line2(goes: Piece[], skip: Set<number>, only?: 0 | 1) {
    this.lines = []
    if (this.fine || !goes.length) return { x: 0, z: 0 }
    const a = goes[0], at = new THREE.Vector3(a.x, a.y, a.z), tall = a.k === 'roof'
    const rest = this.plan.pieces.filter((q, i) => !skip.has(i) && q.k !== 'pad' && (tall ? q.k === 'roof' || q.k === 'glass' : q.k === 'roof' ? Math.abs(q.y - a.y) < 10 && riders([a], q, FAR).length > 0 : q.k !== 'check' && Math.abs(topOf(q) - topOf(a)) < 6 && Math.hypot(q.x - a.x, q.z - a.z) < 18))
    const by = align(goes.map(foot), rest.map(foot), Math.max(0.3, Math.min(1.4, at.distanceTo(this.eye) * 0.02)), tall ? a.y : a.y + 0.05, only)
    this.lines = by.lines
    return by
  }

  private pull(d: Extract<Drag, { how: 'pull' }>, ray: THREE.Ray) {
    const p = this.one, w = d.was, { kind, sign } = d.grip
    if (kind === 'end' && p) { // the far end of a cable goes anywhere at its own height
      const at = this.flat(ray, w.y - w.h); if (!at) return
      const dx = this.snap(at.x) - w.x, dz = this.snap(at.z) - w.z
      p.l = Math.max(4, Math.hypot(dx, dz)); p.turn = around(Math.atan2(-dx, -dz) * 180 / Math.PI); return
    }
    const t = this.along(ray, d.origin, d.axis) - d.t0
    if (kind === 'lift') {
      const up = this.snap(t)
      for (const [i, q] of d.many) this.plan.pieces[i].y = q.y + up
      if (this.picked.has(START)) this.plan.start.y = d.spot.y + up
      return
    }
    if (!p) return
    if (kind === 'h') { if (p.k === 'cable') p.h = this.snap(w.h - t); else p.h = Math.max(0.1, this.snap(w.h + t)); return }
    if (kind === 'end') return
    if (kind === 'next') return
    const least = p.k === 'check' ? 2 : 0.2; let now = Math.max(least, this.snap(w[kind] + t))
    if (p.k !== 'check') { // the edge being pulled stops level with its neighbours' edges
      const mid = now - w[kind] / 2, edge = { ...p, x: w.x + d.axis.x * mid, z: w.z + d.axis.z * mid, [kind]: 0 }, to = this.line2([edge], new Set(this.picked), kind === 'w' ? 0 : 1)
      now = Math.max(least, now + to.x * d.axis.x + to.z * d.axis.z)
    }
    const by = (now - w[kind]) / 2 // the other side stays put
    p[kind] = now; p.x = w.x + d.axis.x * by; p.z = w.z + d.axis.z * by
    if (p.k === 'glass' && kind === 'l') { const k = w.h / w.l; p.h = k * now; p.y = w.y - k * by * sign }
  }

  private up(e: PointerEvent) {
    if (!this.active) return
    const moved = Math.hypot(e.clientX - this.pressed.x, e.clientY - this.pressed.y) > 5
    if (this.pan) { this.pan = null; return }
    if (e.button === 2) { this.look = false; this.swing = null; if (!moved) this.letGo(); return }
    const d = this.drag; if (!d || e.button) return
    this.drag = null; this.lines = []
    if (d.how !== 'box') return this.commit()
    if (moved) { // everything whose middle is inside
      const [x0, x1, y0, y1] = [Math.min(d.x, e.clientX), Math.max(d.x, e.clientX), Math.min(d.y, e.clientY), Math.max(d.y, e.clientY)], v = new THREE.Vector3()
      this.plan.pieces.forEach((p, i) => { v.set(p.x, p.k === 'roof' ? p.y : p.y + p.h / 2, p.z); if (p.k === 'cable') v.set(p.x - Math.sin(rad(p.turn)) * p.l / 2, p.y - p.h / 2, p.z - Math.cos(rad(p.turn)) * p.l / 2); else if (p.k === 'glass') v.y = p.y; v.project(this.cam); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (v.z < 1 && x > x0 && x < x1 && y > y0 && y < y1) this.picked.add(i) })
      this.bars()
    }
  }

  /** Where a ray meets a level plane, not too far off. */
  private flat(ray: THREE.Ray, y: number) {
    const t = (y - ray.origin.y) / ray.direction.y
    return Number.isFinite(t) && t > 0 && t < 400 ? ray.at(t, new THREE.Vector3()) : null
  }
  /** How far along a line the mouse is pointing. */
  private along(ray: THREE.Ray, o: THREE.Vector3, axis: THREE.Vector3) {
    const w = o.clone().sub(ray.origin), b = axis.dot(ray.direction), k = 1 - b * b
    return k < 1e-3 ? 0 : (b * ray.direction.dot(w) - axis.dot(w)) / k
  }
  private grab() {
    this.tools.updateMatrixWorld()
    const near = this.grips.filter((g) => g.mesh.visible).map((g) => ({ g, d: this.ray.ray.distanceToPoint(g.mesh.position), s: g.mesh.scale.x })).filter((o) => o.d < o.s * 1.1).sort((a, b) => a.d / a.s - b.d / b.s)
    return near[0]?.g ?? null
  }

  private key(e: KeyboardEvent) {
    if (!this.active) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    const c = e.code, mod = e.ctrlKey || e.metaKey
    if (e.key === 'Alt') { this.fine = true; e.preventDefault(); return }
    if (e.key === 'Control' || e.key === 'Meta') this.ctrl = true
    if (mod) {
      const does: Record<string, () => void> = {
        KeyZ: () => (e.shiftKey ? this.back(this.redo, this.undo) : this.back(this.undo, this.redo)), KeyY: () => this.back(this.redo, this.undo),
        KeyA: () => { this.hold(null); this.picked = new Set(this.plan.pieces.keys()); this.bars() },
        KeyC: () => { if (this.sel().length) { this.clip = this.grasp().map((p) => ({ ...p })); this.say(`Copied. Ctrl V to put ${this.clip.length > 1 ? 'them' : 'it'} down`) } },
        KeyX: () => { if (this.sel().length) { this.clip = this.grasp().map((p) => ({ ...p })); this.picked = new Set(this.grasp().map((p) => this.plan.pieces.indexOf(p))); this.remove(); this.take(this.clip) } },
        KeyV: () => this.take(this.clip), KeyD: () => this.twice(), KeyS: () => this.say('It saves by itself'),
      }
      if (does[c]) { e.preventDefault(); if (!e.repeat || c === 'KeyZ' || c === 'KeyY') does[c]() }
      return
    }
    if (/^(Arrow|Page|Space|Tab)/.test(c) && c !== 'Tab') e.preventDefault()
    if (!e.repeat) this.keys.add(c)
    if (c === 'KeyT' && !e.repeat) return this.test()
    if (c === 'Enter' && !(e.target instanceof HTMLButtonElement)) return this.play(null)
    if (c === 'Escape') this.letGo()
    if (c === 'Delete' || c === 'Backspace') this.remove()
    if (c === 'KeyR') this.spin(e.shiftKey ? -90 : 90)
    if (c === 'KeyF') this.focus()
    if (c === 'KeyH') this.whole()
    if (c === 'KeyV') this.above()
    if (c === 'KeyN') this.extend()
    const digit = /^Digit(\d)$/.exec(c)
    if (digit) this.choose((+digit[1] + 9) % 10)
    const step = e.altKey ? 0.1 : 0.5, y = Math.round(this.yaw / (Math.PI / 2)) * Math.PI / 2, f = c === 'ArrowUp' ? 1 : c === 'ArrowDown' ? -1 : 0, r = c === 'ArrowRight' ? 1 : c === 'ArrowLeft' ? -1 : 0, u = c === 'PageUp' ? 1 : c === 'PageDown' ? -1 : 0
    if (c === 'Space') this.view.style.cursor = 'grab'
    if (f || r) this.shift((-Math.sin(y) * f + Math.cos(y) * r) * step, 0, (-Math.cos(y) * f - Math.sin(y) * r) * step)
    if (u) { if (this.hand) { this.lift += u * step; this.tag() } else this.shift(0, u * step, 0) }
  }

  // ---- the wheel: turn; with Ctrl, up and down; with Shift, away and closer ----
  private wheel(e: WheelEvent) {
    if (!this.active) return
    e.preventDefault(); this.fine = e.altKey
    const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) // Shift makes some browsers scroll sideways
    if (!this.mine(e)) { // over open space or a piece you have not picked: closer to what is under the mouse, or further off
      this.glide = null
      if (Math.abs(this.zoom.left) < 0.02) this.zoom.to.copy(this.focal())
      this.zoom.left = Math.max(-1.6, Math.min(1.6, this.zoom.left - Math.sign(d) * Math.min(0.24, Math.abs(d) * 0.0022))); return
    }
    this.wheelN = Math.sign(d) === Math.sign(this.wheelN) ? this.wheelN + d : d
    if (Math.abs(this.wheelN) < 40) return // a trackpad sends a great many small ones
    const n = this.wheelN < 0 ? 1 : -1, step = n * (e.altKey ? 0.1 : 0.5); this.wheelN = 0
    const up = e.ctrlKey || e.metaKey, away = e.shiftKey
    if (this.hand) { if (up) this.lift += step; else if (away) this.push += step; else this.turn = around(this.turn + n * (e.altKey ? 5 : 15)); this.tag(); return }
    const d0 = this.drag
    if (d0 && d0.how !== 'move') return
    const all: Spot[] = d0 ? [...d0.was.values(), ...(d0.start ? [d0.start] : [])] : this.chosen()
    if (up) { for (const p of all) p.y += step; if (d0) d0.y += step; if (d0?.seat) d0.seat.up += step }
    else if (away) { const y = Math.round(this.yaw / (Math.PI / 4)) * Math.PI / 4, x = -Math.round(Math.sin(y)), z = -Math.round(Math.cos(y)); for (const p of all) { p.x += x * step; p.z += z * step } }
    else this.rotate(all, n * (e.altKey ? 5 : 15))
    if (d0) this.pullOn(); else { this.settle = 0.4; this.dirty = true; this.tag() }
  }
  /** Is the wheel for the pieces, or for the view? For the pieces with one in hand, or with the mouse on one that is picked. */
  private mine(e: WheelEvent) {
    if (this.hand || this.drag) return true
    if (!this.picked.size) return false
    if (this.settle > 0) return true
    this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    const hit = this.plain.pick(this.cast()); return !!hit && this.picked.has(hit.piece)
  }
  private chosen(): (Piece | Spot)[] { return this.load().map((i) => (i === START ? this.plan.start : this.plan.pieces[i])) }
  private rotate(all: Spot[], by: number) {
    const hub = this.one ? [all[0]] : all // a roof turns about its own middle, with what is on it
    const x = hub.reduce((a, p) => a + p.x, 0) / hub.length, z = hub.reduce((a, p) => a + p.z, 0) / hub.length, c = Math.cos(rad(by)), s = Math.sin(rad(by))
    for (const p of all) { const dx = p.x - x, dz = p.z - z; p.x = x + dx * c + dz * s; p.z = z - dx * s + dz * c; p.turn = around(p.turn + by) }
  }

  // ---- what is in hand ----
  private hold(h: Hand | null) { this.flush(); this.hand = h; this.ghosts = []; this.hitch = null; this.lines = []; this.lift = this.push = 0; if (h) this.picked.clear(); this.rebuild(); this.bars() }
  private letGo() { if (this.hand) this.hold(null); else { this.flush(); this.picked.clear(); this.bars() } }
  private room(n: number) { if (this.plan.pieces.length + n <= MOST) return true; this.say(`${MOST} pieces is the most a course can have`); return false }
  /** Copies of these, in hand. */
  private take(all: Piece[]) {
    if (!all.length || !this.room(all.length)) return
    const x = this.snap(all.reduce((a, p) => a + p.x, 0) / all.length), z = this.snap(all.reduce((a, p) => a + p.z, 0) / all.length), roof = all.some((p) => p.k === 'roof')
    // a group with a roof in it goes by its first roof; anything else by its lowest point, where it would stand
    const base = roof ? all.find((p) => p.k === 'roof')!.y : Math.min(...all.map((p) => (p.k === 'glass' ? p.y + Math.abs(p.h) / 2 : p.y)))
    this.turn = 0; this.level = base
    this.hold({ name: all.length > 1 ? `${all.length} pieces` : title(all[0]).toLowerCase(), pieces: all.map((p) => ({ ...p, x: p.x - x, y: p.y - base, z: p.z - z })), item: -1, roof })
    if (roof || all.length > 1) return
    const p = this.hand!.pieces[0], under = this.plain.pick(new THREE.Ray(new THREE.Vector3(all[0].x, base + 0.01, all[0].z), new THREE.Vector3(0, -1, 0)), true)
    if (under && base - under.at.y < 12) { p.y += base - under.at.y; this.level = under.at.y } // a bar stays as far above the roof as it was
    else { const mid = p.k === 'cable' || p.k === 'glass' ? 0 : p.h / 2; p.y -= mid; this.level = base + mid; this.hand!.roof = true } // a wall out in the air is held by its middle
  }
  private drop(more: boolean) {
    if (!this.ghosts.length || !this.room(this.ghosts.length)) return
    const put = this.ghosts, ends = put.filter((p) => p.k === 'check'), item = this.hand!.item >= 0
    this.plan.pieces.push(...put.filter((p) => !(item && p.k === 'check')))
    if (item && ends[0]) this.line(ends[0])
    this.level = more ? this.base - this.lift : this.base; this.ghosts = []; this.lines = []
    if (!more) { this.hand = null; this.lift = this.push = 0; this.picked = new Set(put.map((p) => this.plan.pieces.indexOf(p))) }
    this.commitKeep()
  }
  /** A new checkpoint goes in line where it lengthens the way the least, always before the finish. */
  private line(c: Piece) {
    const at = this.plan.pieces.flatMap((q, i) => (q.k === 'check' ? [i] : [])); if (!at.length) { this.plan.pieces.push(c); return }
    const way: Spot[] = [this.plan.start, ...at.map((i) => this.plan.pieces[i])], far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    let best = 0, least = Infinity
    for (let i = 0; i < at.length; i++) { const more = far(way[i], c) + far(c, way[i + 1]) - far(way[i], way[i + 1]); if (more < least) { least = more; best = i } }
    this.plan.pieces.splice(at[best], 0, c)
  }
  private commitKeep() { const keep = [...this.picked]; this.commit(); this.picked = new Set(keep); this.bars() }

  private shift(x: number, y: number, z: number) {
    if (!this.picked.size) return
    for (const p of this.chosen()) { p.x += x; p.y += y; p.z += z }
    this.commit()
  }
  private spin(by: number) {
    if (this.hand) { this.turn = around(this.turn + by); this.tag(); return }
    const all = this.chosen()
    if (!all.length) return
    this.rotate(all, by)
    this.turn = all[0].turn; this.commit()
  }
  private remove() {
    if (!this.picked.size) return
    if (this.picked.has(START) && this.picked.size === 1) return this.say('A course needs a start')
    this.plan.pieces = this.plan.pieces.filter((_, i) => !this.picked.has(i)); this.picked.clear(); this.commit()
  }
  private twice() { if (this.sel().length) this.take(this.grasp()) }
  private choose(i: number) {
    const it = ITEMS[i]; if (!it) return
    if (this.hand?.item === i) return this.hold(null)
    const near = Math.round(((this.yaw * 180) / Math.PI - this.turn) / 90) * 90; this.turn = around(this.turn + near) // lined up with what came before, facing away from you
    this.hold({ name: it.name.toLowerCase(), pieces: make(it), item: i, roof: it.k === 'roof' })
  }
  private focus() {
    const all: Spot[] = this.picked.size ? this.chosen() : [this.plan.start]
    this.fit(all, 14)
  }
  private whole() { this.fit([this.plan.start, ...this.plan.pieces], 20) }
  /** Straight down on it, and back again. */
  private above() {
    const to = this.middle(), far = Math.max(30, to.distanceTo(this.eye)), down = this.pitch >= -1.4, pitch = down ? -1.55 : -0.6, yaw = down ? Math.round(this.yaw / (Math.PI / 2)) * Math.PI / 2 : this.yaw // square to the grid
    this.glide = { eye: to.clone().addScaledVector(this.aim(yaw, pitch), -far), yaw, pitch }
  }
  /** Glide to where all of these fill the view. */
  private fit(all: Spot[], least: number) {
    const box = new THREE.Box3()
    for (const p of all) { const q = p as Piece, f = q.k ? foot(q) : null, r = f ? Math.hypot(f.w, f.l) / 2 : 1; box.expandByPoint(new THREE.Vector3((f?.x ?? p.x) - r, p.y, (f?.z ?? p.z) - r)); box.expandByPoint(new THREE.Vector3((f?.x ?? p.x) + r, p.y, (f?.z ?? p.z) + r)) }
    const mid = box.getCenter(new THREE.Vector3()), far = Math.max(least, box.getSize(new THREE.Vector3()).length() * 0.8), pitch = Math.min(-0.45, Math.max(this.pitch, -1.55))
    this.glide = { eye: mid.addScaledVector(this.aim(this.yaw, pitch), -far), yaw: this.yaw, pitch }
  }

  // ---- the next roof along ----
  /** Another roof like this one, a comfortable jump off that side of it. Without a side: the one you are looking towards. */
  private extend(side?: number) {
    this.flush()
    const p = this.one; if (p?.k !== 'roof') return this.say('Pick a roof first, then N adds the next one')
    if (side === undefined) { const a = this.yaw - rad(p.turn), x = -Math.sin(a), z = -Math.cos(a); side = Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 1) : z > 0 ? 2 : 3 }
    if (!this.room(1)) return
    if (gaps(p, this.plan.pieces).some((g) => g.side === side && g.wide < NEXT + 4)) return this.say('There is a roof there already')
    const sign = side % 2 ? -1 : 1, across = side < 2, by = (across ? p.w : p.l) + NEXT, c = Math.cos(rad(p.turn)), s = Math.sin(rad(p.turn)), dx = (across ? c : s) * by * sign, dz = (across ? -s : c) * by * sign
    const last = this.plan.pieces.filter((q) => q.k === 'check').pop(), on = riders(this.plan.pieces, p, this.plan.start)
    const next = { ...p, x: p.x + dx, z: p.z + dz }; this.plan.pieces.push(next)
    if (last && on.includes(this.plan.pieces.indexOf(last))) { // the finish moves on with the course
      last.x = next.x; last.z = next.z; last.turn = around(p.turn + [-90, 90, 180, 0][side])
      if (!last.l) { const f = rad(last.turn), n = (across ? p.w : p.l) / 2 - Math.min(4, (across ? p.w : p.l) / 4); last.x -= Math.sin(f) * n; last.z -= Math.cos(f) * n; last.w = Math.max(2, across ? p.l : p.w) }
    }
    this.picked = new Set([this.plan.pieces.length - 1]); this.commitKeep()
    this.glide = { eye: this.eye.clone().add(new THREE.Vector3(dx, 0, dz)), yaw: this.yaw, pitch: this.pitch }
  }

  // ---- moving the view ----
  /** What the mouse is on: the piece there, or the level you are working at. */
  private focal() {
    const ray = this.cast(), hit = this.plain.pick(ray); if (hit) return hit.at
    const at = this.flat(ray, this.level); return at && at.distanceTo(this.eye) < 150 ? at : ray.at(40, new THREE.Vector3())
  }
  private middle() { const was = this.mouse.clone(); this.mouse.set(0, 0); const at = this.focal(); this.mouse.copy(was); return at }
  private flying() { return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].some((k) => this.keys.has(k)) }
  /** Swing round whatever the mouse was on, or, while flying, look about. */
  private turnView(x: number, y: number) {
    const was = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')), k = this.swing && !this.flying() ? 0.005 : 0.0032
    this.yaw -= x * k; this.pitch = Math.max(-1.55, Math.min(1.4, this.pitch - y * k))
    if (this.flying()) this.swing = null
    if (!this.swing) return
    const to = this.swing.clone().sub(this.eye).applyQuaternion(was.invert()).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')))
    this.eye.copy(this.swing).sub(to); this.place()
  }
  /** Drag the world along: the spot taken hold of stays under the mouse. */
  private slide(hold: THREE.Vector3) {
    this.place(); const ray = this.cast(), aim = this.aim(), n = aim.y < -0.3 ? UP : aim, k = ray.direction.dot(n)
    if (Math.abs(k) < 0.05) return
    const t = hold.clone().sub(ray.origin).dot(n) / k; if (t <= 0 || t > 500) return
    this.eye.add(hold.clone().sub(ray.at(t, new THREE.Vector3())))
    this.place()
  }
  private place() { this.cam.position.copy(this.eye); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.cam.updateMatrixWorld() }

  private play(from: Spot | null) { this.flush(); this.hold(null); this.onTest(from) }
  /** Drop in on whatever is under the mouse, or in the middle of the view. */
  private test() {
    for (const m of this.over ? [this.mouse, new THREE.Vector2()] : [new THREE.Vector2()]) {
      this.ray.setFromCamera(m, this.cam)
      const hit = this.plain.pick(this.ray.ray, true)
      if (hit?.up) return this.play({ x: hit.at.x, y: hit.at.y + 0.02, z: hit.at.z, turn: (this.yaw * 180) / Math.PI })
    }
    this.say('Point at something to stand on, then press T')
  }

  // ---- the panels ----
  private click(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return
    this.flush()
    const d = b.dataset
    if (d.item) this.choose(+d.item)
    if (d.do === 'undo') this.back(this.undo, this.redo)
    if (d.do === 'redo') this.back(this.redo, this.undo)
    if (d.do === 'play') this.play(null)
    if (d.do === 'quit') this.onQuit()
    if (d.do === 'whole') this.whole()
    if (d.do === 'above') this.above()
    if (d.do === 'next') this.extend()
    if (d.do === 'copy') this.copy()
    if (d.do === 'twice') this.twice()
    if (d.do === 'remove') this.remove()
    if (d.do === 'side' && this.one) { this.one.l = this.one.l ? 0 : 1; this.commit() }
    b.blur()
  }
  private copy() {
    const text = write(this.plan), done = () => this.say('Copied. Paste it anywhere to keep it or send it')
    const byHand = () => { this.root.querySelector('textarea')?.remove(); const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.setAttribute('aria-label', 'This course as text'); t.onblur = () => t.remove(); this.root.append(t); t.focus(); t.select(); this.say('Copy this text') }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, byHand); else byHand()
  }
  private typed(t: HTMLInputElement) {
    if (t.name === 'name') { this.plan.name = called(t.value); this.commit(); return }
    const v = parseFloat(t.value), p = this.one, key = t.name as 'x' | 'y' | 'z' | 'turn' | 'w' | 'l' | 'h'
    if (!Number.isFinite(v)) return this.bars()
    if (t.name === 'order' && p) { // which checkpoint this is: move it among the others
      const at = this.plan.pieces.map((q, i) => (q.k === 'check' ? i : -1)).filter((i) => i >= 0), list = at.map((i) => this.plan.pieces[i]).filter((q) => q !== p)
      list.splice(Math.max(0, Math.min(list.length, Math.round(v) - 1)), 0, p); at.forEach((i, n) => { this.plan.pieces[i] = list[n] })
      this.picked = new Set([this.plan.pieces.indexOf(p)])
    } else if (p) p[key] = v
    else if (this.picked.has(START) && this.picked.size === 1 && key in this.plan.start) this.plan.start[key as 'x'] = Math.max(-5000, Math.min(5000, v))
    this.commit()
  }

  private bars() {
    const p = this.one, start = this.picked.size === 1 && this.picked.has(START), field = (name: string, label: string, v: number, step = 0.5) => `<label>${label}<input type="number" name="${name}" value="${num(v)}" step="${step}"></label>`
    const row = (sets: boolean) => ITEMS.map((it, i) => (!!it.set === sets ? `<button type="button" data-item="${i}" title="${it.note}" aria-pressed="${this.hand?.item === i}">${it.name}${i < 10 ? `<i>${(i + 1) % 10}</i>` : ''}</button>` : '')).join('')
    const tools = `<h3>Pieces</h3>${row(false)}<h3>Ready made</h3>${row(true)}`
    const top = `<button type="button" data-do="quit">Done</button><input name="name" value="${esc(this.plan.name)}" maxlength="40" aria-label="Name of the course"><button type="button" data-do="undo" >Undo</button><button type="button" data-do="redo" >Redo</button><button type="button" data-do="whole" title="H">Whole course</button><button type="button" data-do="above" title="V">From above</button><button type="button" data-do="copy">Copy as text</button><button type="button" data-do="play">Play from the start</button>`
    let side = ''
    if (this.picked.size > 1) side = `<h3>${this.picked.size} pieces</h3><p>They move and turn together.</p>`
    else if (start) side = `<h3>Start</h3><div>${field('x', 'East', this.plan.start.x)}${field('y', 'Height', this.plan.start.y)}${field('z', 'South', this.plan.start.z)}${field('turn', 'Turn °', this.plan.start.turn, 5)}</div>`
    else if (p) {
      const nth = this.plan.pieces.filter((q) => q.k === 'check').indexOf(p) + 1
      side = `<h3>${title(p)}</h3><div>${sizes(p).map(([k, word]) => field(k, word, p[k])).join('')}${field('y', p.k === 'roof' ? 'Top at' : p.h && p.k !== 'glass' && p.k !== 'cable' ? 'Bottom at' : 'Height', p.y)}${field('x', 'East', p.x)}${field('z', 'South', p.z)}${field('turn', 'Turn °', p.turn, 5)}${nth ? field('order', 'Number', nth, 1) : ''}</div>
        ${nth ? `<button type="button" data-do="side">${p.l ? 'Make it a line to cross' : 'Make it a spot to land on'}</button>` : ''}`
    }
    if (side) side = `${side}${p?.k === 'roof' ? '<button type="button" data-do="next">Next roof <kbd>N</kbd></button>' : ''}${start ? '' : `<button type="button" data-do="twice">Copy <kbd>Ctrl D</kbd></button><button type="button" data-do="remove">Delete <kbd>Del</kbd></button>`}`
    const wheel = '<kbd>Wheel</kbd> turns, <kbd>Ctrl</kbd> <kbd>Wheel</kbd> lifts, <kbd>Shift</kbd> <kbd>Wheel</kbd> pushes', it = this.hand && ITEMS[this.hand.item]
    const help = this.hand ? `${it ? `<b>${it.name}</b>: ${it.note[0].toLowerCase()}${it.note.slice(1)}. ` : ''}<kbd>Shift</kbd> click puts down several. ${wheel}. <kbd>Alt</kbd> stops snapping`
      : this.picked.size ? `Drag to move, <kbd>Ctrl</kbd> drag for a copy. ${p?.k === 'roof' ? 'Green plus adds the next roof. ' : ''}On the piece, ${wheel}. <kbd>Alt</kbd> stops snapping`
        : 'Right drag turns the view, <kbd>Space</kbd> drag slides it, <kbd>Wheel</kbd> zooms, <kbd>W A S D</kbd> flies. Click a piece or drag a box. <kbd>T</kbd> drops you in where you point'
    if (!this.root.firstElementChild) this.root.innerHTML = '<header></header><nav aria-label="Pieces"></nav><aside></aside><footer></footer><output role="status" hidden></output><span class="tag" hidden></span><span class="box" hidden></span>'
    this.put('header', top); this.put('nav', tools); this.put('aside', side); this.put('footer', help)
    this.root.querySelector('aside')!.hidden = !side
    for (const [k, list] of [['undo', this.undo], ['redo', this.redo]] as const) this.root.querySelector<HTMLButtonElement>(`[data-do=${k}]`)!.disabled = !list.length
  }
  private drawn = new Map<string, string>()
  /** Change only what has changed: swapping a button out from under a click would lose the click. */
  private put(tag: string, html: string) {
    const el = this.root.querySelector(tag)!, bones = html.replace(/ value="[^"]*"/g, '')
    if (this.drawn.get(tag) !== bones) { this.drawn.set(tag, bones); el.innerHTML = html; return }
    const now = document.createElement('div'); now.innerHTML = html
    now.querySelectorAll('input').forEach((o) => { const at = el.querySelector<HTMLInputElement>(`[name=${o.name}]`); if (at && (at !== document.activeElement || at.type === 'number')) at.value = o.value })
  }
  say(text: string) { const o = this.root.querySelector('output'); if (o) { o.textContent = text; o.hidden = false; this.saidT = 2.6 } }

  /** Beside the mouse: the numbers that are changing. */
  private tag() {
    const o = this.root.querySelector<HTMLElement>('.tag'); if (!o) return
    const p = this.hand ? this.ghosts[0] : this.one ?? this.chosen()[0]; if (!p) return
    const d = this.drag, kind = d?.how === 'pull' ? d.grip.kind : ''
    const size = kind === 'end' ? 'l' : kind, q = p as Piece, word = size && size !== 'lift' && this.one ? sizes(q).find(([k]) => k === size) : null
    const roof = q.k === 'roof' && kind !== 'lift' ? q : null, g = roof ? this.gap(roof) : null
    o.classList.toggle('far', !!g && !g.ok)
    o.textContent = g ? g.text : word ? `${word[1]} ${num(q[word[0]])} m` : `${num(p.turn)}°, ${num(p.y)} m high`
    o.style.translate = `${(this.mouse.x + 1) / 2 * innerWidth + 18}px ${(1 - this.mouse.y) / 2 * innerHeight + 18}px`; o.hidden = false; this.tagT = 1.2
  }

  /** The nearest gap beside a roof, in words. The way across is taken to go from the older roof to the newer. */
  private gap(p: Piece) {
    const g = gaps(p, this.plan.pieces).sort((a, b) => a.wide - b.wide)[0]; return g ? verdict(g.wide, this.climb(g)) : null
  }
  private climb(g: Gap) { const at = (q: Piece) => { const i = this.plan.pieces.indexOf(q); return i < 0 ? Infinity : i }; return at(g.a) < at(g.b) ? g.up : -g.up }

  // ---- every frame ----
  frame(dt: number) {
    const k = this.keys, on = (a: string) => (k.has(a) ? 1 : 0), fast = k.has('ShiftLeft') || k.has('ShiftRight')
    const f = on('KeyW') - on('KeyS'), r = on('KeyD') - on('KeyA'), u = on('KeyE') - on('KeyQ')
    // the keys go over the ground, the higher up the quicker; with the right button held they go where you look
    const v = Math.max(9, Math.min(45, Math.abs(this.eye.y - this.level) * 1.1)) * (fast ? 2.6 : 1), ahead = this.look ? this.aim() : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const want = ahead.multiplyScalar(f).add(new THREE.Vector3(Math.cos(this.yaw) * r, u, -Math.sin(this.yaw) * r)); if (want.lengthSq() > 1) want.normalize()
    this.drift.lerp(want.multiplyScalar(v), 1 - Math.exp(-12 * dt))
    if (f || r || u) this.glide = null
    if (this.drift.lengthSq() > 1e-3) { this.eye.addScaledVector(this.drift, dt); if (this.pan) this.pan.addScaledVector(this.drift, dt) }
    if (Math.abs(this.zoom.left) > 1e-3) { // the spot under the mouse stays there
      const go = this.zoom.left * (1 - Math.exp(-14 * dt)), far = this.eye.distanceTo(this.zoom.to), to = Math.max(1.5, Math.min(400, far * Math.exp(-go))); this.zoom.left -= go
      this.eye.sub(this.zoom.to).multiplyScalar(to / Math.max(far, 0.01)).add(this.zoom.to)
    }
    if (this.glide) { const g = this.glide, by = 1 - Math.exp(-9 * dt); this.eye.lerp(g.eye, by); this.yaw += (g.yaw - this.yaw) * by; this.pitch += (g.pitch - this.pitch) * by; if (this.eye.distanceTo(g.eye) < 0.02 && Math.abs(g.pitch - this.pitch) < 1e-3) this.glide = null }
    this.cam.position.copy(this.eye); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    if (this.cam.fov !== 65) { this.cam.fov = 65; this.cam.updateProjectionMatrix() }
    this.cam.updateMatrixWorld()
    if (this.hand) this.hover()
    if (this.dirty) this.rebuild()
    if (this.settle > 0 && (this.settle -= dt) <= 0) this.commit()
    if (this.tagT > 0 && !this.hand && !this.drag && (this.tagT -= dt) <= 0) this.root.querySelector<HTMLElement>('.tag')!.hidden = true
    const b = this.root.querySelector<HTMLElement>('.box')!, d = this.drag?.how === 'box' ? this.drag : null, mx = (this.mouse.x + 1) / 2 * innerWidth, my = (1 - this.mouse.y) / 2 * innerHeight
    b.hidden = !d
    if (d) Object.assign(b.style, { left: `${Math.min(d.x, mx)}px`, top: `${Math.min(d.y, my)}px`, width: `${Math.abs(mx - d.x)}px`, height: `${Math.abs(my - d.y)}px` })
    this.handles()
    if (this.saidT > 0 && (this.saidT -= dt) <= 0) { const o = this.root.querySelector('output'); if (o) o.hidden = true }
  }

  /** What is about to go down, under the mouse. */
  private hover() {
    const h = this.hand!, ray = this.cast()
    if (!this.over || this.look) { if (this.ghosts.length) { this.ghosts = []; this.dirty = true; this.root.querySelector<HTMLElement>('.tag')!.hidden = true } return }
    const n = this.plan.pieces.length, skip = new Set(this.ghosts.map((_, i) => n + i)), hit = this.plain.pick(ray, true, skip), host = hit && hit.piece >= 0 && hit.piece < n ? hit.piece : null
    if (h.roof && hit?.up && host !== null && this.plan.pieces[host].k === 'roof') this.level = this.plan.pieces[host].y // carry on at the height of the roof you point at
    const lone = h.pieces.length === 1 ? h.pieces[0] : null, side = !h.roof && lone && hit && !hit.up && Math.abs(hit.n.y) < 0.3 && ['red', 'block', 'fence', 'frame'].includes(lone.k) ? hit : null
    const on = hit?.up && !h.roof ? hit.at : null
    // square to what it goes on, until you turn it yourself
    if (host !== null && this.hitch !== host && (on || side)) { const o = this.plan.pieces[host], off = ((((this.turn - o.turn) % 90) + 135) % 90) - 45; this.hitch = host; if (Math.abs(off) > 0.01) this.turn = around(this.turn - off) }
    const t = (this.level - ray.origin.y) / ray.direction.y, at = on ?? ray.at(t > 0 && t < 90 ? t : 40, new THREE.Vector3())
    let x = 0, z = 0
    const wall = ITEMS[h.item]?.foot && hit && !hit.up && Math.abs(hit.n.y) < 0.3 ? hit : null
    if (wall) { // at the foot of a building, facing it
      const o = host !== null ? this.plan.pieces[host] : { x: 0, z: 0 }, tx = wall.n.z, tz = -wall.n.x, s0 = (wall.at.x - o.x) * tx + (wall.at.z - o.z) * tz, by = this.snap(s0) - s0
      this.turn = around(Math.atan2(wall.n.x, wall.n.z) * 180 / Math.PI); x = wall.at.x + tx * by; z = wall.at.z + tz * by
      this.base = (this.floor(x + wall.n.x * 2, wall.at.y, z + wall.n.z * 2, skip) ?? this.level) + this.lift
    } else if (side && lone) { // flat against a wall, standing on whatever is at the foot of it
      const thin = lone.w < lone.l, face = Math.atan2(side.n.x, side.n.z) * 180 / Math.PI, turns = (thin ? [90, -90] : [0, 180]).map((a) => around(face + a)), long = Math.max(lone.w, lone.l) > Math.min(lone.w, lone.l) * 2
      if (long) this.turn = turns.sort((a, b) => Math.abs(around(a - this.turn)) - Math.abs(around(b - this.turn)))[0]
      const out = (long ? Math.min(lone.w, lone.l) : askew(face, this.turn) < 1 && Math.round(Math.abs(around(face - this.turn)) / 90) % 2 ? lone.w : lone.l) / 2 + Math.max(0, this.push), o = host !== null ? this.plan.pieces[host] : { x: 0, z: 0 }, tx = side.n.z, tz = -side.n.x
      const s0 = (side.at.x - o.x) * tx + (side.at.z - o.z) * tz, by = this.snap(s0) - s0
      x = side.at.x + side.n.x * out + tx * by; z = side.at.z + side.n.z * out + tz * by
      this.base = (this.floor(x + side.n.x * out, side.at.y, z + side.n.z * out, skip) ?? this.level) + this.lift
    } else {
      const g = this.grid(at.x - Math.sin(this.yaw) * this.push, at.z - Math.cos(this.yaw) * this.push, on && host !== null ? host : undefined); x = g.x; z = g.z
      this.base = (on ? Math.round(on.y * 100) / 100 : this.level) + this.lift
    }
    const c = Math.cos(rad(this.turn)), s = Math.sin(rad(this.turn))
    let now = h.pieces.map((p) => ({ ...p, x: x + p.x * c + p.z * s, y: this.base + p.y, z: z - p.x * s + p.z * c, turn: p.turn + this.turn }))
    const by = wall ? { x: 0, z: 0 } : this.line2(now, new Set()); now = now.map((p) => clean({ ...p, x: p.x + by.x, z: p.z + by.z }))
    if (JSON.stringify(now) !== JSON.stringify(this.ghosts)) { this.ghosts = now; this.dirty = true }
    this.tag()
  }

  private handles() {
    const p = this.one, start = this.picked.has(START) && this.picked.size === 1, pts: number[] = []
    const show = (kind: Grip['kind'], sign: number, at: THREE.Vector3 | null) => {
      const g = this.grips.find((o) => o.kind === kind && o.sign === sign)!; g.mesh.visible = !!at && !this.hand
      if (at) { g.mesh.position.copy(at); g.mesh.scale.setScalar(Math.max(0.12, at.distanceTo(this.eye) * (kind === 'next' ? 0.02 : 0.014))); if (p) g.mesh.rotation.y = rad(p.turn) }
    }
    const can = p ? new Set(sizes(p).map(([k]) => k)) : new Set<string>(), put = (x: number, y: number, z: number) => { const c = Math.cos(rad(p!.turn)), s = Math.sin(rad(p!.turn)); return new THREE.Vector3(p!.x + x * c + z * s, y, p!.z - x * s + z * c) }
    const cable = p?.k === 'cable', slope = p?.k === 'glass' ? p.h / p.l : 0, mid = p ? (p.k === 'roof' || p.k === 'check' || p.k === 'glass' ? p.y : p.y + p.h / 2) : 0
    const room = p ? Math.max(0.3, this.eye.distanceTo(new THREE.Vector3(p.x, mid, p.z)) * 0.04) : 0, clear = (n: number) => n / 2 + Math.max(0, room - n / 2) // handles of a small piece stand off it, leaving it free to be dragged
    for (const s of [1, -1]) {
      show('w', s, p && can.has('w') ? put(s * clear(p.w), mid + (p.k === 'check' ? 1.2 : 0), 0) : null)
      show('l', s, p && can.has('l') && !cable ? put(0, mid - (slope * s * p.l) / 2, -s * clear(p.l)) : null)
    }
    show('end', 1, cable ? put(0, p!.y - p!.h, -p!.l) : null)
    show('h', 1, p && can.has('h') && p.k !== 'glass' ? cable ? put(0, p.y - p.h + Math.max(1, this.eye.distanceTo(put(0, p.y - p.h, -p.l)) * 0.05), -p.l) : put(0, p.y + p.h / 2 + clear(p.h), 0) : null)
    const all = this.sel(), [a] = all, base = start ? this.plan.start : a, above = base ? (start ? base.y + 1.2 : topOf(a)) : 0
    show('lift', 1, base ? new THREE.Vector3(base.x, above + Math.max(1.2, this.eye.distanceTo(new THREE.Vector3(base.x, above, base.z)) * 0.1), base.z) : null)
    for (const q of all) { // a box round everything picked
      const c = Math.cos(rad(q.turn)), s = Math.sin(rad(q.turn)), hw = (q.k === 'cable' ? 0.6 : q.w) / 2 + 0.05, len = q.k === 'check' ? (q.l ? q.w : 0.3) : q.l, hl = len / 2 + 0.05, m = q.k === 'cable' ? -hl : 0
      const y1 = topOf(q) + 0.05, y0 = q.k === 'roof' ? q.y - 3 : q.k === 'glass' || q.k === 'cable' ? q.y - 0.3 : q.y, fall = q.k === 'glass' ? q.h / 2 : 0
      const at = (x: number, y: number, z: number) => { const lz = z * hl + m, drop = q.k === 'cable' ? (z < 0 ? -q.h : 0) : fall * z; return [q.x + x * hw * c + lz * s, y + drop, q.z - x * hw * s + lz * c] }
      for (const y of [y0, y1]) for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) pts.push(...at(x0, y, z0), ...at(x1, y, z1))
      for (const x of [-1, 1]) for (const z of [-1, 1]) pts.push(...at(x, y0, z), ...at(x, y1, z))
    }
    const lay = (o: THREE.LineSegments, all: number[], tint?: number[]) => { o.geometry.dispose(); o.geometry = new THREE.BufferGeometry(); o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); if (tint) o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)) }
    lay(this.guide, this.lines.flatMap((l) => [...l.a, ...l.b]))
    const roof = this.hand ? this.ghosts.find((q) => q.k === 'roof') : p?.k === 'roof' ? p : null; this.near = roof ? gaps(roof, this.plan.pieces) : []
    lay(this.span, this.near.flatMap((g) => [...g.line.a, ...g.line.b]), this.near.flatMap((g) => { const c = verdict(g.wide, this.climb(g)).ok ? [0.43, 1, 0.69] : [1, 0.45, 0.2]; return [...c, ...c] }))
    for (let k = 0; k < 4; k++) { // a plus off each free side of a roof: the next one goes there
      const open = p?.k === 'roof' && !this.drag && !this.near.some((g) => g.side === k && g.wide < NEXT + 4), off = p ? (k < 2 ? p.w : p.l) / 2 + room * 2 + 0.8 : 0, d = k % 2 ? -off : off
      show('next', k, open ? put(k < 2 ? d : 0, p!.y, k < 2 ? 0 : d) : null)
    }
    this.outline.geometry.dispose(); this.outline.geometry = new THREE.BufferGeometry(); this.outline.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.view.style.cursor = this.drag || this.pan ? 'grabbing' : this.keys.has('Space') ? 'grab' : this.hand ? 'crosshair' : this.over && (this.cast(), this.grab()) ? 'grab' : ''
  }
}
