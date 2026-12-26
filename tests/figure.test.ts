import * as THREE from 'three'
import { expect, test } from 'vitest'
import { DT } from '../src/sim/config'
import { spire } from '../src/sim/levels'
import { needle } from '../src/sim/needle'
import { record, Rival } from '../src/sim/rival'
import { Run } from '../src/sim/run'
import { beacon } from '../src/sim/beacon'
import { deadair } from '../src/sim/deadair'
import { spiral } from '../src/sim/spiral'
import { Figure } from '../src/view/figure'

for (const [name, make] of [['the towers', spire], ['the needle', needle], ['the spiral', spiral], ['the beacon', beacon], ['dead air', deadair]] as const) test(`the rival on ${name}: no joint ever snaps, and its feet stay out of the roof`, { timeout: 60000 }, () => {
  const w = make(), r = new Rival(record(w), false, new Run(w, true)), f = new Figure({ jacket: 0, trouser: 0, light: 0 }), F = 2, dt = DT * F
  f.make(); const bones = (f as unknown as { runner: { bones: THREE.Bone[] } }).runner.bones, was = bones.map(() => new THREE.Quaternion()), hips = new THREE.Vector3(), p = new THREE.Vector3()
  let worst = 0, what = '', deep = 0, float = 0, jump = 0, grounded = 0
  for (let n = 0; n * dt < r.trail.time - 0.1; n++) {
    r.at = n * dt; const a = r.where(), b = r.where(0.05), d = r.doing()
    f.group.position.set(a.x, a.y, a.z); f.update(dt, d, { x: (b.x - a.x) * 20, y: (b.y - a.y) * 20, z: (b.z - a.z) * 20 }, 0); f.group.updateMatrixWorld(true)
    bones.forEach((o, i) => { const q = o.quaternion, by = n > 2 ? q.angleTo(was[i]) / dt / Math.PI * 180 : 0; if (by > worst) { worst = by; what = `${o.name} ${d.act} at ${r.at.toFixed(2)}` } was[i].copy(q) })
    if (n > 2) jump = Math.max(jump, bones[0].position.distanceTo(hips) / dt); hips.copy(bones[0].position)
    if (d.act === 'run' && Math.abs(b.y - a.y) < 0.02) { let low = 9; for (const i of [12, 15]) { bones[i].getWorldPosition(p); low = Math.min(low, p.y - a.y) } grounded++; if (low < 0.06) deep++; if (low > 0.32) float++ }
  }
  console.log(`# ${name}: fastest joint ${worst.toFixed(0)} deg/s (${what}), hips ${jump.toFixed(1)} m/s, deep ${deep}, float ${float} of ${grounded}`)
  expect(worst).toBeLessThan(2600); expect(jump).toBeLessThan(9); expect(deep / grounded).toBeLessThan(0.03); expect(float / grounded).toBeLessThan(0.05)
})
