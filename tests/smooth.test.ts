import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { DT } from '../src/sim/config'
import { course, spire } from '../src/sim/levels'
import { Run } from '../src/sim/run'
import { Eye } from '../src/view/body'

for (const [name, make, way] of [['course', course, 'route'], ['spire', spire, 'route'], ['spire shortcuts', spire, 'short']] as const) test(`the view never jolts: ${name}`, () => {
  const w = make(), run = new Run(w, true), bot = new Bot(w, w[way]), eye = new Eye(), cam = new THREE.PerspectiveCamera()
  const at = new THREE.Vector3(), last = new THREE.Vector3(), jolts: string[] = []
  let fell = 0, had = false, was = ''
  for (let n = 0; n < 120 * 70 && !run.done; n++) {
    fell = Math.max(fell * 0.9, -run.player.vel.y)
    run.step(bot.step(run.player))
    const p = run.player
    for (const e of p.events.splice(0)) { was = e.type; if (e.type === 'land') eye.hit(Math.min(2.6, e.n * 0.17)); if (e.type === 'vault') eye.hit(0.9) }
    eye.update(p, DT, cam, at.copy(p.pos as THREE.Vector3), { fov: 76, motion: 1 })
    if (had) {
      const v = cam.position.clone().sub(last).divideScalar(DT), up = Math.abs(v.y), flat = Math.hypot(v.x, v.z)
      if (up > Math.max(32, -p.vel.y + 13, fell + 13) || flat > 18.5) jolts.push(`${run.time.toFixed(2)} ${p.mode} after ${was}: ${flat.toFixed(1)} flat ${v.y.toFixed(1)} up`)
    }
    last.copy(cam.position); had = true
  }
  if (import.meta.env.VITE_LOG) console.log(jolts.join('\n'))
  expect(jolts).toEqual([])
})
