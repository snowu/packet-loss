// What shiny things reflect: the mood's sky with a few lit signs in it, baked once.
import * as THREE from 'three'
import type { Mood } from './mood'

let maker: THREE.PMREMGenerator | null = null
const made = new Map<Mood, THREE.Texture>()
export function environment(gl: THREE.WebGLRenderer, m: Mood) {
  const old = made.get(m)
  if (old) return old
  const s = new THREE.Scene(), c = (n: number, k = 1) => new THREE.Color(n).multiplyScalar(k), g = new THREE.SphereGeometry(40, 32, 16), p = g.attributes.position, col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 40, k = y < 0 ? c(m.deep, 0.35).lerp(c(m.sky[0], 0.6), Math.max(0, 1 + y * 1.5)) : c(m.sky[0], 1.1).lerp(c(m.sky[2], 1.3), Math.min(1, y * 2))
    k.toArray(col, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const box = new THREE.BoxGeometry(1, 1, 1)
  const put = (color: THREE.Color, x: number, y: number, z: number, w: number, h: number) => { const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color })); b.position.set(x, y, z); b.scale.set(w, h, w); s.add(b) }
  put(c(m.neon[0], 4), 16, 5, -8, 3, 7); put(c(m.neon[3], 4.5), -16, 3, -10, 3, 9); put(c(m.neon[1], 4), -10, 8, 14, 4, 3); put(c(m.neon[4], 4), 12, 2, 14, 3, 8)
  put(c(m.key, 10), m.keyDir[0] * 26, m.keyDir[1] * 26, m.keyDir[2] * 26, 7, 7); put(c(0xffffff, 1.6), 0, 30, 0, 22, 1)
  const t = (maker ??= new THREE.PMREMGenerator(gl)).fromScene(s, 0.02, 0.1, 100, { size: 128 }).texture
  g.dispose(); box.dispose(); made.set(m, t)
  return t
}
