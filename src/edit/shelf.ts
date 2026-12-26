// Where your own courses are kept: in this browser, apart from the rest of the save.
import { blank, clean, KINDS, called, MOST, type Plan } from '../sim/plan'

const KEY = 'packet-loss-courses'
export class Shelf {
  plans: Plan[] = []
  /** false when the browser would not take the last save */
  kept = true
  constructor() {
    try {
      const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Plan[]
      this.plans = all.filter((p) => p && typeof p.id === 'string' && p.start && Array.isArray(p.pieces)).map((p) => ({ id: p.id.replace(/\W/g, ''), name: called(p.name), start: p.start, pieces: p.pieces.filter((q) => KINDS.includes(q?.k)).slice(0, MOST).map(clean) }))
    } catch { /* private window, or nothing there */ }
  }
  id() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36) }
  find(id: string) { return this.plans.find((p) => p.id === id) }
  fresh() { let n = this.plans.length + 1; while (this.plans.some((p) => p.name === `Course ${n}`)) n++; return blank(this.id(), `Course ${n}`) }
  put(p: Plan) { const i = this.plans.findIndex((q) => q.id === p.id); if (i < 0) this.plans.unshift(p); else this.plans[i] = p; this.save() }
  drop(id: string) { this.plans = this.plans.filter((p) => p.id !== id); this.save() }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.plans)); this.kept = true } catch { this.kept = false } }
}
