// The course builder. Fly about, put pieces down, pull them into shape, and drop in to try them.
import * as THREE from 'three'
import { around, called, clean, compile, MOST, write, type Piece, type Plan, type Spot } from '../sim/plan'
import type { World } from '../sim/world'
import type { Plain } from '../view/plain'
import { ITEMS, sizes, title, topOf, type Item } from './kit'

interface Grip { mesh: THREE.Mesh; kind: 'w' | 'l' | 'h' | 'lift' | 'end'; sign: number }
type Drag = { how: 'move'; from: THREE.Vector3; y: number; was: Map<number, Piece>; start: Spot } | { how: 'pull'; grip: Grip; axis: THREE.Vector3; origin: THREE.Vector3; t0: number; was: Piece; spot: Spot; many: Map<number, Piece> }

const UP = new THREE.Vector3(0, 1, 0), rad = (d: number) => (d * Math.PI) / 180
const START = -1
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
  private item: Item | null = null
  private ghost: Piece | null = null
  private turn = 0
  private level = 0 // the height new things go down at, out in the open
  private base = 0 // what the piece in hand would stand on
  private yaw = 0
  private pitch = -0.5
  private eye = new THREE.Vector3(14, 12, 16)
  private keys = new Set<string>()
  private mouse = new THREE.Vector2()
  private over = false
  private look = false
  private drag: Drag | null = null
  private undo: string[] = []
  private redo: string[] = []
  private last = ''
  private grips: Grip[] = []
  private tools = new THREE.Group()
  private outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd23d, depthTest: false, transparent: true }))
  private path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6dffb0 }))
  private ray = new THREE.Raycaster()
  private saidT = 0
  private fine = false
  private dirty = false

  constructor(private cam: THREE.PerspectiveCamera, private view: HTMLElement, scene: THREE.Scene, private plain: Plain) {
    this.root = document.querySelector('#edit')!
    this.outline.renderOrder = 6; this.outline.frustumCulled = this.path.frustumCulled = false
    scene.add(this.tools, this.outline, this.path)
    const cube = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(0.6, 1.5, 12)
    const mat = (color: number) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })
    const blue = mat(0x2fe9f5), gold = mat(0xffd23d)
    for (const [kind, sign] of [['w', 1], ['w', -1], ['l', 1], ['l', -1], ['h', 1], ['end', 1], ['lift', 1]] as const) {
      const mesh = new THREE.Mesh(kind === 'lift' ? cone : cube, kind === 'lift' ? gold : blue); mesh.renderOrder = 7
      this.grips.push({ mesh, kind, sign }); this.tools.add(mesh)
    }
    this.off()
    addEventListener('keydown', (e) => this.key(e))
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.key === 'Alt') this.fine = false })
    addEventListener('blur', () => { this.keys.clear(); this.look = false; this.fine = false })
    view.addEventListener('pointerdown', (e) => this.down(e))
    view.addEventListener('pointermove', (e) => this.move(e))
    view.addEventListener('pointerleave', () => { this.over = false })
    addEventListener('pointerup', (e) => this.up(e))
    view.addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.eye.addScaledVector(this.aim(), -Math.sign(e.deltaY) * Math.min(6, 1 + Math.abs(e.deltaY) * 0.02)) }, { passive: false })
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
    this.active = true; this.keys.clear(); this.drag = null; this.look = false; this.root.hidden = false; this.tools.visible = this.outline.visible = this.path.visible = true
    if (at) { this.yaw = at.yaw; this.pitch = -0.35; this.eye.set(at.x + Math.sin(at.yaw) * 6, at.y + 5, at.z + Math.cos(at.yaw) * 6) }
    this.path.geometry.dispose(); this.path.geometry = new THREE.BufferGeometry(); this.path.geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.trail, 3))
    this.rebuild(); this.bars()
  }
  off() { this.active = false; this.root.hidden = true; this.tools.visible = this.outline.visible = this.path.visible = false; this.view.style.cursor = '' }

  // ---- the course ----
  private rebuild() {
    const c = compile(this.plan); this.world = c.world
    const g = this.ghost && this.item ? { ...this.plan, pieces: [...this.plan.pieces, this.ghost] } : null
    const d = g ? compile(g) : c
    this.plain.show(g ?? this.plan, d.world, d.owner, true)
    this.dirty = false
  }

  /** A change is done: remember how it was, save, and show it. */
  private commit() {
    this.plan.pieces = this.plan.pieces.map(clean)
    const now = write(this.plan)
    if (now !== this.last) { const moved = shape(now) !== shape(this.last); this.undo.push(this.last); if (this.undo.length > 200) this.undo.shift(); this.redo = []; this.last = now; this.onSave(this.plan, moved) }
    this.rebuild(); this.bars()
  }
  private back(from: string[], to: string[]) {
    const s = from.pop(); if (!s) return
    const moved = shape(s) !== shape(this.last)
    to.push(this.last); this.last = s
    const o = JSON.parse(s) as { name: string; start: number[]; pieces: [Piece['k'], ...number[]][] }
    this.plan.name = o.name; [this.plan.start.x, this.plan.start.y, this.plan.start.z, this.plan.start.turn] = o.start
    this.plan.pieces = o.pieces.map(([k, x, y, z, turn, w, l, h]) => ({ k, x, y, z, turn, w, l, h }))
    this.picked.clear(); this.onSave(this.plan, moved); this.rebuild(); this.bars()
  }

  private get one(): Piece | null { const [i] = this.picked; return this.picked.size === 1 && i !== START ? this.plan.pieces[i] : null }
  private sel(): Piece[] { return [...this.picked].filter((i) => i !== START).map((i) => this.plan.pieces[i]) }
  private snap(n: number) { const s = this.fine ? 0.1 : 0.5; return Math.round(n / s) * s }

  // ---- hands ----
  private aim() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }
  private cast() { this.ray.setFromCamera(this.mouse, this.cam); return this.ray.ray }
  private point(e: PointerEvent) { this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); this.over = true; this.fine = e.altKey }

  private down(e: PointerEvent) {
    if (!this.active) return
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.point(e); try { this.view.setPointerCapture(e.pointerId) } catch { /* gone already */ }
    if (e.button === 2 || e.button === 1) { this.look = true; return }
    if (e.button) return
    if (this.item && this.ghost) {
      if (this.plan.pieces.length >= MOST) return this.say(`${MOST} pieces is the most a course can have`)
      this.plan.pieces.push(this.ghost); this.level = this.base
      this.picked = new Set([this.plan.pieces.length - 1]); this.ghost = null
      if (!e.shiftKey) this.item = null
      this.commit(); return
    }
    const ray = this.cast(), g = this.grab()
    if (g) {
      const p = this.one, axis = new THREE.Vector3(), y = rad(p?.turn ?? 0)
      if (g.kind === 'w') axis.set(Math.cos(y), 0, -Math.sin(y)).multiplyScalar(g.sign); else if (g.kind === 'l') axis.set(-Math.sin(y), 0, -Math.cos(y)).multiplyScalar(g.sign); else axis.copy(UP)
      const origin = g.mesh.position.clone()
      this.drag = { how: 'pull', grip: g, axis, origin, t0: this.along(ray, origin, axis), was: { ...(p ?? this.plan.pieces[0]) }, spot: { ...this.plan.start }, many: this.copies() }
      return
    }
    const hit = this.plain.pick(ray)
    if (!hit) { if (!e.shiftKey) this.picked.clear(); this.bars(); return }
    if (e.shiftKey) { if (this.picked.has(hit.piece)) this.picked.delete(hit.piece); else this.picked.add(hit.piece) } else if (!this.picked.has(hit.piece)) this.picked = new Set([hit.piece])
    if (this.picked.has(hit.piece)) this.drag = { how: 'move', from: hit.at, y: hit.at.y, was: this.copies(), start: { ...this.plan.start } }
    this.bars()
  }
  private copies() { return new Map([...this.picked].filter((i) => i !== START).map((i) => [i, { ...this.plan.pieces[i] }])) }

  private move(e: PointerEvent) {
    if (!this.active) return
    this.point(e)
    if (this.look) { this.yaw -= e.movementX * 0.0032; this.pitch = Math.max(-1.55, Math.min(1.4, this.pitch - e.movementY * 0.0032)); return }
    const d = this.drag
    if (!d) return
    const ray = this.cast()
    if (d.how === 'move') {
      const at = this.flat(ray, d.y); if (!at) return
      const [first] = d.was.values(), a = first ?? d.start, dx = this.snap(a.x + at.x - d.from.x) - a.x, dz = this.snap(a.z + at.z - d.from.z) - a.z
      for (const [i, p] of d.was) { this.plan.pieces[i].x = p.x + dx; this.plan.pieces[i].z = p.z + dz }
      if (this.picked.has(START)) { this.plan.start.x = d.start.x + dx; this.plan.start.z = d.start.z + dz }
    } else this.pull(d, ray)
    this.dirty = true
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
    const least = p.k === 'check' ? 2 : 0.2, now = Math.max(least, this.snap(w[kind] + t)), by = (now - w[kind]) / 2 // the other side stays put
    p[kind] = now; p.x = w.x + d.axis.x * by; p.z = w.z + d.axis.z * by
    if (p.k === 'glass' && kind === 'l') { const k = w.h / w.l; p.h = k * now; p.y = w.y - k * by * sign }
  }

  private up(e: PointerEvent) {
    if (!this.active) return
    if (e.button === 2 || e.button === 1) this.look = false
    if (this.drag && !e.button) { this.drag = null; this.commit() }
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
    if (mod) {
      if (c === 'KeyZ') { e.preventDefault(); if (e.shiftKey) this.back(this.redo, this.undo); else this.back(this.undo, this.redo) }
      if (c === 'KeyY') { e.preventDefault(); this.back(this.redo, this.undo) }
      if (c === 'KeyD') { e.preventDefault(); this.twice() }
      return
    }
    if (/^(Arrow|Page|Space|Tab)/.test(c) && c !== 'Tab') e.preventDefault()
    if (!e.repeat) this.keys.add(c)
    if (c === 'KeyT' && !e.repeat) return this.test()
    if (c === 'Enter' && !(e.target instanceof HTMLButtonElement)) return this.onTest(null)
    if (c === 'Escape') { if (this.item) { this.item = this.ghost = null; this.rebuild() } else this.picked.clear(); this.bars() }
    if (c === 'Delete' || c === 'Backspace') this.remove()
    if (c === 'KeyR') this.spin((e.shiftKey ? -1 : 1) * (e.altKey ? 5 : 15))
    if (c === 'KeyF') this.focus()
    const digit = /^Digit(\d)$/.exec(c)
    if (digit) this.choose((+digit[1] + 9) % 10)
    const step = e.altKey ? 0.1 : 0.5, y = Math.round(this.yaw / (Math.PI / 2)) * Math.PI / 2, f = c === 'ArrowUp' ? 1 : c === 'ArrowDown' ? -1 : 0, r = c === 'ArrowRight' ? 1 : c === 'ArrowLeft' ? -1 : 0, u = c === 'PageUp' ? 1 : c === 'PageDown' ? -1 : 0
    if (f || r) this.shift((-Math.sin(y) * f + Math.cos(y) * r) * step, 0, (-Math.cos(y) * f - Math.sin(y) * r) * step)
    if (u) { if (this.item) { this.level += u * step; this.say(`Height ${num(this.level)} m`) } else this.shift(0, u * step, 0) }
  }

  private shift(x: number, y: number, z: number) {
    if (!this.picked.size) return
    for (const p of [...this.sel(), ...(this.picked.has(START) ? [this.plan.start] : [])]) { p.x += x; p.y += y; p.z += z }
    this.commit()
  }
  private spin(by: number) {
    if (this.item) { this.turn = around(this.turn + by); return }
    const all: (Piece | Spot)[] = [...this.sel(), ...(this.picked.has(START) ? [this.plan.start] : [])]
    if (!all.length) return
    const x = all.reduce((a, p) => a + p.x, 0) / all.length, z = all.reduce((a, p) => a + p.z, 0) / all.length, c = Math.cos(rad(by)), s = Math.sin(rad(by))
    for (const p of all) { const dx = p.x - x, dz = p.z - z; p.x = x + dx * c + dz * s; p.z = z - dx * s + dz * c; p.turn = around(p.turn + by) }
    this.turn = all[0].turn; this.commit()
  }
  private remove() {
    if (this.picked.has(START) && this.picked.size === 1) return this.say('A course needs a start')
    this.plan.pieces = this.plan.pieces.filter((_, i) => !this.picked.has(i)); this.picked.clear(); this.commit()
  }
  private twice() {
    const all = this.sel(); if (!all.length) return
    if (this.plan.pieces.length + all.length > MOST) return this.say(`${MOST} pieces is the most a course can have`)
    const n = this.plan.pieces.length, y = rad(all[0].turn)
    this.plan.pieces.push(...all.map((p) => ({ ...p, x: p.x - Math.sin(y) * 2, z: p.z - Math.cos(y) * 2 })))
    this.picked = new Set(all.map((_, i) => n + i)); this.commit()
  }
  private choose(i: number) {
    const it = ITEMS[i]; if (!it) return
    this.item = this.item === it ? null : it; this.ghost = null; this.picked.clear()
    if (this.item) { const near = Math.round(((this.yaw * 180) / Math.PI - this.turn) / 90) * 90; this.turn = around(this.turn + near) } // lined up with what came before, facing away from you
    this.rebuild(); this.bars()
  }
  private focus() {
    const all: Spot[] = this.picked.size ? [...this.sel(), ...(this.picked.has(START) ? [this.plan.start] : [])] : [this.plan.start], p = all[0]
    this.eye.set(p.x, p.y, p.z).addScaledVector(this.aim(), -22)
  }
  /** Drop in on whatever is under the mouse, or in the middle of the view. */
  private test() {
    for (const m of this.over ? [this.mouse, new THREE.Vector2()] : [new THREE.Vector2()]) {
      this.ray.setFromCamera(m, this.cam)
      const hit = this.plain.pick(this.ray.ray, true)
      if (hit?.up) return this.onTest({ x: hit.at.x, y: hit.at.y + 0.02, z: hit.at.z, turn: (this.yaw * 180) / Math.PI })
    }
    this.say('Point at something to stand on, then press T')
  }

  // ---- the panels ----
  private click(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return
    const d = b.dataset
    if (d.item) this.choose(+d.item)
    if (d.do === 'undo') this.back(this.undo, this.redo)
    if (d.do === 'redo') this.back(this.redo, this.undo)
    if (d.do === 'play') this.onTest(null)
    if (d.do === 'quit') this.onQuit()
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
    const tools = `${ITEMS.map((it, i) => `<button type="button" data-item="${i}" aria-pressed="${this.item === it}"><b>${it.name}</b><small>${it.note}</small>${i < 10 ? `<i>${(i + 1) % 10}</i>` : ''}</button>`).join('')}`
    const top = `<button type="button" data-do="quit">Done</button><input name="name" value="${esc(this.plan.name)}" maxlength="40" aria-label="Name of the course"><button type="button" data-do="undo" >Undo</button><button type="button" data-do="redo" >Redo</button><button type="button" data-do="copy">Copy as text</button><button type="button" data-do="play">Play from the start</button>`
    let side = ''
    if (this.picked.size > 1) side = `<h3>${this.picked.size} pieces</h3><p>Drag to move them together. <kbd>R</kbd> turns them round their middle.</p>`
    else if (start) side = `<h3>Start</h3><div>${field('x', 'East', this.plan.start.x)}${field('y', 'Height', this.plan.start.y)}${field('z', 'South', this.plan.start.z)}${field('turn', 'Turn °', this.plan.start.turn, 5)}</div>`
    else if (p) {
      const nth = this.plan.pieces.filter((q) => q.k === 'check').indexOf(p) + 1
      side = `<h3>${title(p)}</h3><div>${sizes(p).map(([k, word]) => field(k, word, p[k])).join('')}${field('y', p.k === 'roof' ? 'Top at' : p.h && p.k !== 'glass' && p.k !== 'cable' ? 'Bottom at' : 'Height', p.y)}${field('x', 'East', p.x)}${field('z', 'South', p.z)}${field('turn', 'Turn °', p.turn, 5)}${nth ? field('order', 'Number', nth, 1) : ''}</div>
        ${nth ? `<button type="button" data-do="side">${p.l ? 'Make it a line to cross' : 'Make it a spot to land on'}</button>` : ''}`
    }
    if (side) side = `${side}${start ? '' : `<button type="button" data-do="twice">Copy <kbd>Ctrl D</kbd></button><button type="button" data-do="remove">Delete <kbd>Del</kbd></button>`}`
    const help = this.item ? `Click to put the ${this.item.name.toLowerCase()} down, with <kbd>Shift</kbd> to keep going. <kbd>R</kbd> turns it, <kbd>Page Up</kbd> <kbd>Page Down</kbd> sets the height, <kbd>Esc</kbd> stops`
      : this.picked.size ? 'Drag to move, pull a blue handle to stretch, the yellow one to lift. <kbd>R</kbd> turns, <kbd>Alt</kbd> for small steps, <kbd>Shift</kbd> click to pick more'
        : 'Right drag to look, <kbd>W A S D</kbd> to fly, <kbd>Q</kbd> <kbd>E</kbd> down and up, <kbd>Shift</kbd> faster. <kbd>T</kbd> drops you in where you point'
    if (!this.root.firstElementChild) this.root.innerHTML = '<header></header><nav aria-label="Pieces"></nav><aside></aside><footer></footer><output role="status" hidden></output>'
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

  // ---- every frame ----
  frame(dt: number) {
    const k = this.keys, on = (a: string) => (k.has(a) ? 1 : 0), v = (k.has('ShiftLeft') || k.has('ShiftRight') ? 60 : 20) * dt
    const f = on('KeyW') - on('KeyS'), r = on('KeyD') - on('KeyA'), u = on('KeyE') - on('KeyQ')
    this.eye.addScaledVector(this.aim(), f * v); this.eye.x += Math.cos(this.yaw) * r * v; this.eye.z -= Math.sin(this.yaw) * r * v; this.eye.y += u * v
    this.cam.position.copy(this.eye); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    if (this.cam.fov !== 65) { this.cam.fov = 65; this.cam.updateProjectionMatrix() }
    this.cam.updateMatrixWorld()
    if (this.item) this.hover()
    if (this.dirty) this.rebuild()
    this.handles()
    if (this.saidT > 0 && (this.saidT -= dt) <= 0) { const o = this.root.querySelector('output'); if (o) o.hidden = true }
  }

  /** The piece about to go down, under the mouse. */
  private hover() {
    const it = this.item!, ray = this.cast()
    if (!this.over || this.look) { if (this.ghost) { this.ghost = null; this.dirty = true } return }
    const hit = this.plain.pick(ray, true, new Set([this.plan.pieces.length])), on = hit?.up && it.k !== 'roof' ? hit.at : null
    const at = on ?? this.flat(ray, this.level) ?? ray.at(40, new THREE.Vector3()), base = this.base = on ? Math.round(on.y * 100) / 100 : this.level, y = base + (it.up ?? 0)
    const g = clean({ k: it.k, x: this.snap(at.x), y: it.k === 'glass' ? y - it.h / 2 : y, z: this.snap(at.z), turn: this.turn, w: it.w, l: it.l, h: it.h })
    if (JSON.stringify(g) !== JSON.stringify(this.ghost)) { this.ghost = g; this.dirty = true }
  }

  private handles() {
    const p = this.one, start = this.picked.has(START) && this.picked.size === 1, pts: number[] = []
    const show = (kind: Grip['kind'], sign: number, at: THREE.Vector3 | null) => {
      const g = this.grips.find((o) => o.kind === kind && o.sign === sign)!; g.mesh.visible = !!at && !this.item
      if (at) { g.mesh.position.copy(at); g.mesh.scale.setScalar(Math.max(0.12, at.distanceTo(this.eye) * 0.014)); if (p) g.mesh.rotation.y = rad(p.turn) }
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
    this.outline.geometry.dispose(); this.outline.geometry = new THREE.BufferGeometry(); this.outline.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.view.style.cursor = this.drag ? 'grabbing' : this.item ? 'crosshair' : this.over && (this.cast(), this.grab()) ? 'grab' : ''
  }
}
