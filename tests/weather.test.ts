import { expect, test } from 'vitest'
import * as THREE from 'three'
import { MOODS } from '../src/view/mood'
import { U } from '../src/view/surface'
import { Weather } from '../src/view/weather'

const eye = new THREE.Vector3(), dt = 1 / 30
for (const [id, m] of Object.entries(MOODS)) test(`the weather over ${id} comes and goes, gently and within bounds`, () => {
  const w = new Weather(100); w.flashes = false; w.set(m)
  let lo = 9, hi = -1, was = w.rain, fog = w.fog, turns = 0, up = true, gusts = 0, blowing = false
  for (let i = 0; i < 30 * 240; i++) {
    U.uTime.value = i * dt; w.update(dt, eye, eye)
    if (i > 30 * 20) { lo = Math.min(lo, w.rain); hi = Math.max(hi, w.rain) }
    expect(Math.abs(w.rain - was)).toBeLessThan(0.02); expect(Math.abs(w.fog - fog)).toBeLessThan(0.02) // nothing switches
    if (up ? w.level > 0.7 : w.level < 0.3) { up = !up; turns++ }
    if (w.gust > 0.2 !== blowing) { blowing = !blowing; if (blowing) gusts++ }
    was = w.rain; fog = w.fog
    expect(w.fog).toBeLessThan(1.95); expect(w.light).toBeGreaterThan(0.5)
  }
  if (!m.rain) { expect(hi).toBe(0); expect(gusts).toBe(0); return }
  expect(lo).toBeLessThan(m.lull + (m.rain - m.lull) * 0.25); expect(hi).toBeGreaterThan(m.lull + (m.rain - m.lull) * 0.75)
  expect(turns).toBeGreaterThan(5); expect(gusts).toBeGreaterThan(8)
})
