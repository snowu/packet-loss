import './style.css'
import * as THREE from 'three'
import { Sound } from './audio'
import { Controls } from './input'
import { Bot } from './sim/bot'
import { DT } from './sim/config'
import { course, yard } from './sim/levels'
import { offline } from './offline'
import type { Input } from './sim/player'
import { Run } from './sim/run'
import { Body, Eye } from './view/body'
import { Scene, RED } from './view/scene'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const time = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

// ---- what is remembered between visits ----
const KEY = 'no-carrier' // the prototype's name; kept so times set on it still load
interface Save { best: number; splits: number[]; ghost: number[]; course: string; sens: number; fov: number; motion: number; volume: number; invert: boolean; music: boolean; hints: Record<string, number> }
const COURSE = 'one' // change this when the course changes, so old times and ghosts retire
const save: Save = { best: 0, splits: [], ghost: [], course: COURSE, sens: 1, fov: 76, motion: 1, volume: 0.8, invert: false, music: true, hints: {} }
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')) } catch { /* private window */ }
if (save.course !== COURSE) { save.best = 0; save.splits = []; save.ghost = []; save.course = COURSE }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* private window */ } }

// ---- the stage ----
const canvas = $<HTMLCanvasElement>('#view')
const touch = matchMedia('(pointer: coarse)').matches
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFShadowMap
gl.toneMapping = THREE.NeutralToneMapping
gl.toneMappingExposure = 0.92
const cam = new THREE.PerspectiveCamera(save.fov, 1, 0.04, 1400)
const stage = new Scene(touch ? 1536 : 2048), body = new Body(), eye = new Eye(), sound = new Sound()
cam.add(body.arms); stage.scene.add(cam, body.legs)
let ratio = Math.min(devicePixelRatio, touch ? 1.75 : 2)
const size = () => {
  gl.setPixelRatio(ratio); gl.setSize(innerWidth, innerHeight, false)
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix()
}
addEventListener('resize', size); size()

// ---- the best run, as a figure to chase ----
const ghost = new THREE.Group()
{
  const m = new THREE.MeshLambertMaterial({ color: RED, transparent: true, opacity: 0.42, depthWrite: false })
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.62, 6, 14), m); b.position.y = 1.12
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), m); h.position.y = 1.72
  const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.6, 6, 12), m); l.position.y = 0.42
  ghost.add(b, h, l); ghost.visible = false; stage.scene.add(ghost)
}
const GHOST = 0.1 // seconds between points
let trail: number[] = []

// ---- play ----
type State = 'title' | 'play' | 'pause' | 'over'
let state: State = 'title', place: 'course' | 'yard' = 'course'
let run = new Run(course(), true), bot: Bot | null = new Bot(run.world)
stage.load(run.world)
const input = new Controls(canvas, $('#touch'))
const feet = new THREE.Vector3()
let left = 0, fade = 0, falling = 0, splitText = '', splitGood = true, splitT = 0, hintT = 0
const applySettings = () => { input.sens = save.sens; input.invert = save.invert; sound.setVolume(save.volume); sound.score = save.music }
applySettings()

const card = $('#card'), hud = $('#hud'), hint = $('#hint')
const KEYS: [string, string, string][] = [
  ['Move', 'W A S D', 'Left thumb'], ['Look', 'Mouse', 'Right thumb'], ['Jump, vault, climb', 'Space', 'Jump'],
  ['Slide, roll', 'Shift', 'Slide'], ['Turn round', 'Q', 'Turn'], ['Back to last checkpoint', 'F', ''], ['Restart', 'R', ''],
]
const settings = () => `<details><summary>Settings</summary><div>
  <label for="s-sens">Look speed<input id="s-sens" type="range" min="0.2" max="3" step="0.05" value="${save.sens}"></label>
  <label for="s-fov">Field of view<input id="s-fov" type="range" min="60" max="95" step="1" value="${save.fov}"></label>
  <label for="s-motion">Camera movement<input id="s-motion" type="range" min="0" max="1" step="0.1" value="${save.motion}"></label>
  <label for="s-volume">Volume<input id="s-volume" type="range" min="0" max="1" step="0.05" value="${save.volume}"></label>
  <label for="s-music">Music<input id="s-music" type="checkbox" ${save.music ? 'checked' : ''}></label>
  <label for="s-invert">Invert look<input id="s-invert" type="checkbox" ${save.invert ? 'checked' : ''}></label></div></details>`
const controls = () => `<dl>${KEYS.filter((k) => !touch || k[2]).map((k) => `<dt>${touch ? k[2] : k[1]}</dt><dd>${k[0]}</dd>`).join('')}</dl>`

function show(s: State) {
  state = s
  input.playing = s === 'play'
  document.body.classList.toggle('playing', s === 'play')
  document.body.classList.toggle('touching', touch)
  hud.hidden = s !== 'play'; $('#touch').hidden = !(touch && s === 'play')
  $('#clock').hidden = !run.timed
  if (s !== 'play') { input.unlock(); hint.classList.remove('on') }
  if (s === 'play') card.innerHTML = ''
  if (s === 'title') card.innerHTML = `<section><h1>Packet Loss</h1><p>You carry what the network can’t. Run the roofs, follow the red, and don’t slow down.</p>
    <div class="go"><button type="button" data-go="course">Run <small>${save.best ? `Best ${time(save.best)}` : 'One minute, if you’re good'}</small></button><button type="button" data-go="yard">Practice yard <small>No clock</small></button></div>${controls()}${settings()}</section>`
  if (s === 'pause') card.innerHTML = `<section><h2>Paused</h2><div class="go"><button type="button" data-go="on">Carry on</button><button type="button" data-go="again">Restart</button><button type="button" data-go="title">Menu</button></div>${controls()}${settings()}</section>`
}

card.addEventListener('click', (e) => {
  const go = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go
  if (!go) return
  sound.start()
  if (go === 'title') { place = 'course'; begin(true); return }
  if (go === 'course' || go === 'yard') { place = go; begin(false) }
  if (go === 'again') begin(false)
  if (go === 'on') show('play')
  input.lock()
})
card.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement, k = t.id.slice(2) as 'sens' | 'fov' | 'motion' | 'volume' | 'music' | 'invert'
  ;(save as unknown as Record<string, number | boolean>)[k] = t.type === 'checkbox' ? t.checked : +t.value
  applySettings(); keep()
})

function begin(demo: boolean) {
  const yardNow = !run.timed
  if ((place === 'yard') !== yardNow) { run = new Run(place === 'yard' ? yard() : course(), place === 'course'); stage.load(run.world) } else run.restart()
  bot = demo ? new Bot(run.world) : null
  trail = []; left = 0; falling = 0; fade = 1; splitT = 0
  run.player.pitch = -0.04
  input.release(); input.dx = input.dy = 0
  show(demo ? 'title' : 'play')
}
input.onPause = () => { if (state === 'play') show('pause') }
input.onRestart = () => begin(false)
input.onBack = () => { if (!run.done) { run.respawn(); fade = 0.8; falling = 0 } }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); sound.pause(document.hidden) })

function finish() {
  const t = run.time, old = save.best, best = !old || t < old
  const rows = run.splits.map((s, i) => {
    const d = save.splits[i] ? s - save.splits[i] : 0
    return `<tr><td>${run.world.gates[i + 1].name}</td><td>${time(s)}</td><td>${d ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2) : ''}</td></tr>`
  }).join('')
  if (best) { save.best = t; save.splits = [...run.splits]; save.ghost = trail.map((n) => Math.round(n * 100) / 100); keep() }
  sound.gate(true)
  show('over')
  card.innerHTML = `<section><h2>${time(t)}</h2><p>${best ? (old ? `New best, by ${(old - t).toFixed(2)} seconds.` : 'Your first time across. Now chase it.') : `${(t - old).toFixed(2)} seconds off your best.`} Top speed ${Math.round(run.tops * 3.6)} km/h, ${run.falls === 0 ? 'no falls' : run.falls === 1 ? 'one fall' : `${run.falls} falls`}.</p>
    <table>${rows}</table><div class="go"><button type="button" data-go="again">Run it again</button><button type="button" data-go="yard">Practice yard</button><button type="button" data-go="title">Menu</button></div></section>`
}

// ---- a word of help the first few times each thing comes up ----
const HINTS: [number, string, string, string][] = [
  [6, 'vault', '<kbd>Space</kbd> as you reach it to vault clean', '<b>Jump</b> as you reach it to vault clean'],
  [30, 'jump', 'Hold <kbd>Space</kbd> at the edge for a full leap', 'Hold <b>Jump</b> at the edge for a full leap'],
  [44, 'slide', '<kbd>Shift</kbd> to slide under', '<b>Slide</b> to go under'],
  [60, 'wall', 'Jump at the red wall and keep running, then <kbd>Space</kbd> to kick off', 'Jump at the red wall and keep running, then <b>Jump</b> to kick off'],
  [90, 'pad', '<kbd>Space</kbd> on the red pad to spring up', '<b>Jump</b> on the red pad to spring up'],
  [118, 'zip', 'Jump at a red cable to ride it', 'Jump at a red cable to ride it'],
]
function hints() {
  if (run.timed && run.gate < 2) {
    const d = run.gate === 1 && run.player.pos.y > 1 ? 118 : -run.player.pos.z
    for (const [at, id, key, thumb] of HINTS) if (d > at && d < at + 9 && (save.hints[id] ?? 0) < 3 && !said.has(id)) say(id, touch ? thumb : key)
  }
  if (run.player.mode === 'air' && run.player.vel.y < -7 && run.gate >= 3 && (save.hints.roll ?? 0) < 3 && !said.has('roll')) say('roll', touch ? 'Big drop: <b>Slide</b> just before you land to roll' : 'Big drop: <kbd>Shift</kbd> just before you land to roll')
}
const said = new Set<string>()
function say(id: string, html: string) { said.add(id); save.hints[id] = (save.hints[id] ?? 0) + 1; keep(); hint.innerHTML = html; hint.classList.add('on'); hintT = 2.6 }

// ---- the loop ----
let last = performance.now(), clock = 0, slow = 0, frames = 0, shown = ''
function frame(now: number) {
  requestAnimationFrame(frame)
  const real = (now - last) / 1000, dt = Math.min(0.05, real)
  last = now; clock += dt
  tune(real)
  input.frame(dt)
  const p = run.player, live = state === 'play' || state === 'title'
  if (state === 'play') {
    // looking is applied at once, every frame, never smoothed
    p.yaw += input.dx; p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch + input.dy))
  }
  input.dx = input.dy = 0
  if (live) {
    left += dt
    let i: Input | null = null
    while (left >= DT) {
      left -= DT
      if (bot) i = bot.step(p)
      else if (!i) i = input.take()
      else i.jumpHit = i.downHit = i.turnHit = false
      run.step(i)
      if (run.timed && !bot && run.going && !run.done && run.time >= (trail.length / 3) * GHOST) trail.push(p.pos.x, p.pos.y, p.pos.z)
      for (const e of p.events.splice(0)) {
        if (!bot) sound.play(e)
        if (e.type === 'land') eye.hit(Math.min(2.6, e.n * 0.17))
        if (e.type === 'hard') eye.hit(6.5)
        if (e.type === 'jump' || e.type === 'pad' || e.type === 'walljump') eye.hit(0.5)
        if (e.type === 'vault') eye.hit(0.9)
      }
      if (run.passed !== null && !bot) {
        if (run.done) { finish(); break }
        const old = save.splits[run.passed - 1], t = run.splits[run.passed - 1]
        splitGood = !old || t <= old; splitText = old ? (t > old ? '+' : '−') + Math.abs(t - old).toFixed(2) : time(t); splitT = 2.2
        sound.gate(false)
      }
      if (run.fell && !falling) falling = 0.28
    }
    if (falling) { // white out, then back at the last gate
      falling -= dt; fade = Math.min(1, fade + dt * 5)
      if (falling <= 0) { falling = 0; run.respawn(); left = 0; fade = 1; bot?.resume(p.pos.x, p.pos.z) }
    } else fade = Math.max(0, fade - dt * 3.2)
    if (bot && run.done && run.player.speed < 0.5) begin(true)
  }
  draw(state === 'pause' || state === 'over' ? 0 : dt)
}

function draw(dt: number) {
  const p = run.player, k = left / DT
  feet.set(p.prev.x + (p.pos.x - p.prev.x) * k, p.prev.y + (p.pos.y - p.prev.y) * k, p.prev.z + (p.pos.z - p.prev.z) * k)
  if (dt) {
    eye.update(p, dt, cam, feet, save)
    body.update(p, dt, cam, feet, eye.phase)
  }
  stage.update(clock, cam.position)
  const g = save.ghost, at = run.time / GHOST, n = Math.floor(at)
  ghost.visible = state === 'play' && run.timed && run.going && (n + 2) * 3 <= g.length
  if (ghost.visible) {
    const f = at - n, a = n * 3
    ghost.position.set(g[a] + (g[a + 3] - g[a]) * f, g[a + 1] + (g[a + 4] - g[a + 1]) * f, g[a + 2] + (g[a + 5] - g[a + 2]) * f)
    ghost.visible = ghost.position.distanceToSquared(cam.position) > 2.2
  }
  if (state === 'play') {
    hints()
    if (hintT > 0 && (hintT -= dt) <= 0) hint.classList.remove('on')
    splitT -= dt
    const text = time(run.time) + (splitT > 0 ? splitText : '')
    if (text !== shown) {
      shown = text
      $('#clock b').textContent = time(run.time)
      const s = $('#clock span'); s.textContent = splitT > 0 ? splitText : ''; s.className = splitGood ? 'good' : 'bad'
    }
    $('#speed b').textContent = `${Math.round(p.speed * 3.6)} km/h`
    $('#speed i').style.transform = `scaleX(${Math.min(1, p.speed / 14.5).toFixed(3)})`
  }
  $('#rush').style.opacity = String(Math.max(0, Math.min(0.8, (Math.hypot(p.speed, p.vel.y * 0.6) - 9) / 9)) * save.motion)
  $('#fade').style.opacity = String(fade)
  if (dt && !bot) sound.update(p, dt, eye.phase)
  gl.render(stage.scene, cam)
}

/** Drop resolution before dropping frames. */
function tune(real: number) {
  if (real > 0.25 || document.hidden) return
  frames++; slow += real
  if (frames < 90) return
  const avg = slow / frames; frames = slow = 0
  if (avg > 1 / 50 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.85); size() }
}

offline(() => state === 'title')
show('title')
run.player.pitch = -0.04
requestAnimationFrame(frame)

// for the screenshot script
Object.assign(window, { nc: { get run() { return run }, begin, save, place: (p: 'course' | 'yard') => { place = p }, useBot() { bot = new Bot(run.world) }, draw, cam, step(n: number) { for (let i = 0; i < n; i++) { if (bot) run.step(bot.step(run.player)); eye.update(run.player, DT, cam, feet.copy(run.player.pos as THREE.Vector3), save); body.update(run.player, DT, cam, feet, eye.phase); run.player.events.length = 0 } }, stop() { state = 'pause' } } })
