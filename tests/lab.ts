// The lab: plays the real movement code to find where each move stops working. Writes docs/LIMITS.md (npm run limits).
import { AIR, BODY, DT, GRAB, LAND, RUN, SLIDE, VAULT, WALL } from '../src/sim/config'
import { Bot } from '../src/sim/bot'
import { down } from '../src/sim/down'
import { course, spire, stack } from '../src/sim/levels'
import { needle } from '../src/sim/needle'
import { relay } from '../src/sim/relay'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { works } from '../src/sim/works'
import { idle, Player, type Ev, type Input } from '../src/sim/player'
import { World } from '../src/sim/world'

type Hand = (p: Player, t: number, n: number) => Partial<Input>
interface Seen { type: Ev['type']; n: number; t: number; f: number; r: number; y: number; v: number }
/** Forward is f (north), right is r. */
function play(build: (s: ReturnType<World['section']>, w: World) => void, set: (p: Player) => void, hand: Hand, secs: number, stop?: (e: Seen[], p: Player) => boolean) {
  const w = new World(); build(w.section(0, 0, 0, 0), w)
  const p = new Player(w), seen: Seen[] = []; set(p)
  let t = 0
  for (let n = 0; t < secs; n++, t = n * DT) {
    p.step({ ...idle(), y: 1, ...hand(p, t, n) })
    for (const e of p.events.splice(0)) seen.push({ type: e.type, n: e.n, t, f: -p.pos.z, r: p.pos.x, y: p.pos.y, v: p.speed })
    if (stop?.(seen, p)) break
  }
  return { p, seen, t }
}
/** The last value that works, going up from one that does. */
function most(lo: number, hi: number, ok: (v: number) => boolean, fine = 0.01) { if (!ok(lo)) return NaN; while (hi - lo > fine) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m } return lo }
const frames = (s: number) => Math.round(s / DT)

// ---- leaps ----
type From = 'run' | 'slide'
/** One leap over a gap, pressed `k` steps before the edge (after it, if below 0). How it ended. */
export function leap(gap: number, rise: number, v: number, k: number, from: From) {
  let off = false
  const { seen } = play((s) => { s.box(-9, 9, -30, 0, -40, 0, 'tower'); s.box(-9, 9, gap, gap + 60, -40, rise, 'tower') }, (p) => { p.spawn(0, 0, k * DT * v + 0.6 * v * (from === 'slide' ? 0.6 : 0.1), 0, v) }, (p) => {
    if (!off && (p.grounded || p.mode === 'slide')) { const s = p.speed || 1; p.vel.x *= v / s; p.vel.z *= v / s } // hold the speed being asked about up to the edge
    const go = !off && -p.pos.z >= -k * DT * v - 1e-6
    if (go) off = true
    return { jump: off, jumpHit: go, down: from === 'slide' && !off, downHit: from === 'slide' && p.t <= DT * 1.5 && p.mode === 'ground' && !off }
  }, 6, (e, p) => p.pos.y < rise - 6 || e.some((q) => q.f > 1 && /^(land|vault|grab|climb|hard|roll|slide)$/.test(q.type)))
  return seen.find((q) => q.f > gap - 2.6 && /^(land|vault|grab|hard|roll|slide)$/.test(q.type))?.type ?? ''
}
/** How long the press may be out and still make it, in seconds. */
function room(gap: number, rise: number, v: number, from: From, feet: boolean) {
  let n = 0
  for (let k = frames(0.6); k >= -frames(0.16); k--) { const e = leap(gap, rise, v, k, from); if (feet ? /land|hard|slide|roll/.test(e) : e) n++ }
  return n * DT
}
const RISES = [1, 0, -2, -4], SPEEDS: [number, From][] = [[6.2, 'run'], [8, 'run'], [10, 'run'], [11.6, 'run'], [12.6, 'slide'], [14.5, 'slide']]
export const gapFor = (rise: number, v: number, from: From, secs: number, feet = false) => most(1, 30, (g) => room(g, rise, v, from, feet) >= secs, 0.05)

// ---- the rest ----
const apex = (hold: number, up: 'run' | 'slide') => { let top = 0; play((s) => s.roof(-9, 9, -30, 90, 0), (p) => p.spawn(0, 0, 0, 0, 10), (p, t) => { top = Math.max(top, p.pos.y); const at = up === 'slide' ? 0.3 : 0; return { down: up === 'slide' && t < at, downHit: up === 'slide' && t === 0, jumpHit: Math.abs(t - at) < DT / 2, jump: t >= at && t < at + hold } }, 1.6); return top }
/** The highest thing you can get on top of, running at it, pressing jump at the best moment and holding it. */
const height = (hold: boolean, types: RegExp) => most(0.6, 9, (h) => { for (let k = 0; k < 80; k += 2) { const { p, seen } = play((s) => { s.box(-9, 9, -30, 10, -9, 0); s.box(-9, 9, 10, 30, -9, h) }, (q) => q.spawn(0, 0, 0, 0, 10), (_, t, n) => ({ jumpHit: n === k, jump: n >= k && (hold || t < k * DT + 0.03) }), 4, (_, q) => q.pos.y > h - 0.02 && q.grounded); if (p.grounded && p.pos.y > h - 0.02 && !seen.some((e) => e.type === 'climb' && !types.test('climb'))) return true } return false }, 0.02)
const drop = (roll: boolean) => most(1, 40, (h) => { const { seen } = play((s) => s.roof(-60, 60, -60, 90, 0), (p) => p.spawn(0, h, 0, 0, 6), (p) => ({ downHit: roll && p.vel.y < 0 && p.pos.y < 1.4 && p.pos.y > 0.2 && !p.grounded }), 6, (e) => e.length > 0); return seen[0]?.type !== 'hard' }, 0.05)
const rollRoom = (h: number) => { let n = 0; for (let k = 0; k < 160; k++) { const { seen } = play((s) => s.roof(-60, 60, -60, 90, 0), (p) => p.spawn(0, h, 0, 0, 6), (_, _t, i) => ({ downHit: i === k }), 4, (e) => e.some((q) => q.type === 'hard' || q.type === 'roll')); if (seen.some((e) => e.type === 'roll')) n++ } return n * DT }

function wall(v: number) {
  let from = NaN, y0 = 0, on = 0, y = 0, at = 0, top = 0
  play((s) => { s.box(-9, 0.9, -30, 0, -9, 0); s.box(1, 2, -5, 90, -60, 40) }, (p) => p.spawn(0.35, 0, 0.6, -0.12, v), (p, t) => { if (p.mode === 'wall') { if (from !== from) { from = -p.pos.z; y0 = p.pos.y } on = -p.pos.z - from; y = p.pos.y; at = p.t; top = Math.max(top, y) } return { jumpHit: t === 0, jump: t < 0.5 } }, 4, (_, p) => from === from && p.mode !== 'wall')
  return { on, y0, y, at, top }
}
/** The widest street you can kick across, from one wall to the next, or to a roof as high as you started. */
const across = (what: 'wall' | 'straight') => most(1.5, 20, (g) => { for (const kick of [0.3, 0.5, 0.7, 0.9, 1.1]) for (const look of what === 'wall' ? [0.3, 0.6, 0.9] : [0]) { let t0 = -1
  const { seen } = play((s) => { s.box(-9, 0.9, -30, 0, -60, 0); s.box(1, 2, -5, 90, -60, 40); s.box(1 - g - 1, 1 - g, 3, 90, -60, what === 'wall' ? 40 : 0) ; if (what === 'straight') s.box(1 - g - 30, 1 - g - 1, 3, 90, -60, 0) }, (p) => p.spawn(0.35, 0, 0.6, -0.12, 10), (p, t) => {
    if (p.mode === 'wall' && t0 < 0) t0 = t
    const at = (q: number) => t0 >= 0 && t >= t0 + q && t - DT < t0 + q
    if (look && at(kick)) p.yaw = look
    return { jumpHit: t === 0 || at(kick + 0.02), jump: t < 0.5 || (t0 >= 0 && t >= t0 + kick), turnHit: what === 'straight' && at(kick) }
  }, 5, (e, p) => p.pos.y < -5 || e.some((q, i) => i > 0 && q.r < 0.2 && /wall$|land|vault|grab|climb/.test(q.type)))
  if (seen.some((e) => e.r < 1 - g + 1.2 && (what === 'wall' ? /wall$|climb/ : /land|vault|grab|climb/).test(e.type) && e.type !== 'jump' && seen.some((q) => q.type === 'walljump' && q.t < e.t))) return true } return false }, 0.05)
/** The steepest angle at which running into a wall still becomes a wall run, in degrees. */
const slant = () => most(5, 89, (deg) => { const a = (deg * Math.PI) / 180, { seen } = play((s) => { s.box(-30, 0.9, -60, 60, -9, 0); s.box(1, 2, -60, 60, -60, 40) }, (p) => p.spawn(-0.2, 0, 0, -a, 10), (_, t) => ({ jumpHit: t === 0, jump: true }), 1.5, (e) => e.some((q) => /wall|climb/.test(q.type))); return seen.some((e) => e.type === 'wall') }, 0.5)
/** How early and late you may turn into an outside corner, in seconds round the moment the wall ends. */
function corner() {
  const ok = (k: number) => { let n = 0, edge = -1; const probe = play((s) => { s.box(-9, 0.9, -30, 0, -9, 0); s.box(1, 14, -5, 10, -60, 40) }, (p) => p.spawn(0.35, 0, 0.6, -0.12, 10), (p, t) => { const f = -p.pos.z; if (edge < 0 && f >= 10) edge = t; if (f >= 10 + k * DT * 10) p.yaw = -Math.PI / 2; n++; return { jumpHit: t === 0, jump: t < 0.5 } }, 3, (e) => e.filter((q) => q.type === 'wall').length > 1); return probe.seen.filter((q) => q.type === 'wall').length > 1 }
  let a = 0, b = 0; const lo = -frames(0.5); while (b < 60 && ok(b + 1)) b++; while (a > lo && ok(a - 1)) a--
  return { late: b * DT, early: -a * DT, any: a <= lo }
}
/** Pressing jump this long before a waist-high thing vaults it clean. */
const cleanRoom = (v: number) => { let n = 0; for (let k = 0; k < 90; k++) { const { seen } = play((s) => { s.roof(-9, 9, -30, 60, 0); s.box(-9, 9, 8, 8.8, 0, 1) }, (p) => p.spawn(0, 0, 0, 0, v), (_, _t, i) => ({ jumpHit: i === k }), 2, () => false); if (seen[0]?.type === 'vault' && seen.some((e) => e.type === 'vault' && e.n >= 2)) n++ } return n * DT }
const under = (v: number) => { const { seen, p } = play((s) => s.roof(-9, 9, -30, 90, 0), (q) => q.spawn(0, 0, 0, 0, v), (_, t) => ({ downHit: t === 0, down: true }), 6, (_, q) => q.mode === 'ground' && q.t > 0 && -q.pos.z > 1); return { v: seen[0].v, f: -p.pos.z } }

// ---- what follows what ----
/** From inside one move, what a key does: the events that follow, and the speed after. */
const STATES: Record<string, { build: (s: ReturnType<World['section']>, w: World) => void; set: (p: Player) => void; lead: Hand; ready: (p: Player) => boolean }> = {
  Running: { build: (s) => s.roof(-30, 30, -30, 90, 0), set: (p) => p.spawn(0, 0, 0, 0, 10), lead: () => ({}), ready: (p) => p.t > 0.1 },
  Sliding: { build: (s) => s.roof(-30, 30, -30, 90, 0), set: (p) => p.spawn(0, 0, 0, 0, 10), lead: (_, t) => ({ downHit: t === 0, down: true }), ready: (p) => p.mode === 'slide' && p.t > 0.15 },
  Vaulting: { build: (s) => { s.roof(-30, 30, -30, 90, 0); s.box(-9, 9, 4, 4.8, 0, 1) }, set: (p) => p.spawn(0, 0, 0, 0, 10), lead: () => ({}), ready: (p) => p.mode === 'vault' && p.t > 0.1 },
  Rolling: { build: (s) => s.roof(-60, 60, -30, 90, 0), set: (p) => p.spawn(0, 8, 0, 0, 10), lead: (p) => ({ downHit: !p.grounded && p.pos.y < 1.5 }), ready: (p) => p.rollT > 0 && p.rollT < 0.5 },
  'In the air': { build: (s) => s.roof(-60, 60, -30, 90, 0), set: (p) => p.spawn(0, 0, 0, 0, 10), lead: (_, t) => ({ jumpHit: t === 0, jump: true }), ready: (p) => p.mode === 'air' && p.t > 0.3 },
  'On a wall': { build: (s) => { s.box(-90, 0.9, -30, 0, -9, 0); s.box(1, 2, -5, 90, -60, 40); s.box(-90, 0.9, 0, 90, -9, -3) }, set: (p) => p.spawn(0.35, 0, 0.6, -0.12, 10), lead: (_, t) => ({ jumpHit: t === 0, jump: t < 0.5 }), ready: (p) => p.mode === 'wall' && p.t > 0.3 },
  'Up a wall': { build: (s) => { s.roof(-9, 9, -60, 8, 0); s.box(-9, 9, 8, 9, 0, 30) }, set: (p) => p.spawn(0, 0, -4, 0, 10), lead: (_, t) => ({ jumpHit: t === 0, jump: true }), ready: (p) => p.mode === 'climb' && p.t > 0.2 },
  'Pulling up': { build: (s) => { s.roof(-9, 9, -60, 8, 0); s.box(-9, 9, 8, 60, 0, 3) }, set: (p) => p.spawn(0, 0, -4, 0, 10), lead: (_, t) => ({ jumpHit: t === 0, jump: true }), ready: (p) => p.mode === 'grab' && p.t > 0.1 },
  'On a cable': { build: (s) => { s.roof(-9, 9, -30, 0, 0); s.roof(-30, 30, 0, 90, -5); s.zip(0, -2, 3, 0, 60, 0) }, set: (p) => p.spawn(0, 0, 3, 0, 10), lead: (_, t) => ({ jumpHit: t === 0, jump: true }), ready: (p) => p.mode === 'zip' && p.t > 0.3 },
}
const NAMES: Partial<Record<Ev['type'], string>> = { jump: 'jump', slide: 'slide', wall: 'wall run', walljump: 'kick off', climb: 'climb', grab: 'catch the ledge', land: 'land', roll: 'roll', hard: 'land badly', vault: 'vault', zipoff: 'let go', turn: 'turn round' }
function then(state: string, key: 'jump' | 'down' | 'turn') {
  const s = STATES[state]; let at = -1, was = '', free = -1, legs = false
  const { seen } = play(s.build, s.set, (p, t) => {
    if (at < 0 && s.ready(p)) { at = t; was = p.mode; return { jumpHit: key === 'jump', jump: key === 'jump', downHit: key === 'down', down: key === 'down', turnHit: key === 'turn' } }
    if (at >= 0 && free < 0 && p.mode !== was && t < at + 0.03) free = t
    if (at >= 0 && t < at + 0.03 && p.tuck) legs = true
    return at < 0 ? s.lead(p, t, 0) : { jump: key === 'jump' && t < at + 0.4, down: key === 'down' && t < at + 0.5 }
  }, 4, (e) => at >= 0 && e.some((q) => q.t >= at && q.type !== 'land'))
  const e = seen.find((q) => q.t >= at && q.type !== 'land' && q.t < at + 0.6)
  if (e?.type === 'slide' && was === 'air') return 'legs up, and a slide if still held on landing'
  if (e) return `${NAMES[e.type] ?? e.type}, ${e.t - at > 0.02 ? `when it ends (${(e.t - at).toFixed(2)} s later here)` : 'at once'}`
  return free >= 0 ? 'let go, at once' : legs ? 'legs up' : 'nothing'
}

// ---- the courses, press by press ----
const copy = <T extends object>(o: T): T => { const c = Object.assign(Object.create(Object.getPrototypeOf(o)), o); for (const k of ['pos', 'prev', 'vel', 'wall', 'script', 'hold', 'zipOff', 'bend'] as const) { const v = (c as Record<string, unknown>)[k]; if (v && typeof v === 'object') (c as Record<string, unknown>)[k] = { ...v } } c.events = []; return c }
/** For each press the bot makes on a course: how much sooner and later it could have come, up to a quarter of a second. */
export function presses(w: World, way: World['route'], long = 120) {
  const p = new Player(w), bot = new Bot(w, way), out: { n: number; act: string; soon: number; late: number; f: string }[] = []
  p.spawn(w.start.x, w.start.y, w.start.z, w.start.yaw)
  const back: { p: Player; b: Bot; n: number }[] = []
  for (let t = 0, i = 0; t < long && bot.n < way.length; t += DT, i++) {
    if (i % 6 === 0) { back.push({ p: copy(p), b: copy(bot), n: bot.n }); if (back.length > 14) back.shift() }
    const n = bot.n; p.step(bot.step(p)); p.events.length = 0
    if (bot.n === n || !/jump|hop|slide|kick|turn|let/.test(way[n].act)) continue
    const from = back.find((q) => q.n === n && true) ?? back[back.length - 1]
    const ok = (by: number) => {
      const q = copy(from.p), b = copy(from.b); let low = Infinity
      for (let k = n; k < Math.min(way.length, n + 4); k++) low = Math.min(low, way[k].y)
      for (let u = 0; u < 9 && b.n < Math.min(way.length, n + 3); u += DT) { b.early = b.n === n ? by : 0; q.step(b.step(q)); if (q.pos.y < low - 7 || q.events.some((e) => e.type === 'hard' || e.type === 'bonk')) return false; q.events.length = 0 }
      return b.n >= Math.min(way.length, n + 3)
    }
    if (!ok(0)) continue
    let soon = 0, late = 0
    while (soon < 0.25 && ok(soon + 2 * DT)) soon += 2 * DT
    while (late < 0.25 && ok(-(late + 2 * DT))) late += 2 * DT
    out.push({ n, act: way[n].act, soon, late, f: `${way[n].x.toFixed(0)}, ${way[n].y.toFixed(0)}, ${way[n].z.toFixed(0)}` })
  }
  return out
}

const m = (v: number) => v.toFixed(1), s2 = (v: number) => v.toFixed(2), kmh = (v: number) => Math.round(v * 3.6)
export function limits() {
  const out: string[] = [], row = (...c: (string | number)[]) => out.push(`| ${c.join(' | ')} |`)
  out.push('# The limits', '', 'Every number here is measured by playing the real movement code (`tests/lab.ts`), and a test fails if the game and this page disagree. Do not edit it by hand: run `npm run limits`.', '', 'Metres and seconds. A sprint is 10 m/s, which the game shows as 36 km/h.', '')
  out.push('## Leaps', '', 'The widest gap you can clear. **Limit**: one perfect press does it. **Fair**: any press within a tenth of a second does it. Both count catching the ledge.', '')
  row('Speed as you leave', ...RISES.map((r) => r > 0 ? `${r} m up` : r ? `${-r} m down` : 'level')); row('---', ...RISES.map(() => '---'))
  for (const [v, from] of SPEEDS) row(`${v} m/s (${kmh(v)} km/h)${from === 'slide' ? ', out of a slide' : ''}`, ...RISES.map((r) => `${m(gapFor(r, v, from, DT))} / ${m(gapFor(r, v, from, 0.1))}`))
  out.push('', `To land a level sprint leap on your feet, without catching the edge: ${m(gapFor(0, 10, 'run', DT, true))} / ${m(gapFor(0, 10, 'run', 0.1, true))}.`, '')
  out.push('## Heights', ''); row('What', 'Metres'); row('---', '---')
  row('Walked up without a press', BODY.step); row('Vaulted, at most', VAULT.max); row('A tapped jump rises', s2(apex(0.03, 'run'))); row('A held jump rises', s2(apex(1, 'run'))); row('A held jump out of a slide rises', s2(apex(1, 'slide')))
  row('Highest ledge from a tapped jump', s2(height(false, /none/))); row('Highest ledge from a held jump, without climbing', s2(height(true, /none/))); row('Highest ledge by running up the wall', s2(height(true, /climb/)))
  row('Deepest drop without a roll', m(drop(false)))
  const deep = drop(true); row('Deepest drop with a roll', deep > 39 ? 'no limit' : m(deep)); out.push('')
  out.push('## Walls', ''); row('Speed in', 'Lasts', 'Carries you', 'Ends, against where it began'); row('---', '---', '---', '---')
  for (const v of [6.2, 8, 10, 12]) { const q = wall(v); row(`${v} m/s`, `${s2(q.at)} s`, `${m(q.on)} m`, `${m(q.y - q.y0)} m`) }
  const c = corner()
  out.push('', `- Steepest angle that still becomes a wall run: ${Math.round(slant())}° off the line of the wall. Steeper, and you climb it.`, `- Widest street you can kick across, wall to wall: ${m(across('wall'))} m. With a turn, to a roof level with the one you left: ${m(across('straight'))} m.`,
    `- Outside corners: turn into them ${c.any ? 'as early as you like' : `up to ${s2(c.early)} s before`}, and up to ${s2(c.late)} s after the wall ends. ${WALL.bends} corners in one run at most.`, '- The same wall takes you twice in one flight, the second time with half the lift. Landing, a cable, or another wall resets it.', '')
  out.push('## Timing', '', 'How long each press has.', ''); row('Press', 'Room'); row('---', '---')
  row('Jump, after running off an edge', `${s2(AIR.coyote)} s`); row('Jump, before landing', `${s2(AIR.buffer)} s`); row('Kick, after the wall ends', `${s2(WALL.coyote)} s`)
  for (const v of [8, 10, 11.6]) row(`Clean vault at ${v} m/s`, `${s2(cleanRoom(v))} s`)
  row('Roll, before landing', `${s2(rollRoom(8))} s`); out.push('')
  const u = under(10)
  out.push('## Speed', '', `- Run: ${RUN.top} m/s. A clean vault adds up to ${VAULT.cleanBoost}, as far as 11.6. A lazy one, without the press, keeps ${Math.round(VAULT.lazyKeep * 100)}%.`, `- Slide: from a sprint it starts at ${m(u.v)} and carries you ${m(u.f)} m on the flat. It adds speed again ${SLIDE.again} s after the last one ended.`, `- Catching a ledge keeps ${Math.round(GRAB.keep * 100)}%. A bad landing keeps ${Math.round(LAND.keep * 100)}%, and slows you for ${LAND.stun} s. Nothing takes you past 14.5.`, '')
  out.push('## What follows what', '', `A press is never lost: in the middle of a vault, a pull-up or a roll it waits for the end, and the last one pressed wins. Only Jump in the first ${VAULT.late} s of a vault is different: it makes the vault a clean one. A kick in the middle of a turn goes where the turn is going.`, '')
  row('While', 'Jump', 'Slide', 'Turn'); row('---', '---', '---', '---')
  for (const k of Object.keys(STATES)) row(k, then(k, 'jump'), then(k, 'down'), then(k, 'turn'))
  out.push('', '## The courses, press by press', '', 'How much room each press on the way leaves, sooner and later added up, with everything else done well. Counted up to half a second. These are the tightest.', '')
  row('Course', 'Presses', 'Under 0.1 s', 'Under 0.2 s', 'The five tightest'); row('---', '---', '---', '---', '---')
  const NICE: Record<string, string> = { hop: 'vault', slide: 'slide', jump: 'jump', kick: 'climb and kick', turn: 'turn and kick', let: 'let go' }
  for (const [name, make, way] of [['The way down', down, 'route'], ['Rooftops', course, 'route'], ['The works', works, 'route'], ['The works, high way', works, 'short'], ['The towers', spire, 'route'], ['The towers, short ways', spire, 'short'], ['The stack', stack, 'route'], ['The spiral', spiral, 'route'], ['The spiral, straight up', spiral, 'short'], ['The beacon', beacon, 'route'], ['The beacon, straight up', beacon, 'short'], ['The relay', relay, 'route'], ['The relay, short way', relay, 'short'], ['The needle', needle, 'route'], ['Dead air', deadair, 'route']] as const) {
    const w = make(), all = presses(w, w[way]).map((q) => ({ ...q, all: q.soon + q.late })).sort((a, b) => a.all - b.all)
    const near = (n: number) => { const o = w[way][n]; let g = w.gates[0], d = Infinity; for (const q of w.gates) { const e = Math.hypot(q.x - o.x, q.z - o.z) + Math.abs(q.y - o.y); if (e < d) { d = e; g = q } } return g.name }
    row(name, all.length, all.filter((q) => q.all < 0.1).length, all.filter((q) => q.all < 0.2).length, all.slice(0, 5).map((q) => `${NICE[q.act]} near ${near(q.n)} ${s2(q.all)}`).join('; '))
  }
  return out.join('\n') + '\n'
}
