// The heist: jobs across the district. Choose a package, carry it to the ring that lights up, and keep moving:
// it calls out where you are every few seconds, and the drones come to look.
import { DT, HEIST as H, NIGHTS, PACKET } from './config'
import { district } from './district'
import { Drone } from './drone'
import { kit, type Owned } from './kit'
import { Run } from './run'
import type { Input } from './player'

export type Terms = 'unseen' | 'clean' | 'quiet' | 'shake'
/** What a contract asks, in the player's words. */
export const TERMS: Record<Terms, string> = { unseen: 'Don’t get spotted', clean: 'Don’t fall', quiet: 'Keep the trace under half', shake: 'Lose a drone' }
export interface Offer { n: number; pay: number; hard: boolean }
export interface Cargo extends Offer { home: number; par: number; left: number; terms: Terms; kept: boolean; falls: number }
export interface Paid { base: number; fast: number; bonus: number; total: number }

export class Heist extends Run {
  offers: Offer[] = []
  cargo: Cargo | null = null
  jobs = 0 // jobs delivered
  cash = 0
  strikes = 0
  kept = 0 // contracts kept
  /** for this step only */
  paid: Paid | null = null
  pinged = false
  /** which night it is: a place in NIGHTS */
  tier = 0
  get night() { return NIGHTS[this.tier] ?? NIGHTS[0] } // asked for once before there is anything set
  private next = 0
  private rnd: () => number

  constructor(rnd: () => number = Math.random, owned: Owned = {}, tier = 0) { super(district(true), false); this.rnd = rnd; this.wear(owned, tier) }
  /** Put on what you own, and start the night over. */
  wear(owned: Owned, tier = this.tier) { this.tier = tier; this.player.kit = kit(owned); this.seen = this.player.kit.seen; this.restart() }
  /** How many more times they can catch you before it is over. */
  get chances() { return this.player.kit.strikes - this.strikes }
  restart() { super.restart(); if (this.offers) this.begin() } // the first call comes before there is anything to set
  private begin() {
    this.over = ''; this.jobs = this.cash = this.strikes = this.kept = 0
    this.cargo = null; this.paid = null; this.pinged = false; this.deal(); this.release()
  }

  /** How many drones are up: more as the night goes on. */
  protected get eyes() { return Math.min(this.world.patrols.length, this.night.most, this.night.drones + Math.floor((this.jobs ?? 0) / 2)) }

  /** Two to choose from: one that is simply there, and one that takes some doing and pays for it. */
  private deal() {
    const p = this.player.pos, w = this.world
    const pick = (hard: boolean): Offer => {
      const all = w.packets.map((k, n) => ({ n, hard: !!k.via, d: Math.hypot(k.x - p.x, k.z - p.z) })).filter((k) => k.hard === hard && k.n !== this.offers.find((o) => o.hard === hard)?.n)
      let near = all.filter((k) => k.d > H.near && k.d < H.far)
      if (!near.length) near = all.sort((a, b) => Math.abs(a.d - H.far) - Math.abs(b.d - H.far)).slice(0, 2)
      const n = near[Math.floor(this.rnd() * near.length)].n
      return { n, hard, pay: Math.round(((hard ? H.hard : H.pay) * (1 + H.rise * this.jobs) * this.night.pay) / 10) * 10 }
    }
    this.offers = [pick(false), pick(true)]
  }

  step(i: Input) {
    this.paid = null; this.pinged = false
    if (this.over) { super.step(i); this.caught = false; return }
    super.step(i)
    const c = this.cargo
    if (!c) return
    c.left = Math.max(0, c.left - DT)
    if (c.terms === 'quiet' && this.trace >= 0.5) c.kept = false
    for (const d of this.drones) {
      if (c.terms === 'unseen' && d.events.includes('spot')) c.kept = false
      if (c.terms === 'shake' && d.events.includes('lost')) c.kept = true
    }
    if ((this.next -= DT) <= 0) this.ping()
  }

  /** The package calls out, and whichever drones are nearest and idle come to where it was. */
  private ping() {
    const p = this.player.pos, away = (d: { pos: { x: number; z: number } }) => Math.hypot(d.pos.x - p.x, d.pos.z - p.z)
    this.pinged = true; this.next = Math.max(H.pingLeast, H.ping - H.pingRise * this.jobs) - this.night.call + this.player.kit.ping
    this.drones.filter((d) => d.mind === 'patrol').sort((a, b) => away(a) - away(b)).slice(0, this.night.send + (this.jobs >= 3 ? 1 : 0)).forEach((d) => d.call(p))
  }

  protected carry() {
    const p = this.player, w = this.world, c = this.cargo
    this.rest()
    if (!c) {
      for (const o of this.offers) {
        const k = w.packets[o.n], up = k.y - p.pos.y
        if (Math.hypot(k.x - p.pos.x, k.z - p.pos.z) >= PACKET.reach || up <= -1.6 || up >= PACKET.up) continue
        const far = w.homes.map((h, n) => ({ n, d: Math.hypot(h.x - k.x, h.z - k.z) })).sort((a, b) => a.d - b.d).filter((h, i, all) => h.d > this.night.trip || i === all.length - 1)
        const h = far[Math.floor(this.rnd() * Math.min(2, far.length))], par = H.grace + h.d / H.pace
        const terms = (['unseen', 'clean', 'shake', ...(this.trace < 0.3 ? ['quiet'] : [])] as Terms[]), t = terms[Math.floor(this.rnd() * terms.length)]
        this.cargo = { ...o, home: h.n, par, left: par, terms: t, kept: t !== 'shake', falls: 0 }
        this.took = o.n; this.next = H.first
        return
      }
      return
    }
    const h = w.homes[c.home]
    if (Math.hypot(h.x - p.pos.x, h.z - p.pos.z) > h.r || Math.abs(h.y - p.pos.y) > 1.5) return
    const base = Math.round(c.pay * Math.max(0.4, 1 - H.dent * c.falls)), fast = Math.round(c.pay * H.fast * (c.left / c.par)), bonus = c.kept ? Math.round(c.pay * H.terms) : 0
    this.paid = { base, fast, bonus, total: base + fast + bonus }
    this.cash += this.paid.total; this.jobs++; if (c.kept) this.kept++
    this.gave = 1; this.home = c.home; this.cargo = null
    if (this.jobs >= this.night.length) { this.over = 'done'; return }
    this.deal()
    // word gets round: one more joins, from the far side of town
    while (this.drones.length < this.eyes) this.drones.push(this.fresh(this.drones.length))
  }

  /** Starting its round wherever that is farthest from you, so none appears overhead. */
  protected fresh(i: number) {
    const p = this.player.pos, r = this.world.patrols[i], far = r.map((o) => Math.hypot(o.x - p.x, o.z - p.z)), k = far.indexOf(Math.max(...far))
    const d = new Drone(this.world, [...r.slice(k), ...r.slice(0, k)]); d.patience = this.player.kit.shake * this.night.look; return d
  }

  protected hunt() {
    super.hunt()
    this.trace = Math.max(this.trace, H.floor * this.jobs) // they never quite forget
  }

  respawn() {
    if (this.caught) {
      this.strikes++; this.cargo = null
      if (this.chances <= 0) { this.over = 'caught'; this.falls++; return }
      const lost = this.escapes; super.respawn(); this.escapes = lost; this.deal(); return
    }
    super.respawn()
    if (this.cargo) { this.cargo.falls++; if (this.cargo.terms === 'clean') this.cargo.kept = false }
  }
}
