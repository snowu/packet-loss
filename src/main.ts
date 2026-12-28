import './style.css'
import * as THREE from 'three'
import { beats, BOARDS, FAR, FREE, night, PLACES, slot as boardOf, tidy, type Row, type Standing } from './boards'
import { googleButton, mailCode, newToken, send, standing, useCode, useGoogle, type Runner } from './online'
import { Sound } from './audio'
import { Controls } from './input'
import { Bot } from './sim/bot'
import { Guide } from './sim/guide'
import { DT, NIGHTS } from './sim/config'
import { Chase } from './sim/endless'
import { QUARTERS, Roam } from './sim/city'
import { Heist, TERMS } from './sim/heist'
import { buy, has, next, UPGRADES, type Owned } from './sim/kit'
import { course, spire, stack, yard } from './sim/levels'
import { down } from './sim/down'
import { needle } from './sim/needle'
import { relay } from './sim/relay'
import { beacon } from './sim/beacon'
import { deadair } from './sim/deadair'
import { spiral } from './sim/spiral'
import { works } from './sim/works'
import { medal, MEDALS } from './sim/medals'
import { Editor } from './edit/editor'
import { Shelf } from './edit/shelf'
import { Releases } from './offline'
import type { Input } from './sim/player'
import { compile, plan, read, type Spot } from './sim/plan'
import { note, reading, type Doing } from './sim/act'
import { Run } from './sim/run'
import { Duel, record as rehearse, Rival, type Trail } from './sim/rival'
import { Body } from './view/body'
import { DroneView } from './view/drone'
import { Eye } from './view/eye'
import { environment } from './view/environment'
import { Figure } from './view/figure'
import { MOODS } from './view/mood'
import { MEDAL } from './sim/race'
import { RaceView } from './view/race'
import { PacketView } from './view/packets'
import { Plain } from './view/plain'
import { Post } from './view/post'
import { Scene } from './view/scene'
import { Swarm } from './view/swarm'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const time = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

// ---- what is remembered between visits ----
const KEY = 'no-carrier' // the prototype's name; kept so times set on it still load
/** Runner's instinct: what you can use turns red. */
type Sense = 'off' | 'stuck' | 'on'
interface Best { best: number; splits: number[]; ghost: number[]; /** what you were doing at each point; runs from before it was kept have none */ acts?: number[] }
/** Who runs with you on the courses. */
type Chased = 'best' | 'race' | 'show' | 'none'
interface Save { /** whether an email or Google account is tied to this browser, once the server has said */ signed?: boolean; /** what whoever signed out had put up from here: theirs, so it never goes up under another name */ left?: Record<string, number>; rival: Chased; /** whether the rival runs the city's races with you */ duel: boolean; records: Record<string, Best>; sens: number; fov: number; motion: number; volume: number; invert: boolean; music: boolean; flashes: boolean; guide: boolean; sense: Sense; hints: Record<string, number>; city: { packets: number; blocks: number; races?: number; gold?: number }; far: number; runs: number; heist: number; pay: number; kit: Owned; cleared: number; nights: number[]; /** on the leaderboards: your name, what proves it is yours, and what has been sent */ name: string; token: string; sent: Record<string, number> }
const COURSES = [ // easiest first
  { id: 'zero', name: 'The way down', make: down, mood: 'dusk', set: 'Easy' },
  { id: 'one', name: 'Rooftops', make: course, mood: 'storm', set: 'Easy' },
  { id: 'five', name: 'The works', make: works, mood: 'dark', set: 'Easy' },
  { id: 'two', name: 'The towers', make: spire, mood: 'dusk', set: 'Medium' },
  { id: 'three', name: 'The stack', make: stack, mood: 'acid', set: 'Medium' },
  { id: 'seven', name: 'The spiral', make: spiral, mood: 'dusk', set: 'Medium' },
  { id: 'eight', name: 'The beacon', make: beacon, mood: 'dark', set: 'Hard' },
  { id: 'six', name: 'The relay', make: relay, mood: 'storm', set: 'Hard' },
  { id: 'four', name: 'The needle', make: needle, mood: 'dark', set: 'Expert' }, // for experts: quick to throw you off, and quick to put you back
  { id: 'nine', name: 'Dead air', make: deadair, mood: 'storm', set: 'Impossible' },
]
const save: Save = { rival: 'best', duel: true, records: {}, sens: 1, fov: 76, motion: 1, volume: 0.8, invert: false, music: true, flashes: !matchMedia('(prefers-reduced-motion: reduce)').matches, guide: matchMedia('(pointer: coarse)').matches, sense: 'stuck', hints: {}, city: { packets: 0, blocks: 0 }, far: 0, runs: 0, heist: 0, pay: -1, kit: {}, cleared: -1, nights: [], name: '', token: '', sent: {} }
try {
  const { best: _b, splits: _s, ghost: _g, course: _, ...rest } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
  Object.assign(save, rest)
} catch { /* private window */ }
if (save.pay < 0) save.pay = save.heist // pay from before there was anything to buy: the best night's
if (save.cleared < 0) { save.cleared = save.heist >= 1400 ? 1 : 0; if (save.heist) save.nights = [save.heist] } // likewise: pay like that means a night seen through
const none: Best = { best: 0, splits: [], ghost: [] }
/** where you will miss a lot: a fall is over sooner, and red stays away longer */
const brutal = () => place === 'four' || place === 'nine'
const slot = (id: string) => (id === 'mine' ? `mine-${mine}` : boardOf(id))
const record = () => save.records[slot(place)] ?? none
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* private window */ } }

// ---- the stage ----
const canvas = $<HTMLCanvasElement>('#view')
const touch = matchMedia('(pointer: coarse)').matches
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
gl.debug.checkShaderErrors = import.meta.env.DEV // asking whether a shader is right means waiting for it
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFShadowMap
gl.toneMapping = THREE.NeutralToneMapping
gl.toneMappingExposure = 0.92
const cam = new THREE.PerspectiveCamera(save.fov, 1, 0.04, 1400)
const stage = new Scene(touch ? 1024 : 2048, touch ? 4 : 6, touch ? 700 : 1500), body = new Body(), eye = new Eye(), sound = new Sound()
cam.add(body.arms); stage.scene.add(cam, body.legs)
let ratio = Math.min(devicePixelRatio, touch ? 1.75 : 2)
const post = new Post(gl, touch)
const size = () => {
  gl.setPixelRatio(ratio); gl.setSize(innerWidth, innerHeight, false); post.size(canvas.width, canvas.height)
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix()
}
addEventListener('resize', size); size()

// ---- the best run, as a figure to chase ----
const figure = new Figure({ jacket: 0, trouser: 0, light: 0x1fdcff, ghost: true }), ghost = figure.group
ghost.visible = false; stage.scene.add(ghost)
const racer = new Figure({ jacket: 0xb98f12, trouser: 0x1b1c2a, light: 0xffb42a }) // lit gold, for that is the pace it keeps
racer.group.visible = false; stage.scene.add(racer.group)
let rival: Rival | null = null, duel: Duel | null = null
const trails = new Map<string, Trail>()
/** Bring the rival in, or send it home. On a course of your own there is nobody who knows the way. */
function rivals() {
  const on = !bot && run.timed && COURSES.some((c) => c.id === place) && (save.rival === 'race' || save.rival === 'show')
  if (on && !trails.has(place)) trails.set(place, rehearse(run.world))
  if (on || (run instanceof Roam && !bot && save.duel)) racer.make(); else if (!bot && run.timed && save.rival === 'best' && record().ghost.length) figure.make()
  body.light(); for (const f of [racer, figure]) if (f.group.children.length) post.warm(f.group, stage.scene, cam).catch(() => {}) // so it costs nothing the first time you see it
  racer.cut(); figure.cut()
  duel = null; rival = on ? new Rival(trails.get(place)!, save.rival === 'show', run) : null
}
const GHOST = 0.1 // seconds between points
let trail: number[] = [], acts: number[] = []

// ---- play ----
const releases = new Releases()
type State = 'title' | 'play' | 'pause' | 'over' | 'edit'
let state: State = 'title', place = 'one', built = 'one' // a course id, 'yard', 'hunt', 'free', 'heist', 'far' or 'mine'
let run = new Run(course(), true), bot: Bot | null = new Bot(run.world), guide = new Guide(run.world)
bot.led = true
const hunters: DroneView[] = []
let races: RaceView | null = null, packets: PacketView | null = null, swarm: Swarm | null = null
const shelf = new Shelf(), plain = new Plain()
stage.scene.add(plain.group)
let mine = '', trying = false // your own course being run, and whether it is only being tried from the editor
function build(mood: string) {
  const m = MOODS[mood]
  if (mood !== 'void') plain.clear()
  stage.load(run.world, m, mood === 'void'); gl.toneMappingExposure = m.exposure; post.strength = m.bloom
  const env = environment(gl, m)
  body.light(env)
  hunters.splice(0).forEach((h) => h.remove())
  for (let n = run instanceof Roam ? 3 : run.world.patrols.length; n > 0; n--) { const h = new DroneView(env); h.add(stage.scene); hunters.push(h) }
  packets?.remove(); packets = run.world.homes.length ? new PacketView(run.world) : null
  if (packets) stage.scene.add(packets.group)
  races?.remove(); races = run instanceof Roam ? new RaceView() : null
  if (races) stage.scene.add(races.group)
  aim = ''
  swarm?.remove(); swarm = run instanceof Chase ? new Swarm(env) : null
  if (swarm) stage.scene.add(swarm.group)
  document.body.dataset.mood = mood
}
stage.weather.flashes = save.flashes; stage.weather.onStrike = (far) => sound.thunder(far)
build('storm')
const input = new Controls(canvas, $('#touch'))
const feet = new THREE.Vector3(), vel = new THREE.Vector3()
let left = 0, fade = 0, falling = 0, splitText = '', splitGood = true, splitT = 0, hintT = 0
const applySettings = () => { input.sens = save.sens; input.invert = save.invert; sound.setVolume(save.volume); sound.score = save.music; stage.weather.flashes = save.flashes; if (save.sense !== 'stuck') help = 0; instinct() }
// falling at the same place again and again brings the red out, until you are past it
let trips = 0, help = 0, short = 0 // falls since the last checkpoint, seconds of help left, and endless runs in a row that ended early
const instinct = () => { stage.sense = save.sense === 'on' || save.sense === 'stuck' && help > 0 }
function tripped() {
  if (++trips < (brutal() ? 5 : 3) || save.sense !== 'stuck' || bot) return
  if (!help) tell('Red shows the way until you are past this. Runner’s instinct is in Settings')
  help = run.timed ? Infinity : 45; instinct()
}
function past() { trips = 0; if (run.timed) { help = 0; instinct() } }
applySettings()

const editor = new Editor(cam, canvas, stage.scene, plain)
const card = $('#card'), hud = $('#hud'), hint = $('#hint')
const KEYS: [string, string, string][] = [
  ['Move', 'W A S D', 'Left thumb'], ['Look', 'Mouse', 'Right thumb'], ['Jump, vault, climb', 'Space', 'Jump'],
  ['Slide, roll', 'Shift', 'Slide'], ['Legs up in the air', 'E', 'Hold Slide'], ['Turn round', 'Q', 'Turn'], ['Back to last checkpoint', 'F', ''], ['Restart', 'R', ''],
]
const settings = () => `<details><summary>Settings</summary><div>
  <label for="s-sens">Look speed<input id="s-sens" type="range" min="0.2" max="3" step="0.05" value="${save.sens}"></label>
  <label for="s-guide">Look ahead for me<input id="s-guide" type="checkbox" ${save.guide ? 'checked' : ''}></label>
  <label for="s-sense">Runner’s instinct: the way shows red<select id="s-sense">${([['stuck', 'When I’m stuck'], ['on', 'Always'], ['off', 'Never']] as const).map(([v, t]) => `<option value="${v}" ${save.sense === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label for="s-fov">Field of view<input id="s-fov" type="range" min="60" max="95" step="1" value="${save.fov}"></label>
  <label for="s-motion">Camera movement<input id="s-motion" type="range" min="0" max="1" step="0.1" value="${save.motion}"></label>
  <label for="s-volume">Volume<input id="s-volume" type="range" min="0" max="1" step="0.05" value="${save.volume}"></label>
  <label for="s-music">Music<input id="s-music" type="checkbox" ${save.music ? 'checked' : ''}></label>
  <label for="s-flashes">Flashing lights<input id="s-flashes" type="checkbox" ${save.flashes ? 'checked' : ''}></label>
  <label for="s-invert">Invert look<input id="s-invert" type="checkbox" ${save.invert ? 'checked' : ''}></label></div></details>`
const versus = () => `<label class="against" for="s-duel">Race against<select id="s-duel"><option value="1" ${save.duel ? 'selected' : ''}>The rival</option><option value="" ${save.duel ? '' : 'selected'}>Nobody</option></select></label>`
const against = () => `<label class="against" for="s-rival">Run against<select id="s-rival">${([['best', 'Your best run'], ['race', 'The rival'], ['show', 'The rival, showing the way'], ['none', 'Nobody']] as const).map(([v, t]) => `<option value="${v}" ${save.rival === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`
const controls = () => `<dl>${KEYS.filter((k) => !touch || k[2]).map((k) => `<dt>${touch ? k[2] : k[1]}</dt><dd>${k[0]}</dd>`).join('')}</dl>`

const creds = (n: number) => `¢${n.toLocaleString('en')}`
const metres = (n: number) => `${Math.floor(n).toLocaleString('en')} m`
const entry = (c: { id: string; name: string }) => {
  const b = save.records[slot(c.id)]?.best ?? 0, m = medal(c.id, b).name
  return `<button type="button" data-go="${c.id}">${c.name} <small>${b ? `${time(b)}${m ? `, ${m.toLowerCase()}` : ''}` : `${c.id === 'nine' ? 'Impossible, gold' : c.id === 'four' ? 'Expert, gold' : c.id === 'zero' ? 'Start here, gold' : 'Gold'} ${time(MEDALS[c.id][0])}`}</small></button>`
}

/** The way into the shop, and what there is to spend. */
const till = () => `<button type="button" data-go="shop">Upgrades <small>${UPGRADES.every((u) => !next(save.kit, u)) ? 'All yours' : `${creds(save.pay)} to spend`}</small></button>`
// ---- pages of the menu: each one draws itself, and remembers the one it was opened from ----
let here = () => show('title')
const back: (() => void)[] = []
function open(page: () => void) {
  const html = card.innerHTML, y = card.firstElementChild?.scrollTop ?? 0, from = here
  const again = state === 'over' && !back.length ? () => { card.innerHTML = html; const t = card.querySelector('[data-go=shop] small'); if (t) t.textContent = `${creds(save.pay)} to spend` } : from
  back.push(() => { here = from; again(); if (card.firstElementChild) card.firstElementChild.scrollTop = y })
  here = page; sound.start(); page()
}
const head = (title: string) => `<div class="head"><h2>${title}</h2><button type="button" data-go="back">Back</button></div>`
/** Every course of ours, by how hard it is. */
function courses() {
  card.innerHTML = `<section>${head('Courses')}${against()}${[...new Set(COURSES.map((c) => c.set))].map((t) => `<h3>${t}</h3><div class="go list">${COURSES.filter((c) => c.set === t).map((c) => {
    const b = save.records[slot(c.id)]?.best ?? 0, m = medal(c.id, b)
    return `<button type="button" data-go="${c.id}"><span>${c.name}</span><small>${b ? time(b) : c.id === 'zero' ? 'Start here' : 'New'}${m.next || !b ? `<em>${m.next && b ? m.next.name : 'Gold'} ${time(m.next && b ? m.next.time : MEDALS[c.id][0])}</em>` : ''}</small><i class="${m.name.toLowerCase()}" role="img" aria-label="${m.name || 'No medal yet'}"></i></button>` }).join('')}</div>`).join('')}</section>`
}
// ---- the leaderboards ----
const boardList = (): [string, [string, string][]][] => [['Courses', COURSES.map((c) => [boardOf(c.id), c.name])], ['Endless', [[FAR, 'Endless']]], ['Heist', NIGHTS.map((n, i) => [night(i), n.name])], ['Free run', [[FREE, 'Packets in one city']]]]
const written = (id: string, n: number) => (BOARDS[id].low ? time(n / 1000) : id === FAR ? metres(n) : id === FREE ? count(n) : creds(n))
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
/** Your best on every board. */
function bests() {
  const all: Record<string, number> = {}
  for (const c of COURSES) { const b = save.records[boardOf(c.id)]?.best; if (b) all[boardOf(c.id)] = Math.round(b * 1000) }
  if (save.far) all[FAR] = save.far
  if (save.city.packets) all[FREE] = save.city.packets
  save.nights.forEach((n, i) => { if (n) all[night(i)] = n })
  return all
}
/** Put up whatever is new, once you have a name; what cannot be sent now goes up another time. */
let sending: ReturnType<typeof send> | null = null
async function putUp(name = save.name) {
  while (sending) await sending
  const all = bests(), fresh = Object.fromEntries(Object.entries(all).filter(([id, n]) => save.sent[id] !== n && save.left?.[id] !== n))
  if (!name || (name === save.name && !Object.keys(fresh).length)) return 'ok'
  if (!save.token) save.token = newToken()
  sending = send(save.token, name, fresh)
  const r = await sending; sending = null
  if (r === 'ok') { save.name = name; save.sent = { ...save.sent, ...fresh }; keep() }
  return r
}
const nameForm = (go: string) => `<form class="name"><input name="name" aria-label="Your name" placeholder="Your name" value="${safe(save.name)}" maxlength="14" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button>${go}</button><small role="status"></small></form>`
/** An email or a Google account ties a name to a person instead of to a browser. Nobody has to. */
function signIn(s: Standing) {
  if ((!s.mail && !s.google) || s.linked) return ''
  return `<div class="link"><p><b>Sign in</b> to have your name and scores on every device.</p>
    ${s.google ? `<div class="google" data-client="${safe(s.google)}"></div><small role="status"></small>` : ''}${s.mail ? '<form class="name" data-step="email"><input name="email" type="email" aria-label="Your email" placeholder="Or your email" maxlength="120" autocomplete="email" enterkeyhint="send" required><button>Send code</button><small role="status"></small></form>' : ''}<a href="privacy.html" target="_blank" rel="noopener">What we keep</a></div>`
}
function google(box: HTMLElement) {
  const at = box.querySelector<HTMLElement>('.google'), note = at?.nextElementSibling as HTMLElement
  if (at) googleButton(at, at.dataset.client!, async (signed) => { note.textContent = ''; if (!save.token) save.token = newToken(); await joined(await useGoogle(save.token, signed), box, note) })
    .catch(() => { note.textContent = 'Google can’t be reached. Try again in a bit.' })
}
/** In the corner of the front page: that you can sign in, or who you are. */
const whoami = () => `<button type="button" class="who" data-go="boards">${save.signed ? `<small>Signed in</small><b>${safe(save.name) || 'Pick a name'}</b>` : '<b>Sign in</b><small>Optional. Keeps your scores on every device.</small>'}</button>`
function signed(is: boolean) {
  if (save.signed !== is) { save.signed = is; keep() }
  const at = card.querySelector('.who'); if (at) at.outerHTML = whoami()
}
/** Your times stay here; your name and what you put up stay with your account. */
async function signOut() {
  await putUp()
  save.left = { ...save.left, ...save.sent }; save.sent = {}; save.token = ''; save.name = ''; save.signed = false; keep()
  if (card.querySelector('.board')) rank(looking)
}
/** What came of saying who you are. */
async function joined(r: Runner | 'wrong' | 'away', box: HTMLElement, note: HTMLElement) {
  if (typeof r === 'string') { note.textContent = r === 'away' ? NO.away : note.closest('form') ? 'That is not the code, or it is too old.' : 'Google’s answer did not hold up. Try again.'; return }
  become(r); await putUp()
  if (box.isConnected) rank(box.dataset.id!)
}
/** Become who you turned out to be, and bring over what you did there. */
function become(r: Runner) {
  save.signed = true; save.token = r.token; save.name = r.name; save.sent = { ...r.scores }
  const mine = bests()
  for (const [id, n] of Object.entries(r.scores)) {
    if (!BOARDS[id] || (mine[id] && !beats(id, n, mine[id]))) continue
    const tier = NIGHTS.findIndex((_, i) => night(i) === id)
    if (id === FAR) save.far = n
    else if (id === FREE) save.city = { ...save.city, packets: n }
    else if (tier >= 0) { save.nights[tier] = n; save.heist = Math.max(save.heist, n); save.cleared = Math.max(save.cleared, tier) }
    else save.records[id] = { best: n / 1000, splits: [], ghost: [] } // a time without a ghost to chase
  }
  keep()
}
async function mailStep(form: HTMLFormElement) {
  const note = form.querySelector('small')!, go = form.querySelector('button')!, box = form.closest<HTMLElement>('.board')!, field = form.querySelector('input')!
  go.disabled = true; note.textContent = ''
  if (form.dataset.step === 'email') {
    const email = field.value.trim(), r = await mailCode(email)
    go.disabled = false
    if (r !== 'ok') { note.textContent = { bad: 'That is not an email address.', wait: 'One was just sent, or too many today. Try again in a bit.', away: 'The code could not be sent. Try again in a bit.' }[r]; return }
    form.dataset.step = 'code'; form.dataset.email = email
    form.innerHTML = `<input name="code" inputmode="numeric" aria-label="The code" placeholder="6-digit code" maxlength="7" autocomplete="one-time-code" enterkeyhint="done" required><button>Use it</button><small role="status">Sent to ${safe(email)}. It may be in your spam.</small>`
    form.querySelector('input')!.focus(); return
  }
  if (!save.token) save.token = newToken()
  const r = await useCode(save.token, form.dataset.email!, field.value)
  go.disabled = false
  await joined(r, box, note)
}
const NO: Record<string, string> = { taken: 'Someone has that name. Try another.', bad: 'Use 2 to 14 letters or digits.', away: 'The leaderboard can’t be reached. Try again in a bit.' }
const row = (id: string, r: Row, me: boolean) => `<tr${me ? ' class="me"' : ''}><td>${r.rank}</td><td>${safe(r.name)}</td><td>${written(id, r.score)}</td></tr>`
function ranks(id: string, s: Standing, most: number) {
  const top = s.top.slice(0, most), mine = s.me
  return `<table class="ranks">${top.map((r) => row(id, r, r.rank === mine?.rank)).join('')}${mine && mine.rank > top.length ? row(id, mine, true) : ''}</table>`
}
const OUT = '<button type="button" data-go="out">Sign out</button>'
let looking = '' // the board last looked at
/** Fill the box on this card with how a board stands. After a run (`score`), without a name yet, ask for one if the run earned a place. */
async function rank(id: string, score = 0) {
  const box = card.querySelector<HTMLElement>('.board'), whole = !score
  if (!box) return
  if (save.name) await putUp()
  let s = await standing(id, save.token)
  if (s && save.name && !s.me && bests()[id]) { delete save.sent[id]; if (await putUp() === 'ok') s = await standing(id, save.token) } // the server has lost it
  if (!box.isConnected || (whole && looking !== id)) return
  if (s && save.token) signed(!!s.linked)
  if (!s) { box.innerHTML = whole ? `<p>${NO.away}</p>` : ''; return }
  const place = 1 + s.top.filter((r) => !beats(id, score, r.score)).length, asks = !whole && !save.name && place <= PLACES && save.left?.[id] !== bests()[id]
  if (asks) card.querySelector('.go')?.before(box) // otherwise it stays below the buttons, which must not move under a thumb
  box.dataset.id = id; box.dataset.score = `${score}`
  box.innerHTML = whole ? signIn(s) + (s.linked ? save.name ? `<div class="in"><p>Signed in as <b>${safe(save.name)}</b>.</p>${OUT}</div>` : `<div class="in"><p><b>You’re signed in.</b> Pick the name others will see.</p>${OUT}</div>${nameForm('Save')}` : '')
    + (s.top.length ? ranks(id, s, PLACES) : '<p>Nobody yet. Be the first.</p>') + (save.name || (!s.linked && Object.keys(bests()).length) ? nameForm(save.name ? 'Change name' : 'Save') : '')
    : asks ? `<p><b>Number ${place} on the leaderboard.</b> What’s your name?</p>${nameForm('Save')}${s.mail || s.google ? '<button type="button" data-go="boards">Sign in</button>' : ''}`
      : `${ranks(id, s, 3)}<button type="button" data-go="boards">Leaderboard${s.total > 3 ? ` <small>${s.total} runners</small>` : ''}</button>`
  if (whole) google(box)
}
function boards() {
  const all = boardList(); if (!BOARDS[looking]) looking = all[0][1][0][0]
  card.innerHTML = `<section>${head('Leaderboard')}<label class="against" for="b-pick">Board<select id="b-pick">${all.map(([t, l]) => `<optgroup label="${t}">${l.map(([id, n]) => `<option value="${id}" ${id === looking ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="board"></div></section>`
  rank(looking)
}
card.addEventListener('submit', async (e) => {
  e.preventDefault()
  if ((e.target as HTMLElement).dataset.step) { void mailStep(e.target as HTMLFormElement); return }
  const form = e.target as HTMLFormElement, box = form.closest<HTMLElement>('.board')!, note = form.querySelector('small')!, name = tidy(form.querySelector('input')!.value), go = form.querySelector('button')!
  if (!name) { note.textContent = NO.bad; return }
  go.disabled = true; note.textContent = ''
  const r = await putUp(name)
  go.disabled = false
  if (r !== 'ok') { note.textContent = NO[r]; return }
  if (box.isConnected) rank(box.dataset.id!, +box.dataset.score!)
})

function practice() {
  card.innerHTML = `<section>${head('Practice')}<div class="go"><button type="button" data-go="yard"><span>Practice yard<small>Every move, and no clock</small></span></button><button type="button" data-go="hunt"><span>Shake the drone<small>One drone, until you lose it</small></span></button></div><h3>Controls</h3>${controls()}</section>`
}
let tier = 0 // the night to play
const openTo = () => Math.min(save.cleared, NIGHTS.length - 1)
function nights() {
  card.innerHTML = `<section>${head('Heist')}<p>Deliver packages with drones on your tail. Finish a night to open the next. The harder it is, the better it pays.</p>
    <div class="go">${NIGHTS.map((n, i) => { const open = i <= openTo(); return `<button type="button" ${open ? `data-night="${i}"` : 'aria-disabled="true"'}><span>${n.name}<small>${n.length} deliveries, up to ${n.most} drones${n.pay === 2 ? ', pays double' : n.pay > 1 ? `, pays ${Math.round((n.pay - 1) * 100)}% more` : ''}</small></span><small>${open ? save.nights[i] ? `Best ${creds(save.nights[i])}` : 'New' : 'Locked'}</small></button>` }).join('')}
    ${till()}</div></section>`
}
function shop(focus = '') {
  card.innerHTML = `<section>${head('Upgrades')}<p>You have <b>${creds(save.pay)}</b>. You wear what you buy on every heist, but not on the timed courses, Endless or Free run.</p>
    <div class="shop">${UPGRADES.map((u) => {
      const n = has(save.kit, u), l = next(save.kit, u), short = l ? l.price - save.pay : 0
      return `<button type="button" data-buy="${u.id}" ${!l || short > 0 ? 'aria-disabled="true"' : ''}><b>${u.name}${u.levels.length > 1 ? `<i aria-label="level ${n} of ${u.levels.length}">${u.levels.map((_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</i>` : ''}</b><span>${l ? creds(l.price) : 'Yours'}</span><small>${(l ?? u.levels[n - 1]).what}</small>${short > 0 ? `<small>${creds(short)} short</small>` : ''}</button>`
    }).join('')}</div></section>`
  if (focus) card.querySelector<HTMLElement>(`[data-buy=${focus}]`)?.focus()
}

function show(s: State) {
  state = s
  releases.at(s === 'title' || s === 'over')
  input.playing = s === 'play'
  document.body.classList.toggle('playing', s === 'play')
  document.body.classList.toggle('touching', touch)
  if (s !== 'edit') editor.off()
  hud.hidden = s !== 'play'; $('#touch').hidden = !(touch && s === 'play')
  const far = run instanceof Chase, job = run instanceof Heist
  document.body.classList.toggle('heist', job); document.body.classList.toggle('roam', run instanceof Roam); $('#goals').hidden = !job && !(run instanceof Roam)
  $('#clock').hidden = !run.timed && !far && !(run instanceof Roam && run.running); $('#trace').hidden = !run.drones.length && !far && !(run instanceof Roam); document.body.classList.toggle('far', far); $('#trace b').textContent = far ? 'Swarm' : 'Trace'; word = shown = bagged = ''; $('#bag').hidden = !run.world.homes.length
  if (s !== 'play') { sound.noDrone(); $('#where').hidden = true; $('#lit').style.opacity = '0' }
  if (s !== 'play') { input.unlock(); hint.classList.remove('on') }
  if (s === 'play') card.innerHTML = ''
  if (s === 'title') { const gold = COURSES.filter((c) => medal(c.id, save.records[slot(c.id)]?.best ?? 0).name === 'Gold').length
    card.innerHTML = `<section><h1>Packet Loss</h1><p>You carry what the network can’t. Run the roofs, read the city, and don’t slow down.</p>
    <div class="go"><button type="button" data-go="courses">Courses <small>${gold ? `${gold} of ${COURSES.length} gold` : `${COURSES.length}, against the clock`}</small></button><button type="button" data-go="far">Endless <small>${save.far ? `Best ${metres(save.far)}` : 'Outrun the swarm'}</small></button><button type="button" data-go="heist">Heist <small>${save.heist ? `Best ${creds(save.heist)}` : 'Deliver, and don’t get caught'}</small></button><button type="button" data-go="free">Free run <small>${save.city.packets ? `Best ${count(save.city.packets)}` : 'A new city every time'}</small></button>
    <div class="pair"><button type="button" data-go="practice">Practice</button>${touch ? '' : '<button type="button" data-go="shelf">Course builder</button>'}<button type="button" data-go="boards">Leaderboard</button></div></div>${settings()}<p class="more"><a href="https://snowu.github.io/">More from snowu</a></p>${whoami()}</section>`
    if (save.token && save.signed === undefined) void standing(FAR, save.token).then((s) => { if (s) signed(!!s.linked) }) }
  if (s === 'pause') card.innerHTML = `<section><h2>Paused</h2>${COURSES.some((c) => c.id === place) ? against() : place === 'free' ? versus() : ''}<div class="go"><button type="button" data-go="on">Carry on</button>${place === 'mine' ? '<button type="button" data-go="edit">Back to the builder</button>' : ''}${run.timed && run.gate ? '<button type="button" data-go="gate">Last checkpoint</button>' : ''}${run instanceof Roam && run.last ? '<button type="button" data-go="rerun">Run the race again</button>' : ''}<button type="button" data-go="again">${place === 'free' ? 'New city' : 'Restart'}</button><button type="button" data-go="title">Menu</button></div>${controls()}${settings()}</section>`
  if (s === 'pause' && run instanceof Roam && run.found.size && run.found.size >= save.city.packets) { card.querySelector('.go')!.insertAdjacentHTML('afterend', '<div class="board"></div>'); rank(FREE, run.found.size) } else if (s === 'title') void putUp()
}

card.addEventListener('click', (e) => {
  const item = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]')?.dataset.buy
  if (item) {
    const b = buy(save.pay, save.kit, item)
    if (!b) return
    const y = card.firstElementChild!.scrollTop
    here = shop
    save.pay = b.money; save.kit = b.owned; keep(); sound.start(); sound.paid(); shop(item)
    card.firstElementChild!.scrollTop = y; return
  }
  if (mineClick(e.target as HTMLElement)) return
  const pick = (e.target as HTMLElement).closest<HTMLElement>('[data-night]')?.dataset.night
  const go = pick ? 'heist' : (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go
  if (!go) return
  sound.start()
  if (go === 'out') { (e.target as HTMLButtonElement).disabled = true; void signOut(); return }
  if (go === 'shop') { open(shop); return }
  if (go === 'courses') { open(courses); return }
  if (go === 'boards') { looking = card.querySelector<HTMLElement>('.board')?.dataset.id ?? looking; open(boards); return }
  if (go === 'practice') { open(practice); return }
  if (go === 'heist' && !pick) { open(nights); return }
  tier = pick ? +pick : go === 'heist' ? 0 : tier
  if (go === 'back') { (back.pop() ?? (() => show('title')))(); return }
  if (go === 'title') { const list = COURSES.some((c) => c.id === place) && state !== 'title'; trying = false; if (!COURSES.some((c) => c.id === place)) place = 'one'; begin(true); if (list) open(courses); return }
  if (go === 'yard' || go === 'hunt' || go === 'free' || go === 'far' || go === 'heist' || COURSES.some((c) => c.id === go)) {
    trying = false; place = go; begin(false)
  }
  if (go === 'again') { if (place === 'mine') own(null); else begin(false) }
  if (go === 'rerun') { rerun(); show('play') }
  if (go === 'gate') { input.onBack(); show('play') }
  if (go === 'on') show('play')
  input.lock()
})
card.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement
  if (t.id === 'b-pick') { looking = t.value; card.querySelector('.board')!.innerHTML = ''; rank(looking); return }
  if (t.id === 's-duel') { save.duel = !!t.value; keep(); rivals(); if (run instanceof Roam) lineup(run); return }
  if (!t.id.startsWith('s-')) return
  const k = t.id.slice(2) as 'sens' | 'fov' | 'motion' | 'volume' | 'music' | 'flashes' | 'guide' | 'invert' | 'sense' | 'rival'
  ;(save as unknown as Record<string, number | boolean | string>)[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value
  applySettings(); keep()
  if (k === 'rival' && state === 'pause') rivals()
})

let was = place
function begin(demo: boolean) {
  waking = settling = null
  back.length = 0; here = () => show('title')
  const c = COURSES.find((o) => o.id === place)
  if (place === 'far') { // never the same twice, and a different night each time
    run = new Chase((Math.random() * 0x7fffffff) | 0); build(['storm', 'dusk', 'dark', 'acid'][save.runs++ % 4]); built = place; said.clear(); beaten = false; keep()
  } else if (place === 'free') { // nor is the city, with whatever weather it has tonight
    run = new Roam((Math.random() * 0x7fffffff) | 0); build(['dusk', 'dark', 'storm', 'acid'][save.runs++ % 4]); built = place; said.clear(); keep()
  } else if (built !== place) { run = place === 'heist' ? new Heist(Math.random, save.kit, tier) : new Run(c ? c.make() : yard(place === 'hunt'), !!c); build(c ? c.mood : place === 'heist' ? 'storm' : 'acid'); built = place; said.clear() } else if (run instanceof Heist) run.wear(save.kit, tier); else run.restart()
  if (place === 'heist') said.clear()
  bot = demo ? new Bot(run.world) : null; guide = new Guide(run.world)
  if (bot) bot.led = true // on the menu it runs as a phone player does: it presses, and the automatic look steers
  if (place !== was) short = 0
  was = place; trips = 0; help = place === 'far' && short > 2 ? Infinity : 0; instinct()
  trail = []; acts = []; left = 0; falling = 0; fade = 1; splitT = 0; rivals()
  run.player.pitch = -0.04
  input.release(); input.dx = input.dy = 0
  show(demo ? 'title' : 'play')
}
/** The run behind the menu starts over, and whatever page someone is reading stays as it is. */
function encore() {
  const page = [...card.childNodes], y = card.firstElementChild?.scrollTop ?? 0, on = document.activeElement as HTMLElement | null, was = here, trail = [...back]
  begin(true)
  card.replaceChildren(...page); here = was; back.push(...trail)
  if (card.firstElementChild) card.firstElementChild.scrollTop = y
  if (on && card.contains(on)) on.focus({ preventScroll: true })
}
input.onPause = () => { if (state === 'play') show('pause') }
input.onRestart = () => { if (run instanceof Roam && (run.race || clock < ran)) rerun(); else if (place === 'mine') own(dropped); else begin(false) }
input.onBack = () => { if (!run.done && !run.over && !falling) { run.respawn(); tripped(); fade = 0.8; falling = 0 } }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); sound.pause(document.hidden) })

// ---- your own courses ----
let dropped: Spot | null = null, path: number[] = [], pathT = 0
/** Run a course of your own: all of it, or from one spot to try something out. */
function own(from: Spot | null) {
  const p = shelf.find(mine); if (!p) { place = 'one'; begin(true); return }
  const c = compile(p, from ?? undefined)
  editor.off(); body.arms.visible = body.legs.visible = true
  dropped = from; place = 'mine'; run = new Run(c.world, !from); bot = null; rival = duel = null; guide = new Guide(run.world)
  if (built !== 'mine') { build('void'); built = 'mine'; said.clear() }
  plain.show(p, compile(p).world, c.owner, false)
  trail = []; acts = []; path = []; pathT = 0; left = 0; falling = 0; fade = 0.6; splitT = 0; trying = true
  run.player.pitch = -0.04; input.release(); input.dx = input.dy = 0
  show('play'); input.lock()
}
/** Where they went, to see from above afterwards. */
function follow() {
  const p = run.player.pos; pathT -= DT
  if (run.fell) return
  if (pathT <= 0 && path.length < 18000) { path.push(p.x, p.y + 0.1, p.z); pathT = 0.05 }
}
function edit(id: string, at = false) {
  const p = shelf.find(id); if (!p) return
  const o = run.player, spot = { x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw }
  if (mine !== id || !editor.plan) editor.open(p)
  mine = id; place = 'mine'; bot = rival = duel = null; racer.group.visible = false
  if (built !== 'mine') { run = new Run(compile(p).world, true); build('void'); built = 'mine' }
  body.arms.visible = body.legs.visible = ghost.visible = false
  editor.trail = path; back.length = 0; here = () => show('title'); card.innerHTML = ''
  show('edit'); editor.on(at ? spot : undefined)
}
editor.onTest = (from) => own(from)
editor.onSave = (p, moved) => { if (moved && save.records[`mine-${p.id}`]) { delete save.records[`mine-${p.id}`]; keep() } shelf.put(p); if (!shelf.kept) editor.say('This browser would not save that. Copy the course as text to keep it') }
editor.onQuit = () => { editor.off(); body.arms.visible = body.legs.visible = true; keep(); place = 'one'; begin(true); open(shelfCard) }
addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.repeat && place === 'mine' && (state === 'play' || state === 'pause' || state === 'over')) { e.stopImmediatePropagation(); edit(mine, true) } }, true)
function shelfCard(note: unknown = '') {
  card.innerHTML = `<section>${head('Course builder')}<p>${note || 'Plain shapes in a void. Put them down, press T to drop in and try them. Everything is kept in this browser.'}</p>
    <div class="go"><button type="button" data-own="new">New course</button>${shelf.plans.map((p) => { const b = save.records[`mine-${p.id}`]?.best; return `<div class="own"><button type="button" data-own="edit" data-id="${p.id}">${p.name} <small>${b ? time(b) : `${p.pieces.length} pieces`}</small></button><button type="button" data-own="run" data-id="${p.id}">Run</button><button type="button" data-own="drop" data-id="${p.id}" aria-label="Delete ${p.name}">Delete</button></div>` }).join('')}</div>
    <details><summary>Start from one of ours</summary><div class="go">${COURSES.map((c) => `<button type="button" data-own="copy" data-id="${c.id}">${c.name}</button>`).join('')}</div></details>
    <details><summary>Open one from text</summary><div><textarea id="paste" rows="4" aria-label="A course as text" placeholder="Paste a course here"></textarea><div class="go"><button type="button" data-own="paste">Open it</button></div></div></details></section>`
}
/** Clicks on the list of your own courses. True if it was one. */
function mineClick(t: HTMLElement) {
  if (t.closest('[data-go=shelf]')) { open(shelfCard); return true }
  if (t.closest('[data-go=edit]')) { edit(mine, true); return true }
  const b = t.closest<HTMLElement>('[data-own]'); if (!b) return false
  const id = b.dataset.id ?? '', does = b.dataset.own
  sound.start()
  const make = (p: ReturnType<typeof read>) => { if (!p) return shelfCard('That text is not a course. Copy all of it and try again.'); shelf.put(p); path = []; edit(p.id) }
  if (does === 'new') make(shelf.fresh())
  if (does === 'copy') { const c = COURSES.find((o) => o.id === id)!; make(plan(c.make(), shelf.id(), `${c.name}, changed`)) }
  if (does === 'paste') make(read(card.querySelector<HTMLTextAreaElement>('#paste')!.value, shelf.id()))
  if (does === 'edit') { path = []; edit(id) }
  if (does === 'run') { mine = id; editor.open(shelf.find(id)!); own(null) }
  if (does === 'drop') { if (b.textContent === 'Delete') { b.textContent = 'Sure?' } else { shelf.drop(id); delete save.records[`mine-${id}`]; keep(); shelfCard() } }
  return true
}

const count = (n: number) => `${n} ${n === 1 ? 'packet' : 'packets'}`
function deliver(n: number) {
  const all = run.found.size, r = run as Roam
  sound.gate(all % 10 < n); tell(all === n ? `${count(n)} delivered` : `${count(n)} delivered, ${all} in all`)
  best(r)
}

/** What you got done in one city, if it is more than ever. */
function best(r: Roam) {
  const c = save.city, packets = Math.max(c.packets, r.found.size), blocks = Math.max(c.blocks, r.been.size)
  if (packets > c.packets || blocks > c.blocks) { save.city = { ...c, packets, blocks }; keep() }
}

function ended(r: Chase) {
  const old = save.far, best = r.dist > old
  if (best) { save.far = Math.floor(r.dist); keep() }
  if (best) sound.gate(true)
  show('over')
  card.innerHTML = `<section><h2>${metres(r.dist)}</h2><p>${r.over === 'swarm' ? 'The swarm got you.' : 'You fell.'} ${best ? (old ? `New best, by ${metres(r.dist - old)}.` : 'Your first run. Now beat it.') : `Your best is ${metres(old)}.`} ${time(r.time)} on the run, top speed ${Math.round(r.tops * 3.6)} km/h.</p><div class="go"><button type="button" data-go="again">Run again</button><button type="button" data-go="title">Menu</button></div><div class="board"></div></section>`
  if (r.dist >= 1) rank(FAR, Math.floor(r.dist))
}

function robbed(r: Heist) {
  const old = save.nights[r.tier] ?? 0, best = r.cash > old, opened = r.over === 'done' && r.tier === save.cleared
  if (best) { save.nights[r.tier] = r.cash; save.heist = Math.max(save.heist, r.cash); sound.gate(true) }
  if (opened) save.cleared++
  if (best || opened) keep()
  const on = r.over === 'done' ? NIGHTS[r.tier + 1] : undefined
  show('over')
  card.innerHTML = `<section><h2>${creds(r.cash)}</h2><p>${r.over === 'done' ? `${r.night.name}: all ${r.jobs} delivered. ${opened ? on ? `${on.name} is open.` : 'That was the last of them. Nobody does that.' : 'You’re clear.'}` : `They caught you ${r.strikes === 2 ? 'twice' : 'three times'}. You keep what you were paid.`} ${best ? (old ? `New best, by ${creds(r.cash - old)}.` : r.tier ? 'Your first try at this one.' : 'Your first night’s pay. Now beat it.') : `Your best is ${creds(old)}.`}</p>
    <table><tr><td>Delivered</td><td>${r.jobs} of ${r.night.length}</td></tr><tr><td>Contracts kept</td><td>${r.kept}</td></tr><tr><td>Drones lost</td><td>${r.escapes}</td></tr><tr><td>Falls</td><td>${r.falls - r.strikes}</td></tr><tr><td>Out for</td><td>${time(r.time)}</td></tr></table>
    <div class="go">${on ? `<button type="button" data-night="${r.tier + 1}">${on.name} <small>${on.pay === 2 ? 'Pays double' : `Pays ${Math.round((on.pay - 1) * 100)}% more`}</small></button>` : ''}<button type="button" data-go="again">${r.over === 'done' ? 'Same again' : 'Try again'}</button>${till()}<button type="button" data-go="title">Menu</button></div><div class="board"></div></section>`
  if (r.cash) rank(night(r.tier), r.cash)
}

/** What the heist says as it goes. True once it is over. */
function heist(r: Heist) {
  const c = r.cargo
  if (r.took !== null) { packets?.took(r.took); sound.pick(); tell(`To the red ring. Extra pay: ${TERMS[c!.terms].toLowerCase()}`) }
  if (r.pinged) { sound.ping(); if (r.took === null) say('ping', 'That beep is the package giving you away. Keep moving') }
  if (r.paid) { const p = r.paid; save.pay += p.total; keep(); sound.paid(); tell(`${creds(p.total)} paid${p.fast ? `, ${creds(p.fast)} for speed` : ''}${p.bonus ? `, ${creds(p.bonus)} for the contract` : ''}`) }
  if (r.over === 'done') { robbed(r); return true }
  return false
}

const spot = new THREE.Vector3()
let aim = ''
/** A tag over each place to go, held at the edge of the screen when it is out of view. */
interface Goal { t: { x: number; y: number; z: number }; text: string; drop: boolean; race?: boolean }
function mark(to: Goal[]) {
  const at = run.player.pos
  document.querySelectorAll<HTMLElement>('#goals div').forEach((el, i) => {
    const g = to[i]; el.hidden = !g || state !== 'play'
    if (el.hidden) return
    const { t, drop } = g, text = `${g.text} · ${Math.round(Math.hypot(t.x - at.x, t.z - at.z))} m`
    if (el.textContent !== text) el.textContent = text
    el.className = g.race ? 'race' : drop ? 'drop' : ''
    spot.set(t.x, t.y + (drop ? 3.6 : 2.1), t.z).applyMatrix4(cam.matrixWorldInverse)
    const behind = spot.z > -0.1, side = spot.x; spot.applyMatrix4(cam.projectionMatrix)
    const W = innerWidth, H = innerHeight, x = behind ? (side < 0 ? 0 : W) : (spot.x * 0.5 + 0.5) * W, y = behind ? H * 0.45 : (0.5 - spot.y * 0.5) * H
    el.style.transform = `translate(${Math.max(70, Math.min(W - (touch ? 170 : 70), x)).toFixed(1)}px, ${Math.max(110, Math.min(H * 0.62, y)).toFixed(1)}px) translate(-50%, -50%)`
  })
}
let ran = 0 // until when R means the race you just ran
/** Back in the ring of the last race. */
function rerun() {
  if (!(run instanceof Roam) || !run.again()) return
  duel = null; lineup(run)
  const p = run.player; ran = 0; left = 0; falling = 0; fade = 1; p.pitch = -0.04; stage.jump(p.pos.x, p.pos.z); hint.classList.remove('on')
}
/** The rival comes to the ring you are standing in. On the clock already, it waits for the next one. */
function lineup(r: Roam) { if (r.race && !r.running && !bot && save.duel && duel?.race !== r.race) duel = new Duel(r.race) }
/** What a race says as it goes. */
function racing(r: Roam) {
  const q = r.last!, m = q.medals, gap = duel ? duel.time - r.clock : 0
  if (r.news === 'ready') { sound.pick(); tell(q.best ? `Race again. Your best is ${time(q.best)}${duel ? `, the rival’s ${time(duel.time)}` : ''}` : `Race${duel ? ' the rival' : ''} to the green hoop, by any way you like. ${MEDAL[0]} ${time(m[0])}`) }
  if (r.news === 'go') sound.gate(false)
  if (r.news === 'lost') { sound.lost(); ran = clock + 8; tell(`Race over.${touch ? '' : ' <kbd>R</kbd> to try it again'}`) }
  if (r.news !== 'won') return
  const s = r.score(q, r.clock), c = save.city; ran = clock + 8; sound.gate(s.best && s.medal < 3)
  if (!s.had) c.races = (c.races ?? 0) + 1
  if (s.medal === 0 && !(s.had && s.had <= m[0])) c.gold = (c.gold ?? 0) + 1
  keep()
  tell(`<b>${s.medal < 3 ? MEDAL[s.medal] : 'Made it'}, ${time(r.clock)}</b>${s.had ? s.best ? `, ${(s.had - r.clock).toFixed(2)} faster` : `, best ${time(s.had)}` : ''}${duel ? `. ${gap > 0 ? `You beat the rival by ${gap.toFixed(2)} s` : `The rival was ${(-gap).toFixed(2)} s ahead`}` : s.medal > 0 ? `. ${MEDAL[s.medal - 1]} is ${time(m[s.medal - 1])}` : ''}${touch ? '' : '. <kbd>R</kbd> to run it again'}`); hintT = 5
}
/** In the city: the nearest packet, the nearest ring once you carry something, and the name of a block you had not been to. */
function roam(r: Roam) {
  const w = r.world, n = r.next, to: Goal[] = n < 0 ? [] : [{ t: w.packets[n], text: 'Packet', drop: false }], p = r.player.pos
  if (r.race) to.splice(0, 9, { t: r.race.finish, text: 'Finish', drop: false, race: true }) // nothing else matters now
  else {
    const q = [...r.races.values()].filter((o) => o && o !== r.last).map((o) => ({ o: o!, d: Math.hypot(o!.start.x - p.x, o!.start.z - p.z) })).sort((a, b) => a.d - b.d)[0]
    if (q && q.d < 170) to.push({ t: q.o.start, text: 'Race', drop: false, race: true })
  }
  if (r.bag.length && !r.race) to.unshift({ t: w.homes[r.ring], text: 'Deliver', drop: true })
  mark(to)
  if (state !== 'play') return
  if (r.entered && hintT <= 0) { tell(r.been.size === 1 ? QUARTERS[r.entered.block.at] : r.entered.block.name); r.entered = null; best(r) }
  const done = [...r.races.values()].filter((o) => o?.best), ends = done.length, golds = done.filter((o) => o!.best <= o!.medals[0]).length
  $('#clock').hidden = !r.running; $('#trace').hidden = r.running
  const t = `<b>${r.bag.length}</b> on you · ${r.found.size} delivered<small>${r.been.size} ${r.been.size === 1 ? 'block' : 'blocks'} explored${ends ? ` · ${ends} ${ends === 1 ? 'race' : 'races'}${golds ? `, ${golds} gold` : ''}` : ''}</small>`
  if (t !== bagged) { bagged = t; $('#bag').innerHTML = t }
}
/** Where to go: a tag over each package on offer, or over the ring, held at the edge of the screen when it is out of view. */
function goals(r: Heist) {
  const c = r.cargo, w = r.world, to = c ? [w.homes[c.home]] : r.offers.map((o) => w.packets[o.n]), now = c ? `h${c.home}` : 'none'
  if (now !== aim) { aim = now; packets?.open((n) => c?.home === n) }
  mark(to.map((t, i) => ({ t, text: c ? 'Deliver' : creds(r.offers[i].pay), drop: !!c })))
  if (state !== 'play') return
  $('#clock').hidden = !c
  const t = `<b>${creds(r.cash)}</b> · job ${Math.min(r.night.length, r.jobs + 1)} of ${r.night.length}${r.strikes ? r.chances > 1 ? ` · ${r.chances} chances left` : ' · last chance' : ''}${c ? `<small class="${c.kept ? 'kept' : c.terms === 'shake' ? '' : 'lost'}">${TERMS[c.terms]}</small>` : ''}`
  if (t !== bagged) { bagged = t; $('#bag').innerHTML = t }
}

function finish() {
  const t = run.time, was = record(), old = was.best, best = !old || t < old
  const rows = run.splits.map((s, i) => {
    const d = was.splits[i] ? s - was.splits[i] : 0
    return `<tr><td>${run.world.gates[i + 1].name}</td><td>${time(s)}</td><td>${d ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2) : ''}</td></tr>`
  }).join('')
  if (best) { save.records[slot(place)] = { best: t, splits: [...run.splits], ghost: trail.map((n) => Math.round(n * 100) / 100), acts: [...acts] }; keep() }
  const won = place === 'mine' ? { name: '', next: null } : medal(place, t), at = COURSES.findIndex((c) => c.id === place), other = COURSES[at + 1] ?? COURSES[at - 1]
  const gap = rival && !rival.waits ? rival.trail.time - t : 0, duel = gap ? gap > 0 ? ` You beat the rival by ${gap.toFixed(2)} seconds.` : ` The rival was ${(-gap).toFixed(2)} seconds ahead.` : ''
  sound.gate(true)
  show('over')
  card.innerHTML = `<section><h2>${time(t)}</h2>${won.name ? `<p class="medal ${won.name.toLowerCase()}">${won.name}</p>` : ''}<p>${best ? (old ? `New best, by ${(old - t).toFixed(2)} seconds.` : 'Your first time across. Now chase it.') : `${(t - old).toFixed(2)} seconds off your best.`} Top speed ${Math.round(run.tops * 3.6)} km/h, ${run.falls === 0 ? 'no falls' : run.falls === 1 ? 'one fall' : `${run.falls} falls`}.${won.next ? ` ${won.next.name} is ${time(won.next.time)}.` : ''}${duel}</p>${place === 'mine' ? '' : against()}
    <div class="go"><button type="button" data-go="again">Run it again</button>${place === 'mine' ? '<button type="button" data-go="edit">Back to the builder</button>' : entry(other)}<button type="button" data-go="title">Menu</button></div>${place === 'mine' ? '' : '<div class="board"></div>'}<table>${rows}</table></section>`
  if (place !== 'mine') rank(slot(place), Math.round(t * 1000))
}

// ---- a word of help the first few times each thing comes up ----
const HINTS: [number, string, string, string][] = [
  [6, 'vault', '<kbd>Space</kbd> as you reach it to vault clean', '<b>Jump</b> as you reach it to vault clean'],
  [30, 'jump', 'Hold <kbd>Space</kbd> at the edge for a full leap', 'Hold <b>Jump</b> at the edge for a full leap'],
  [44, 'slide', '<kbd>Shift</kbd> to slide under', '<b>Slide</b> to go under'],
  [60, 'wall', 'Jump at the wall and keep running along it, then <kbd>Space</kbd> to kick off', 'Jump at the wall and keep running along it, then <b>Jump</b> to kick off'],
  [90, 'pad', '<kbd>Space</kbd> on the pad to spring up', '<b>Jump</b> on the pad to spring up'],
  [118, 'zip', 'Jump at a cable to ride it', 'Jump at a cable to ride it'],
]
function hints() {
  const at = run.player.pos
  for (const t of run.world.tips) if (!said.has(t.id) && (save.hints[t.id] ?? 0) < 3 && Math.hypot(at.x - t.x, at.z - t.z) < t.r && Math.abs(at.y - t.y) < 3) say(t.id, touch ? t.thumbs : t.keys)
  if (place === 'one' && run.gate < 2) {
    const d = run.gate === 1 && run.player.pos.y > 1 ? 118 : -run.player.pos.z
    for (const [at, id, key, thumb] of HINTS) if (d > at && d < at + 9 && (save.hints[id] ?? 0) < 3 && !said.has(id)) say(id, touch ? thumb : key)
  }
  if (run.player.mode === 'air' && run.player.vel.y < -7 && run.player.vel.y < (place === 'one' ? -7 : -13) && (place !== 'one' || run.gate >= 3) && (save.hints.roll ?? 0) < 3 && !said.has('roll')) say('roll', touch ? 'Big drop: <b>Slide</b> just before you land to roll' : 'Big drop: <kbd>Shift</kbd> just before you land to roll')
}
const said = new Set<string>()
function say(id: string, html: string) { if (said.has(id)) return; said.add(id); save.hints[id] = (save.hints[id] ?? 0) + 1; keep(); tell(html) }
function tell(html: string) { hint.innerHTML = html; hint.classList.add('on'); hintT = 2.6 }

// ---- the loop ----
let beaten = false
const AHEAD = { x: 0, y: 1 }
let last = performance.now(), clock = 0, slow = 0, frames = 0, shown = ''
function frame(now: number) {
  requestAnimationFrame(frame)
  const real = (now - last) / 1000, dt = Math.min(0.05, real)
  last = now; clock += dt
  tune(real)
  input.frame(dt)
  if (state === 'edit') { editor.frame(dt); stage.update(clock, dt, cam.position, vel.set(0, 0, 0)); $('#fade').style.opacity = '0'; $('#rush').style.opacity = '0'; post.fast = 0; post.render(stage.scene, cam, clock); return }
  const p = run.player, live = state === 'play' || state === 'title'
  if (state === 'play') {
    // looking is applied at once, every frame, never smoothed
    p.yaw += input.dx; p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch + input.dy))
    if (save.guide && !bot && !falling && !run.done) guide.update(p, dt, input.dx, input.dy, input.steer)
  }
  input.dx = input.dy = 0
  if (bot?.led && state === 'title' && !stage.busy) guide.update(p, dt, 0, 0, AHEAD)
  if (help > 0 && state === 'play' && (help -= dt) <= 0) { help = 0; trips = 0; instinct() }
  settling ??= post.settle() // what the light and the sky asked of the graphics card comes first
  if (!settling.next().done) { dark(); return }
  if (stage.busy) { // put the place up behind the dark, without holding the page still
    stage.build(12); dark(); return
  }
  waking ??= post.wake(stage.scene, cam)
  for (let n = real < 0.022 ? 3 : 1; n; n--) if (!waking.next().done) { // the same dark, until everything in it can be drawn
    if (n > 1) continue
    dark(); return
  } else break
  if (!warmed) warm()
  document.body.classList.remove('loading')
  if (live) {
    left += dt
    let i: Input | null = null
    while (left >= DT) {
      left -= DT
      if (bot) i = bot.step(p)
      else if (!i) i = input.take()
      else i.jumpHit = i.downHit = i.turnHit = false
      run.step(i)
      if (trying) follow()
      rival?.step(run)
      if (run instanceof Roam) { if (run.news === 'ready') lineup(run); if (duel && !duel.step(run)) duel = null }
      if (run.timed && !bot && run.going && !run.done && run.time >= (trail.length / 3) * GHOST) { trail.push(p.pos.x, p.pos.y, p.pos.z); acts.push(note(p)) }
      for (const e of p.events.splice(0)) {
        if (!bot) sound.play(e)
        if (e.type === 'land') { eye.hit(Math.min(2.6, e.n * 0.17)); body.hit(Math.min(3, e.n * 0.2)) }
        if (e.type === 'hard') eye.hit(6.5)
        if (e.type === 'jump' || e.type === 'pad' || e.type === 'walljump') eye.hit(0.5)
        if (e.type === 'vault' && e.n < 3) eye.hit(0.9)
      }
      if (run.passed !== null && !bot) {
        past()
        if (run.done) { finish(); break }
        const old = (rival && !rival.waits ? rival.trail : record()).splits[run.passed - 1], t = run.splits[run.passed - 1]
        splitGood = !old || t <= old; splitText = old ? (t > old ? '+' : '−') + Math.abs(t - old).toFixed(2) : time(t); splitT = 2.2
        sound.gate(false)
      }
      if (run instanceof Chase) {
        if (run.over && !falling) { falling = run.over === 'swarm' ? 0.9 : 0.6; if (run.over === 'swarm') sound.caught() }
        if (!run.over && !beaten && save.far && run.dist > save.far) { beaten = true; sound.gate(false); tell('Further than ever') }
      } else if (run.fell && !falling) falling = brutal() || place === 'mine' ? 0.13 : 0.28
      if (run.caught && !falling) { falling = 0.5; sound.caught(); tell(run instanceof Heist ? run.chances <= 1 ? 'Caught again' : `Caught${run.cargo ? '. Package lost' : ''}. ${run.chances > 2 ? 'Twice more' : 'Once more'} and it’s over` : run.bag.length ? `Caught. ${count(run.bag.length)} lost` : run.world.homes.length ? 'Caught' : 'Caught. Back to the start') }
      if (run instanceof Heist) { if (heist(run)) break }
      else if (run.took !== null) { packets?.took(run.took); sound.pick(); say('packet', 'Take packets to a red ring to deliver them') }
      if (run instanceof Roam && run.news) racing(run)
      if (run.gave && !(run instanceof Heist)) { deliver(run.gave); if (state !== 'play') break }
      for (const d of run.drones) for (const e of d.events.splice(0)) {
        if (e === 'spot') { sound.spotted(); say('spot', 'Spotted! Break its line of sight or outrun it') }
        if (e === 'lost') { sound.lost(); tell('You lost it') }
      }
    }
    if (falling) { // white out, then back at the last gate
      falling -= dt; fade = Math.min(1, fade + dt * (run instanceof Chase ? 1.8 : brutal() ? 9 : 5))
      if (falling <= 0 && run instanceof Chase) { falling = 0; short = run.dist < 150 ? short + 1 : 0; ended(run) }
      else if (falling <= 0) { falling = 0; const fell = !run.caught; run.respawn(); if (fell) tripped(); if (run instanceof Heist && run.over) robbed(run); left = 0; fade = 1; bot?.resume(p.pos.x, p.pos.z, p.pos.y) }
    } else fade = Math.max(0, fade - dt * (brutal() ? 5 : 3.2))
    if (bot && run.done && run.player.speed < 0.5) encore()
  }
  if (run instanceof Chase && live) { if (run.tend()) guide.more(); stage.follow(run.dist); stage.build(touch ? 2 : 1.5) }
  if (run instanceof Roam && live) { run.tend(); stage.round(p.pos.x, p.pos.z); stage.build(touch ? 2 : 1.5) }
  draw(state === 'pause' || state === 'over' ? 0 : dt)
}

const other = { x: 0, y: 0, z: 0 }
/** Whoever you are running against. */
function chasing(dt: number) {
  const seen = (g: THREE.Group) => g.position.distanceToSquared(cam.position) > 3.2, facing = (g: THREE.Group) => Math.atan2(g.position.x - cam.position.x, g.position.z - cam.position.z)
  const old = record(), g = old.ghost, at = run.time / GHOST, n = Math.floor(at)
  ghost.visible = save.rival === 'best' && state === 'play' && run.timed && run.going && (n + 2) * 3 <= g.length
  if (ghost.visible) {
    const f = at - n, a = n * 3
    for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]] as const) { ghost.position[k] = g[a + i] + (g[a + 3 + i] - g[a + i]) * f; other[k] = (g[a + 3 + i] - g[a + i]) / GHOST }
    ghost.visible = seen(ghost)
    const did: Doing = old.acts?.[n] !== undefined ? reading(old.acts[n]) : { act: Math.abs(other.y) > 2.5 ? 'air' : 'run', side: 1, yaw: Math.atan2(-other.x, -other.z) }
    figure.update(dt, did, other, facing(ghost))
  }
  const who = rival ?? duel
  racer.group.visible = !!who && state === 'play'
  if (who && state === 'play') {
    const on = who.rate * left, q = who.where(on), to = who.where(on + 0.05)
    if (racer.group.position.distanceToSquared(spot.set(q.x, q.y, q.z)) > 9) racer.cut() // it went back for you, or caught up
    racer.group.position.set(q.x, q.y, q.z); racer.group.visible = seen(racer.group)
    other.x = (to.x - q.x) * who.rate * 20; other.y = (to.y - q.y) * who.rate * 20; other.z = (to.z - q.z) * who.rate * 20
    racer.update(dt, who.doing(on), other, facing(racer.group))
  }
}

/** The clock on a delivery: how long there is still extra pay for speed. */
const fast = (r: Heist) => r.cargo?.left ? `${Math.ceil(r.cargo.left)} s for fast pay` : 'No fast pay'

function draw(dt: number) {
  const p = run.player, k = left / DT
  feet.set(p.prev.x + (p.pos.x - p.prev.x) * k, p.prev.y + (p.pos.y - p.prev.y) * k, p.prev.z + (p.pos.z - p.prev.z) * k)
  if (dt) {
    eye.update(p, dt, cam, feet, save)
    body.update(p, dt, cam, feet, eye.phase)
  }
  stage.update(clock, dt, cam.position, vel.set(p.vel.x, p.vel.y, p.vel.z)); sound.rain = stage.weather.rain; sound.gust = stage.weather.gust
  hunted(dt, k)
  if (run instanceof Chase) chased(run, dt)
  const job = run instanceof Heist ? run : null
  if (run instanceof Roam) races?.update(run, cam.position)
  packets?.update(clock, dt, job ? (n) => !!job.cargo || !job.offers.some((o) => o.n === n) : (n) => run.bag.includes(n) || run.found.has(n), cam.position)
  if (job) goals(job)
  else if (run instanceof Roam) roam(run)
  chasing(dt)
  if (state === 'play') {
    hints()
    if (hintT > 0 && (hintT -= dt) <= 0) hint.classList.remove('on')
    splitT -= dt
    const out = run instanceof Roam && run.race ? run : null, next = out ? out.race!.medals.findIndex((m) => out.clock <= m) : -1 // on a race: the medal still to be had
    const says = run instanceof Chase ? metres(run.dist) : job ? fast(job) : time(out ? out.clock : run.time), side = out ? next < 0 ? 'No medal' : `${MEDAL[next]} ${time(out.race!.medals[next])}` : splitT > 0 ? splitText : ''
    const text = says + side
    if (text !== shown) {
      shown = text
      $('#clock b').textContent = says
      const s = $('#clock span'); s.textContent = side; s.className = (out ? next === 0 : splitGood) ? 'good' : out && next > 0 ? '' : 'bad'
    }
    // coming up to a leap that needs it: how fast you have to be, and whether you are
    const need = run.world.fasts.find((q) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < q.r && Math.abs(q.y - p.pos.y) < 4)?.speed ?? 0, kmh = Math.round(p.speed * 3.6)
    $('#speed b').textContent = need ? `${kmh} of ${Math.round(need * 3.6)} km/h` : `${kmh} km/h`
    $('#speed').className = need ? (p.speed >= need ? 'enough' : 'need') : ''; $('#speed u').style.left = `${(need / 14.5) * 100}%`
    $('#speed i').style.transform = `scaleX(${Math.min(1, p.speed / 14.5).toFixed(3)})`
  }
  $('#rush').style.opacity = String(Math.max(0, Math.min(0.8, (Math.hypot(p.speed, p.vel.y * 0.6) - 9) / 9)) * save.motion)
  $('#fade').style.opacity = String(fade)
  if (dt && !bot) sound.update(p, dt, eye.phase)
  post.fast = Math.max(0, Math.min(1, (Math.hypot(p.speed, p.vel.y * 0.6) - 10.5) / 7)) * save.motion
  post.render(stage.scene, cam, clock)
}

/** The drones: drawn, heard, and pointed to while they are after you. */
function hunted(dt: number, k: number) {
  const p = run.player
  const away = (o: (typeof run.drones)[0]) => Math.hypot(o.pos.x - cam.position.x, o.pos.y - cam.position.y, o.pos.z - cam.position.z)
  const order = [...run.drones].sort((a, b) => away(a) - away(b))
  run.drones.forEach((o, i) => hunters[i]?.update(o, k, dt, clock, cam.position, run.world, order.indexOf(o) < 2 ? order.indexOf(o) : -1))
  hunters.forEach((h, i) => h.show(i < run.drones.length))
  // the one to worry about: whichever has you in its light, then any that is after you, then the nearest
  const d = order.find((o) => o.lit && o.mind !== 'patrol') ?? order.find((o) => o.mind !== 'patrol') ?? order[0]
  if (!d || state !== 'play') return
  const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, far = Math.hypot(dx, d.pos.y - p.pos.y, dz), turn = Math.atan2(-dx, -dz) - p.yaw, after = d.mind !== 'patrol'
  const lit = d.lit && (d.mind === 'chase' || d.mind === 'search')
  sound.drone(far, -Math.sin(turn), Math.hypot(d.vel.x, d.vel.z), run.trace, lit, dt)
  $('#where').hidden = !after; $('#where').style.transform = `rotate(${(-turn).toFixed(3)}rad)`
  glare += ((lit ? 0.35 + 0.65 * run.trace : 0) - glare) * (1 - Math.exp(-9 * dt)); $('#lit').style.opacity = glare.toFixed(3)
  $('#trace > i > i').style.transform = `scaleX(${run.trace.toFixed(3)})`
  const text = d.mind === 'patrol' ? (run.escapes ? `Lost it ${run.escapes}×` : 'Unseen') : d.mind === 'alert' ? 'Spotted' : lit ? 'In the light' : 'Searching'
  if (text !== word) { word = text; $('#trace span').textContent = text }
}
/** The swarm: heard behind you long before it is seen. */
function chased(r: Chase, dt: number) {
  const p = r.player, near = Math.max(0, Math.min(1, 1 - r.lead / 20))
  swarm!.update(r, dt, clock, cam.position)
  if (state !== 'play') return
  const s = r.spotAt(r.dist - r.lead), turn = Math.atan2(p.pos.x - s.x, p.pos.z - s.z) - p.yaw
  sound.drone(Math.max(0, r.lead) * 0.45, -Math.sin(turn), 6 + 10 * near, near, near > 0.35 && !r.over, dt)
  glare += (near * 0.8 - glare) * (1 - Math.exp(-6 * dt)); $('#lit').style.opacity = glare.toFixed(3)
  $('#trace > i > i').style.transform = `scaleX(${(1 - Math.max(0, r.lead) / r.room).toFixed(3)})`
  const text = r.time ? `${Math.max(0, Math.round(r.lead))} m behind` : 'Run!'
  if (text !== word) { word = text; $('#trace span').textContent = text }
}
let word = '', glare = 0, bagged = ''

/** Things only some places have: get their shaders ready while the menu is up, and keep one of each so they stay ready. */
let warmed: THREE.Group | null = null, waking: Generator | null = null, settling: Generator | null = null
/** Not ready to be seen yet. */
function dark() { fade = 1; left = 0; $('#fade').style.opacity = '1'; document.body.classList.add('loading'); frames = slow = 0 }
function warm() {
  const g = warmed = new THREE.Group(), env = environment(gl, stage.mood), at = { x: 0, y: 0, z: 0, r: 2, yaw: 0 }
  new DroneView(env).add(g)
  g.add(new Swarm(env).group, new PacketView({ packets: [at], homes: [at] } as unknown as Run['world']).group)
  g.add(new THREE.Mesh(stage.weather.bolt.geometry, stage.weather.bolt.material))
  g.traverse((o) => { o.visible = true })
  post.warm(g, stage.scene, cam).catch(() => {})
}

/** Drop resolution before dropping frames. */
function tune(real: number) {
  if (real > 0.25 || document.hidden) return
  frames++; if (real > 1 / 48) slow++ // count slow frames: one long hitch says nothing about the rest
  if (frames < 90) return
  const share = slow / frames; frames = slow = 0
  if (share < 0.4) return
  if (ratio > 1.3) { ratio = Math.max(1.3, ratio * 0.85); size() } // a little sharpness goes first, then small parts, more sharpness, and last the glow
  else if (stage.detail > 0.5) stage.detail = 0.5
  else if (ratio > 1) { ratio = Math.max(1, ratio * 0.85); size() }
  else if (post.on) post.on = false
  else if (ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.85); size() }
}

show('title')
run.player.pitch = -0.04
requestAnimationFrame(frame)

// for the screenshot script
Object.assign(window, { nc: { gl, editor, get run() { return run }, begin(demo: boolean) { begin(demo); while (stage.busy) stage.build(1000) }, save, place: (p: string) => { place = p }, useBot(short = false) { bot = new Bot(run.world, run.world[short ? 'short' : 'route']) }, draw, cam, stage, post, body, racer, Figure, step(n: number) { for (let i = 0; i < n; i++) { if (bot?.led && i % 2 === 0) guide.update(run.player, DT * 2, 0, 0, AHEAD); if (bot) run.step(bot.step(run.player)); rival?.step(run); eye.update(run.player, DT, cam, feet.copy(run.player.pos as THREE.Vector3), save); body.update(run.player, DT, cam, feet, eye.phase); run.player.events.length = 0 } }, stop() { state = 'pause' } } })
