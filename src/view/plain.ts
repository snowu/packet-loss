// A course as bare shapes in a void: what the editor shows, and what a course made in it is run in.
import * as THREE from 'three'
import type { Piece, Plan } from '../sim/plan'
import type { Solid, World } from '../sim/world'
import { RED } from './scene'

const COLOR: Partial<Record<Solid['look'], number>> = { tower: 0x5c62a0, prop: 0x8b86bd, duct: 0x413e6c, fence: 0x77739f, wall: 0x6c5f96, red: RED, slope: 0x3f9ab8, glass: 0x3f9ab8 }
const UP = new THREE.Vector3(0, 1, 0)

/** Painted with a ruler: a faint line every metre, a stronger one every five. */
function ruled() {
  const m = new THREE.MeshLambertMaterial()
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 at = vec4(transformed, 1.); vec3 face = objectNormal;
      #ifdef USE_INSTANCING
        at = instanceMatrix * at; face = mat3(instanceMatrix) * (face / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])));
      #endif
      vAt = (modelMatrix * at).xyz; vFace = normalize(mat3(modelMatrix) * face);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; varying vec3 vFace;
      float rule(float x, float every, float wide){ float d = abs(fract(x / every + .5) - .5) * every, f = fwidth(x); return (1. - smoothstep(wide, wide + f * 1.4, d)) * (1. - smoothstep(every * .18, every * .5, f)); }`)
      .replace('#include <opaque_fragment>', `
        vec3 a = abs(vFace); float g = 0.;
        if (a.y > .5) g = max(max(rule(vAt.x, 1., .012), rule(vAt.z, 1., .012)) * .35, max(rule(vAt.x, 5., .03), rule(vAt.z, 5., .03)) * .8);
        else { float s = a.x > a.z ? vAt.z : vAt.x; g = max(max(rule(s, 1., .012), rule(vAt.y, 1., .012)) * .3, max(rule(s, 5., .03), rule(vAt.y, 5., .03)) * .6); }
        float red = step(diffuseColor.g * 3., diffuseColor.r);
        outgoingLight += diffuseColor.rgb * red * .62; outgoingLight = mix(outgoingLight, outgoingLight * 1.5 + .05, g);
        #include <opaque_fragment>`)
  }
  return m
}

const EDGES: [number, number, number][] = []
for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) for (const i of [a, b]) EDGES.push([i & 1 ? 0.5 : -0.5, i & 4 ? 1 : 0, i & 2 ? 0.5 : -0.5])

/** What was clicked on: a piece by its number, or the start (-1). */
export interface Pick { piece: number; at: THREE.Vector3; up: boolean; n: THREE.Vector3 }

export class Plain {
  group = new THREE.Group()
  private bin: { dispose(): void }[] = []
  private box = new THREE.BoxGeometry(1, 1, 1)
  private solid = ruled()
  private line = new THREE.LineBasicMaterial({ vertexColors: true })
  private red = new THREE.MeshBasicMaterial({ color: RED })
  private mark = new THREE.MeshBasicMaterial({ color: 0x2fe9f5, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  private unseen = new THREE.MeshBasicMaterial({ visible: false })
  private targets: { mesh: THREE.Object3D; piece: (instance: number) => number }[] = []
  private signs = new Map<string, THREE.SpriteMaterial>()
  private ray = new THREE.Raycaster()
  private at = new THREE.Matrix4()

  /** `labels`: say which checkpoint is which, and show the start. */
  show(plan: Plan, w: World, owner: number[], labels: boolean) {
    this.clear()
    const flat = w.solids.map((s, i) => ({ s, i })).filter(({ s }) => !s.slope), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color()
    const boxes = new THREE.InstancedMesh(this.box, this.solid, Math.max(1, flat.length)); boxes.count = flat.length
    const pts: number[] = [], cols: number[] = []
    const edge = (s: Solid, top: (z: number) => number, color: number) => {
      c.setHex(color)
      for (const [x, y, z] of EDGES) {
        const lx = x * s.hx * 2, lz = z * s.hz * 2, dim = y ? 1 : 0.15
        pts.push(s.x + lx * s.c + lz * s.s, y ? top(lz) + 0.004 : s.y, s.z - lx * s.s + lz * s.c); cols.push(c.r * dim, c.g * dim, c.b * dim)
      }
    }
    flat.forEach(({ s }, n) => {
      boxes.setMatrixAt(n, m.compose(new THREE.Vector3(s.x, s.y + s.h / 2, s.z), q.setFromAxisAngle(UP, s.yaw), new THREE.Vector3(s.hx * 2, s.h, s.hz * 2)))
      boxes.setColorAt(n, c.setHex(COLOR[s.look] ?? 0x8b86bd))
      edge(s, () => s.y + s.h, s.look === 'red' ? 0xff9a80 : s.look === 'tower' ? 0x2fe9f5 : 0xb9b2ff)
    })
    boxes.castShadow = boxes.receiveShadow = true; boxes.computeBoundingSphere()
    this.group.add(boxes); this.bin.push(boxes); this.targets.push({ mesh: boxes, piece: (n) => owner[flat[n].i] })
    w.solids.forEach((s, i) => {
      if (!s.slope) return
      const g = new THREE.BoxGeometry(s.hx * 2, 1, s.hz * 2), p = g.attributes.position
      for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) > 0 ? s.h + s.slope * p.getZ(k) : 0)
      g.computeVertexNormals(); const mesh = new THREE.Mesh(g, this.solidOf(COLOR.slope!)); mesh.position.set(s.x, s.y, s.z); mesh.rotation.y = s.yaw; mesh.castShadow = mesh.receiveShadow = true
      edge(s, (z) => s.y + s.h + s.slope * z, 0xbdf4ff)
      this.group.add(mesh); this.bin.push(g); this.targets.push({ mesh, piece: () => owner[i] })
    })
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
    this.group.add(new THREE.LineSegments(lg, this.line)); this.bin.push(lg)

    let z = 0, k = 0
    const checks = plan.pieces.filter((p) => p.k === 'check').length
    plan.pieces.forEach((p, i) => {
      if (p.k === 'cable') {
        const o = w.zips[z++], mid = new THREE.Vector3((o.a.x + o.b.x) / 2, (o.a.y + o.b.y) / 2, (o.a.z + o.b.z) / 2)
        for (const [r, mat] of [[0.03, this.red], [0.35, this.unseen]] as const) {
          const g = new THREE.CylinderGeometry(r, r, o.len, 6), mesh = new THREE.Mesh(g, mat); mesh.position.copy(mid); mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(o.dir.x, o.dir.y, o.dir.z))
          this.group.add(mesh); this.bin.push(g); if (r > 0.1) this.targets.push({ mesh, piece: () => i })
        }
        for (const e of [o.a, o.b]) { const g = new THREE.SphereGeometry(0.14, 12, 8), mesh = new THREE.Mesh(g, this.red); mesh.position.set(e.x, e.y, e.z); this.group.add(mesh); this.bin.push(g) }
      }
      if (p.k === 'pad') { const mesh = this.block(p, 0.12, this.red); this.targets.push({ mesh, piece: () => i }) }
      if (p.k === 'check') this.gate(p, ++k === checks, k, labels, i)
    })
    if (labels) {
      const s = plan.start, g = new THREE.ConeGeometry(0.45, 1.3, 4).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, this.mark); mesh.position.set(s.x, s.y + 0.5, s.z); mesh.rotation.y = (s.turn * Math.PI) / 180
      this.group.add(mesh); this.bin.push(g); this.targets.push({ mesh, piece: () => -1 }); this.sign('Start', s.x, s.y + 2.4, s.z)
    }
  }

  private solidOf(color: number) { const m = this.solids.get(color) ?? ruled(); m.color.setHex(color); this.solids.set(color, m); return m }
  private solids = new Map<number, THREE.MeshLambertMaterial>()

  private block(p: Piece, h: number, mat: THREE.Material) {
    const mesh = new THREE.Mesh(this.box, mat); mesh.position.set(p.x, p.y + h / 2, p.z); mesh.rotation.y = (p.turn * Math.PI) / 180; mesh.scale.set(p.w, h, p.l || 0.3)
    this.group.add(mesh); return mesh
  }

  private patch(p: Piece, last: boolean) {
    const g = new THREE.RingGeometry(p.w / 2 - 0.3, p.w / 2, 40).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, last ? this.red : this.mark); mesh.position.set(p.x, p.y + 0.03, p.z)
    this.group.add(mesh); this.bin.push(g); return mesh
  }

  private gate(p: Piece, last: boolean, n: number, labels: boolean, i: number) {
    const strip = p.l ? this.patch(p, last) : this.block({ ...p, l: 0.3 }, 0.06, last ? this.red : this.mark), yaw = (p.turn * Math.PI) / 180, c = Math.cos(yaw), s = Math.sin(yaw)
    if (!p.l) for (const e of [-1, 1]) { const post = new THREE.Mesh(this.box, last ? this.red : this.mark); post.position.set(p.x + e * p.w / 2 * c, p.y + 1.2, p.z - e * p.w / 2 * s); post.scale.set(0.1, 2.4, 0.1); this.group.add(post) }
    if (!labels) return
    const pane = new THREE.Mesh(this.box, this.unseen); pane.position.set(p.x, p.y + 1.2, p.z); pane.rotation.y = yaw; pane.scale.set(p.w, 2.4, 0.2); this.group.add(pane)
    this.targets.push({ mesh: strip, piece: () => i }, { mesh: pane, piece: () => i })
    const g = new THREE.ConeGeometry(0.35, 0.9, 4).rotateX(-Math.PI / 2), arrow = new THREE.Mesh(g, last ? this.red : this.mark); arrow.position.set(p.x - s * 1.1, p.y + 0.3, p.z - c * 1.1); arrow.rotation.y = yaw
    this.group.add(arrow); this.bin.push(g); this.sign(last ? 'Finish' : String(n), p.x, p.y + 3, p.z)
  }

  private sign(text: string, x: number, y: number, z: number) {
    let mat = this.signs.get(text)
    if (!mat) {
      const v = document.createElement('canvas'); v.width = 256; v.height = 64
      const g = v.getContext('2d')!; g.font = '700 40px "Archivo Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
      const w = g.measureText(text).width + 36; g.fillStyle = '#0b0a1e'; g.fillRect(128 - w / 2, 4, w, 56); g.fillStyle = '#fff'; g.fillText(text, 128, 34)
      mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(v), sizeAttenuation: false, depthTest: false }); this.signs.set(text, mat)
    }
    const o = new THREE.Sprite(mat); o.position.set(x, y, z); o.scale.set(0.16, 0.04, 1); o.renderOrder = 5; this.group.add(o)
  }

  /** What a ray meets first. `solid`: only things to stand on or lean against. */
  pick(ray: THREE.Ray, solid = false, skip?: Set<number>): Pick | null {
    this.group.updateMatrixWorld(); this.ray.ray.copy(ray); this.ray.far = 600
    let best: (Pick & { d: number }) | null = null
    for (const t of this.targets) {
      for (const h of this.ray.intersectObject(t.mesh, false)) {
        const piece = t.piece(h.instanceId ?? 0)
        if (skip?.has(piece) || (solid && (t.mesh as THREE.Mesh).material !== this.solid && ![...this.solids.values()].includes((t.mesh as THREE.Mesh).material as THREE.MeshLambertMaterial))) continue
        if (!best || h.distance < best.d) {
          const n = h.face?.normal.clone() ?? UP.clone()
          if (h.instanceId !== undefined && h.instanceId >= 0 && (t.mesh as THREE.InstancedMesh).isInstancedMesh) { (t.mesh as THREE.InstancedMesh).getMatrixAt(h.instanceId, this.at); const e = this.at.elements; n.set(n.x / (e[0] ** 2 + e[2] ** 2), n.y / e[5] ** 2, n.z / (e[8] ** 2 + e[10] ** 2)).transformDirection(this.at) }
          n.transformDirection(t.mesh.matrixWorld); best = { d: h.distance, piece, at: h.point.clone(), up: n.y > 0.6, n }
        }
        break
      }
    }
    return best
  }

  clear() { this.group.clear(); for (const o of this.bin.splice(0)) o.dispose(); this.targets = [] }
}
