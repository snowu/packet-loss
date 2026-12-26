// Modelled parts the city is dressed with, and where they go. Nothing here can be touched: it is all hung on walls,
// lies flat on the roof, or stands where nobody runs.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type G = THREE.BufferGeometry
/** One piece: a shape, how bright it is (1 takes the part's own colour), where and which way. */
const at = (g: G, tone: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
  const c = new Float32Array(g.attributes.position.count * 3).fill(tone); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv')
  return g
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const rod = (r: number, l: number, n = 8) => new THREE.CylinderGeometry(r, r, l, n)
const ring = (r: number, t: number, n = 24, s = 6) => new THREE.TorusGeometry(r, t, s, n)
const lathe = (p: [number, number][], n = 24) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n)
const tube = (p: [number, number, number][], r: number, n = 20, s = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'catmullrom', 0.1), n, r, s)
/** a bar from a to b */
const bar = (a: [number, number, number], b: [number, number, number], r: number, tone: number, n = 6) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = rod(r, d.length(), n)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = p.add(q).multiplyScalar(0.5)
  return at(g, tone, m.x, m.y, m.z)
}
const many = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

/** A flat plate with the given outline and a bevelled edge, its back on the wall. */
const slab = (p: [number, number][], d: number, tone: number) => {
  let area = 0; p.forEach(([x, y], i) => { const [a, b] = p[(i + 1) % p.length]; area += x * b - a * y })
  const o = area < 0 ? [...p].reverse() : p, n = o.length, k = 0.012, pos: number[] = [], c = o.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0])
  const inn = o.map(([x, y]) => { const l = Math.hypot(c[0] - x, c[1] - y); return [x + ((c[0] - x) / l) * k * 1.4, y + ((c[1] - y) / l) * k * 1.4] as [number, number] })
  const quad = (a: number[], b: number[], e: number[], f: number[]) => pos.push(...a, ...b, ...e, ...a, ...e, ...f)
  o.forEach((q, i) => { const j = (i + 1) % n, r = o[j]; quad([...q, 0], [...r, 0], [...r, d - k], [...q, d - k]); quad([...q, d - k], [...r, d - k], [...inn[j], d], [...inn[i], d]) })
  for (const t of THREE.ShapeUtils.triangulateShape(inn.map((q) => new THREE.Vector2(...q)), [])) for (const i of t) pos.push(...inn[i], d)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(many(pos.length / 3, (i) => i))
  return at(g, tone)
}

/** A pipe lying along x inside a unit cell: how thick up and down, how thick across, and where. */
const pipe = (ry: number, rz: number, y: number, z: number, tone: number, l = 1, x = 0, n = 20) => at(rod(1, l, n).rotateZ(Math.PI / 2).scale(1, ry, rz), tone, x, y, z)

/** A length of square duct, lit along the edge you slide beneath. */
const duct = (): G[] => [at(box(1, 0.92, 0.9), 1, 0, 0.49), at(box(0.05, 1, 0.99), 0.3, 0.475, 0.5), ...[-1, 1].flatMap((e) => [at(box(1, 0.03, 0.03), 2, 0, 0.045, e * 0.46), at(box(0.9, 0.02, 0.01), 0.75, -0.02, 0.5, e * 0.452)]), at(box(0.92, 0.012, 0.04), 2, 0, 0.026)]

/** One cabinet of a screen from behind: four dark doors in a steel frame, latches where they meet, a light that says it is on. */
const back = (doors = [0.26, 0.4, 0.4, 0.26]): G[] => [...[[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([x, y], i) => [at(box(0.445, 0.445, 0.02), doors[i], x * 0.232, y * 0.232, 0.008), at(box(0.05, 0.02, 0.014), 0.8, x * 0.05, y * 0.42, 0.024)]),
  ...[-0.482, 0.482].flatMap((e) => [at(box(0.036, 1, 0.05), 0.72, e, 0, 0.022), at(box(1, 0.036, 0.05), 0.72, 0, e, 0.022)]), at(box(0.018, 0.014, 0.014), 2, 0.43, -0.43, 0.024)]
/** Slots to let the heat out. */
const slots = (x: number, y: number, n = 6, w = 0.3) => many(n, (i) => at(new THREE.PlaneGeometry(w, 0.016), 0.6, x, y - i * 0.042, 0.021))

/** Every part. Wall parts have their back at z = 0 and face +z; standing parts have their foot at y = 0. */
const PARTS = {
  // a window's surround: jambs, a head, a sill that sticks out, and glazing bars
  frame: () => [at(box(0.1, 2.0, 0.14), 1.25, -0.9, 0, 0.05), at(box(0.1, 2.0, 0.14), 1.25, 0.9, 0, 0.05), at(box(1.98, 0.12, 0.18), 1.3, 0, 1.0, 0.06), at(box(2.06, 0.1, 0.3), 1.45, 0, -1.0, 0.1),
    at(box(0.05, 1.9, 0.06), 0.35, 0, 0, 0.02), at(box(1.75, 0.045, 0.06), 0.35, 0, 0.42, 0.02)],
  balcony: () => [at(box(2.3, 0.14, 1.0), 1.1, 0, -1.12, 0.5), at(box(2.36, 0.06, 1.06), 1.5, 0, -1.03, 0.5), at(box(0.12, 0.3, 0.8), 0.8, -0.8, -1.32, 0.4), at(box(0.12, 0.3, 0.8), 0.8, 0.8, -1.32, 0.4),
    bar([-1.12, -0.05, 0.96], [1.12, -0.05, 0.96], 0.028, 0.35), bar([-1.12, -0.05, 0], [-1.12, -0.05, 0.96], 0.028, 0.35), bar([1.12, -0.05, 0], [1.12, -0.05, 0.96], 0.028, 0.35),
    ...many(13, (i) => bar([-1.12 + i * 0.1867, -1.02, 0.96], [-1.12 + i * 0.1867, -0.05, 0.96], 0.011, 0.35, 4)), ...[-1.12, 1.12].flatMap((x) => many(4, (i) => bar([x, -1.02, 0.16 + i * 0.2], [x, -0.05, 0.16 + i * 0.2], 0.011, 0.35, 4)))],
  // an outside air unit: cabinet, louvres, a fan behind its guard, brackets and a drain
  ac: () => [at(box(1.05, 0.74, 0.36), 1.5, 0, 0, 0.3), at(box(1.09, 0.04, 0.4), 1.7, 0, 0.38, 0.3), at(ring(0.285, 0.022, 20, 4), 0.6, -0.16, 0, 0.485), at(rod(0.27, 0.01, 24), 0.12, -0.16, 0, 0.482, Math.PI / 2), at(rod(0.055, 0.04, 12), 0.7, -0.16, 0, 0.5, Math.PI / 2),
    ...[0.1, 0.16, 0.22].map((r) => at(ring(r, 0.005, 14, 3), 0.75, -0.16, 0, 0.505)), ...many(5, (i) => at(box(0.23, 0.075, 0.008), 0.42, -0.16 + Math.cos(i * 1.2566) * 0.14, Math.sin(i * 1.2566) * 0.14, 0.492, 0.35, 0, i * 1.2566)),
    ...many(8, (i) => at(box(0.24, 0.02, 0.03), 0.8, 0.34, -0.27 + i * 0.077, 0.485, 0.5)), at(box(0.05, 0.05, 0.5), 0.35, -0.4, -0.4, 0.25), at(box(0.05, 0.05, 0.5), 0.35, 0.4, -0.4, 0.25), at(tube([[0.45, -0.3, 0.2], [0.62, -0.32, 0.2], [0.64, -0.8, 0.1], [0.64, -1.7, 0.06]], 0.018, 12, 5), 0.3)],
  // a round extractor on a roof
  fan: () => [at(lathe([[0.5, 0], [0.5, 0.06], [0.44, 0.07], [0.44, 0.34], [0.47, 0.36], [0.47, 0.4], [0.41, 0.4], [0.4, 0.3]], 28), 1.2), at(rod(0.4, 0.01, 28), 0.1, 0, 0.27), at(rod(0.09, 0.1, 14), 0.6, 0, 0.32),
    ...many(6, (i) => at(box(0.3, 0.012, 0.13), 0.55, Math.cos(i * 1.0472) * 0.22, 0.31, -Math.sin(i * 1.0472) * 0.22, 0.4, i * 1.0472)), at(ring(0.27, 0.007, 24, 4), 0.8, 0, 0.395, 0, Math.PI / 2), at(ring(0.14, 0.007, 20, 4), 0.8, 0, 0.395, 0, Math.PI / 2), ...many(4, (i) => at(box(0.84, 0.01, 0.014), 0.8, 0, 0.395, 0, 0, i * 0.7854))],
  // a mushroom vent
  vent: () => [at(lathe([[0.2, 0], [0.2, 0.03], [0.13, 0.05], [0.13, 0.5], [0.3, 0.52], [0.31, 0.58], [0.24, 0.68], [0.1, 0.74], [0, 0.75]], 20), 1.3)],
  dish: () => [at(lathe([[0, 0], [0.22, 0.03], [0.42, 0.11], [0.58, 0.22], [0.6, 0.235], [0.57, 0.24], [0.41, 0.135], [0.2, 0.05], [0, 0.02]], 32), 1.6, 0, 1.1, 0.1, 1.0), bar([0, 0, 0], [0, 1.05, 0], 0.035, 0.5, 8), bar([0, 1.05, 0], [0, 1.12, 0.1], 0.05, 0.5, 8), bar([0.4, 0.88, 0.32], [0, 1.44, 0.62], 0.012, 0.5), bar([-0.4, 0.88, 0.32], [0, 1.44, 0.62], 0.012, 0.5), at(rod(0.045, 0.13, 10), 0.7, 0, 1.44, 0.62, 1.0), at(box(0.5, 0.05, 0.5), 0.6, 0, 0.025)],
  // a water tower on legs, with hoops, a ladder and a cone of a roof
  tank: () => { const l = 1.05
    return [at(lathe([[0, 2.2], [1.32, 2.2], [1.38, 2.3], [1.4, 3.6], [1.34, 4.9], [1.3, 4.95]], 28), 1), at(lathe([[1.52, 4.86], [1.52, 4.92], [0.8, 5.5], [0.12, 5.95], [0.1, 6.15], [0, 6.18]], 28), 0.75), ...[2.5, 3.1, 3.8, 4.5].map((y) => at(ring(1.4 - Math.abs(y - 3.6) * 0.03, 0.022, 32, 5), 0.4, 0, y, 0, Math.PI / 2)),
      ...many(28, (i) => at(box(0.016, 2.55, 0.02), 0.6, Math.cos(i * 0.2244) * 1.385, 3.58, Math.sin(i * 0.2244) * 1.385, 0, -i * 0.2244)),
      at(box(2.9, 0.12, 2.9), 0.5, 0, 2.14), ...[[-l, -l], [l, -l], [l, l], [-l, l]].flatMap(([x, z], i, a) => { const [nx, nz] = a[(i + 1) % 4]; return [bar([x, 0, z], [x, 2.1, z], 0.06, 0.45, 8), bar([x, 0.15, z], [nx, 1.95, nz], 0.025, 0.4), bar([nx, 0.15, nz], [x, 1.95, z], 0.025, 0.4), at(box(0.3, 0.05, 0.3), 0.4, x, 0.025, z)] }),
      bar([-0.2, 0, 1.5], [-0.2, 5, 1.5], 0.02, 0.5), bar([0.2, 0, 1.5], [0.2, 5, 1.5], 0.02, 0.5), ...many(15, (i) => bar([-0.2, 0.3 + i * 0.32, 1.5], [0.2, 0.3 + i * 0.32, 1.5], 0.013, 0.5, 4)), at(tube([[0, 2.2, 0], [0, 0.4, 0], [0.4, 0.15, 0], [1.6, 0.12, 0]], 0.07), 0.45)] },
  // a lattice mast
  mast: () => { const p = many(3, (i) => [Math.cos(i * 2.0944) * 0.28, Math.sin(i * 2.0944) * 0.28]), H = 8, k = (y: number) => 1 - y / H * 0.65
    return [...p.map(([x, z]) => bar([x, 0, z], [x * 0.35, H, z * 0.35], 0.026, 0.4, 5)), ...many(14, (j) => j).flatMap((j) => p.map(([x, z], i) => { const [nx, nz] = p[(i + 1) % 3], y = j * 0.57, y2 = y + 0.57; return bar([x * k(y), y, z * k(y)], [nx * k(y2), y2, nz * k(y2)], 0.011, 0.4, 4) })),
      bar([0, H - 0.2, 0], [0, H + 1.8, 0], 0.018, 0.5), ...[5.2, 6.6, 7.6].map((y, i) => at(lathe([[0, 0], [0.24, 0.03], [0.26, 0.13], [0, 0.15]], 18), 1.4, Math.cos(i * 2) * 0.28, y, Math.sin(i * 2) * 0.28, Math.PI / 2, 0, i * 2)), ...many(3, (i) => at(box(0.12, 0.8, 0.07), 1.5, Math.cos(i * 2.0944 + 1) * 0.34, 7.2, Math.sin(i * 2.0944 + 1) * 0.34, 0, -(i * 2.0944 + 1)))] },
  // three pipes down a wall, with collars and an elbow at the top; two storeys each
  pipes: () => [...[-0.2, 0, 0.17].flatMap((x, i) => [at(tube([[x, 0.1, -0.1], [x, 0.1, 0.12], [x, -0.2, 0.15], [x, -6.8, 0.15]], [0.07, 0.05, 0.035][i], 22, 9), 0.9 - i * 0.2), ...[-0.5, -2.2, -3.9, -5.6].map((y) => at(rod([0.09, 0.065, 0.048][i], 0.09, 10), 0.5, x, y, 0.15))]), ...[-1.3, -3.0, -4.7, -6.4].map((y) => at(box(0.6, 0.05, 0.1), 0.35, 0, y, 0.06))],
  // iron stairs down one storey: landing, flight and rails
  stairs: () => [at(box(3.2, 0.05, 1.0), 0.45, 0, 0, 0.55), ...many(9, (i) => at(box(0.7, 0.03, 0.24), 0.5, -1.0 + i * 0.25, -0.35 - i * 0.36, 0.75)), bar([-1.1, -0.2, 0.4], [1.2, -3.4, 0.4], 0.03, 0.4), bar([-1.1, -0.2, 1.05], [1.2, -3.4, 1.05], 0.03, 0.4), bar([-1.1, 0.7, 1.05], [1.2, -2.5, 1.05], 0.02, 0.4),
    ...[0.55, 1.0].map((y) => bar([-1.6, y, 1.03], [1.6, y, 1.03], 0.02, 0.4)), ...many(9, (i) => bar([-1.6 + i * 0.4, 0, 1.03], [-1.6 + i * 0.4, 1, 1.03], 0.013, 0.4, 4)), ...[-1.6, 1.6].flatMap((x) => [bar([x, 1, 0], [x, 1, 1.03], 0.02, 0.4), bar([x, -0.7, 0.02], [x, 0, 1.0], 0.025, 0.4)])],
  // a louvred panel, one metre square, to be stretched over the side of a block; and a control box for it
  louvre: () => [at(box(1, 0.06, 0.05), 1.15, 0, 0.47, 0.01), at(box(1, 0.06, 0.05), 1.15, 0, -0.47, 0.01), at(box(0.05, 1, 0.05), 1.15, -0.475, 0, 0.01), at(box(0.05, 1, 0.05), 1.15, 0.475, 0, 0.01), at(box(0.92, 0.9, 0.01), 0.18, 0, 0, 0.004), ...many(10, (i) => at(box(0.9, 0.012, 0.055), 0.95, 0, -0.4 + i * 0.089, 0.018, 0.75))],
  meter: () => [at(box(0.4, 0.55, 0.1), 1.3, 0, 0, 0.05), at(box(0.34, 0.49, 0.02), 1.55, 0, 0, 0.105), at(box(0.12, 0.08, 0.02), 0.2, 0, 0.14, 0.115), at(rod(0.02, 0.05, 8), 0.4, 0.12, -0.05, 0.12, Math.PI / 2), at(tube([[-0.1, -0.27, 0.05], [-0.1, -0.5, 0.05], [-0.2, -0.62, 0.04], [-0.2, -0.95, 0.03]], 0.016, 14, 6), 0.4), at(tube([[0.05, -0.27, 0.05], [0.05, -0.95, 0.03]], 0.012, 4, 6), 0.3)],
  // a red wall is clad in these: two cut plates in a steel frame, one metre square before stretching
  plate: () => [slab([[-0.47, 0.47], [0.28, 0.47], [0.47, 0.30], [0.47, 0.05], [-0.10, 0.05], [-0.16, -0.01], [-0.47, -0.01]], 0.03, 1), slab([[-0.47, -0.05], [-0.18, -0.05], [-0.12, 0.01], [0.47, 0.01], [0.47, -0.47], [-0.30, -0.47], [-0.47, -0.33]], 0.022, 0.8),
    slab([[-0.38, 0.40], [0.02, 0.40], [-0.03, 0.34], [-0.38, 0.34]], 0.036, 0.3), ...many(3, (i) => slab([[0.12 + i * 0.09, -0.36], [0.16 + i * 0.09, -0.36], [0.21 + i * 0.09, -0.24], [0.17 + i * 0.09, -0.24]], 0.028, 0.3)), at(box(0.5, 0.012, 0.03), 2, 0.2, 0.03, 0.012),
    ...[[-0.44, 0.44], [0.44, 0.25], [0.44, -0.44], [-0.44, -0.29]].map(([x, y]) => at(rod(0.011, 0.016, 6), 0.3, x, y, 0.036, Math.PI / 2))],
  // the back of a big screen, which is what you run along: cabinets in three kinds, the posts they hang on, and the rails across
  cab: () => [...back(), ...slots(-0.23, 0.33), ...slots(0.23, -0.12, 5), at(tube([[0.3, 0.44, 0.02], [0.31, 0.2, 0.045], [0.18, 0.1, 0.05], [0.12, -0.44, 0.03]], 0.011, 8, 4), 0.3)],
  cabfan: () => [...back([0.4, 0.26, 0.26, 0.4]), at(box(0.86, 0.2, 0.03), 0.62, 0, 0.23, 0.024), ...[-0.32, -0.107, 0.107, 0.32].flatMap((x) => [at(new THREE.CircleGeometry(0.078, 14), 0.26, x, 0.23, 0.0405), ...many(3, (i) => at(new THREE.PlaneGeometry(0.14, 0.022), 0.6, x, 0.23, 0.042 + i * 0.0015, 0, 0, i * 1.047))]), ...slots(-0.23, -0.14, 5)],
  cabbox: () => [...back([0.26, 0.26, 0.4, 0.4]), at(box(0.36, 0.42, 0.05), 0.78, -0.22, 0.2, 0.032), at(box(0.3, 0.36, 0.01), 0.58, -0.22, 0.2, 0.06), at(box(0.1, 0.07, 0.01), 0.3, -0.27, 0.3, 0.066), at(box(0.13, 0.018, 0.01), 2, -0.16, 0.08, 0.066), ...[0, 1, 2].map((i) => at(tube([[-0.04, 0.3 - i * 0.08, 0.03], [0.1 + i * 0.07, 0.28 - i * 0.08, 0.05], [0.12 + i * 0.07, -0.1, 0.045], [0.12 + i * 0.07, -0.48, 0.03]], 0.012, 7, 4), 0.3))],
  post: () => [at(box(1, 1, 0.25), 0.62, 0, 0, 0.125), at(box(0.3, 1, 0.5), 0.3, 0, 0, 0.5), at(box(1, 1, 0.25), 1, 0, 0, 0.87)],
  // a crossed brace between two posts, a metre each way before stretching: flat bars, and a plate where they meet
  brace: () => [slab([[-0.5, 0.5], [-0.482, 0.5], [0.5, -0.482], [0.5, -0.5], [0.482, -0.5], [-0.5, 0.482]], 0.03, 0.9), slab([[0.5, 0.5], [0.5, 0.482], [-0.482, -0.5], [-0.5, -0.5], [-0.5, -0.482], [0.482, 0.5]], 0.045, 0.9), at(box(0.09, 0.05, 0.055), 0.7, 0, 0, 0.03)],
  // and a wall for climbing has rungs, so it says so
  rungs: () => [slab([[-0.47, 0.48], [0.47, 0.48], [0.47, -0.48], [-0.47, -0.48]], 0.018, 0.85), ...[-0.25, 0.25].flatMap((y) => [at(new THREE.CapsuleGeometry(0.02, 0.62, 4, 12).rotateZ(Math.PI / 2), 1.35, 0, y, 0.06), at(box(0.05, 0.10, 0.06), 0.3, -0.3, y, 0.035), at(box(0.05, 0.10, 0.06), 0.3, 0.3, y, 0.035), at(box(0.72, 0.01, 0.012), 2, 0, y - 0.09, 0.02)]), ...[-0.44, 0.44].flatMap((x) => [0.4, 0, -0.4].map((y) => at(rod(0.011, 0.014, 6), 0.3, x, y, 0.024, Math.PI / 2)))],
  // a hurdle's flank: ribs and a kick strip
  flank: () => [slab([[-0.48, 0.40], [0.48, 0.40], [0.48, -0.26], [0.42, -0.34], [-0.42, -0.34], [-0.48, -0.26]], 0.025, 1), ...[-0.32, 0, 0.32].map((x) => at(box(0.035, 0.62, 0.03), 0.3, x, 0.03, 0.025)), at(box(0.96, 0.05, 0.04), 0.3, 0, -0.42, 0.02), at(box(0.9, 0.022, 0.02), 2, 0, 0.335, 0.026)],
  // what is in the way on a roof, each filling a cell from -0.5 to 0.5 across and 0 to 1 up, to be stretched to fit
  // to vault: a water main on saddles, a rack of thinner pipes, a row of vent units
  main: () => [pipe(0.42, 0.44, 0.53, 0, 1), ...[-0.47, 0.47].flatMap((x) => [pipe(0.465, 0.49, 0.53, 0, 0.85, 0.05, x), ...many(8, (i) => at(box(0.075, 0.05, 0.05), 0.3, x, 0.53 + Math.sin(i * 0.785 + 0.39) * 0.43, Math.cos(i * 0.785 + 0.39) * 0.46))]),
    pipe(0.427, 0.448, 0.53, 0, 2, 0.014, -0.2), pipe(0.427, 0.448, 0.53, 0, 2, 0.014, 0.2), ...[-0.3, 0.3].flatMap((x) => [at(box(0.14, 0.3, 0.8), 0.3, x, 0.12), at(box(0.2, 0.04, 0.98), 0.3, x, 0.02)])],
  lines: () => [...[-0.27, 0.27].flatMap((z) => [pipe(0.14, 0.17, 0.2, z, 1, 1, 0, 14), pipe(0.12, 0.14, 0.5, z, 0.75, 1, 0, 14), pipe(0.14, 0.17, 0.8, z, 1, 1, 0, 14), ...[0.2, 0.8].map((y) => pipe(0.16, 0.195, y, z, 0.6, 0.07, 0.12, 14))]),
    ...[-0.46, 0.46].flatMap((x) => [...[-0.47, 0.47].map((z) => at(box(0.05, 1, 0.06), 0.3, x, 0.5, z)), ...[0.03, 0.35, 0.65, 0.975].map((y) => at(box(0.05, 0.05, 1), 0.3, x, y))]), ...[-0.47, 0.47].map((z) => at(box(0.9, 0.022, 0.03), 2, 0, 0.965, z))],
  unit: () => [at(box(0.93, 0.86, 0.92), 1, 0, 0.5), at(box(0.97, 0.07, 0.98), 1, 0, 0.955), at(box(0.8, 0.08, 0.8), 0.3, 0, 0.04), ...[-1, 1].flatMap((e) => [at(box(0.52, 0.62, 0.01), 0.3, -0.13, 0.5, e * 0.461), ...many(7, (i) => at(box(0.5, 0.035, 0.05), 1, -0.13, 0.24 + i * 0.087, e * 0.47, e * 0.5)),
    at(box(0.2, 0.34, 0.012), 0.8, 0.31, 0.6, e * 0.466), at(box(0.1, 0.05, 0.02), 2, 0.31, 0.32, e * 0.466), at(box(0.93, 0.02, 0.015), 2, 0, 0.9, e * 0.488)]),
    at(rod(0.36, 0.012, 26), 0.3, 0, 0.989), ...[0.36, 0.25, 0.13].map((r) => at(ring(r, 0.012, 26, 5), 1, 0, 0.99, 0, Math.PI / 2)), ...many(3, (i) => at(box(0.72, 0.012, 0.03), 1, 0, 0.99, 0, 0, i * 1.0472))],
  // to slide under: a square duct, a round one, and a bridge of pipes. Lit along the edge you go beneath
  air: duct,
  // the one length in a few that has a grille in it
  grille: () => [...duct(), ...[-1, 1].flatMap((e) => [at(box(0.52, 0.62, 0.012), 0.3, -0.03, 0.5, e * 0.456), ...many(6, (i) => at(box(0.5, 0.045, 0.05), 1, -0.03, 0.26 + i * 0.096, e * 0.468, e * 0.6))])],
  // a duct lying along the roof on low feet: what a vent unit feeds
  trunk: () => [at(box(1, 0.8, 0.84), 1, 0, 0.56), at(box(0.045, 0.88, 0.92), 0.7, 0.475, 0.56), at(box(0.12, 0.16, 0.8), 0.3, -0.25, 0.08), at(box(0.2, 0.03, 0.95), 0.3, -0.25, 0.015), at(box(0.9, 0.012, 0.03), 0.75, -0.03, 0.963), ...[-1, 1].map((e) => at(box(1, 0.02, 0.02), 2, 0, 0.955, e * 0.42))],
  spiral: () => [pipe(0.46, 0.46, 0.5, 0, 1, 1, 0, 28), ...many(8, (i) => pipe(0.478, 0.478, 0.5, 0, 0.75, 0.022, -0.4375 + i * 0.125, 28)), pipe(0.5, 0.5, 0.5, 0, 0.3, 0.05, 0.475, 28), ...[-0.2, 0, 0.2].map((z) => at(box(1, 0.02, 0.03), 2, 0, z ? 0.075 : 0.03, z))],
  bridge: () => [...[-0.33, 0, 0.33].map((z, i) => pipe(0.17, 0.145, 0.27, z, i === 1 ? 0.75 : 1, 1, 0, 14)), pipe(0.24, 0.21, 0.72, -0.24, 1, 1, 0, 18), pipe(0.17, 0.15, 0.65, 0.18, 0.75, 1, 0, 14), pipe(0.1, 0.09, 0.57, 0.41, 1, 1, 0, 10), pipe(0.26, 0.235, 0.72, -0.24, 0.6, 0.06, 0.1, 18),
    ...[-0.46, 0.46].flatMap((x) => [at(box(0.07, 0.07, 1), 0.3, x, 0.045), at(box(0.05, 0.05, 0.96), 0.3, x, 0.46), ...[-0.48, 0.48].map((z) => at(box(0.05, 1, 0.04), 0.3, x, 0.5, z))]), ...[-0.485, 0.485].map((z) => at(box(1, 0.03, 0.03), 2, 0, 0.05, z))],
  // a big rooftop chiller, one bay of it: finned coils on every side, a deck of fans to run across
  chiller: () => [at(box(0.94, 0.9, 0.94), 0.3, 0, 0.5), at(box(1, 0.06, 1), 1, 0, 0.955), at(box(1, 0.09, 1), 1, 0, 0.075), ...[-1, 1].flatMap((e) => [...many(11, (i) => at(box(0.022, 0.8, 0.03), 0.85, -0.42 + i * 0.084, 0.52, e * 0.478)), ...many(11, (i) => at(box(0.03, 0.8, 0.022), 0.85, e * 0.478, 0.52, -0.42 + i * 0.084)),
    at(box(1, 0.05, 0.05), 1, 0, 0.62, e * 0.475), at(box(0.05, 0.05, 1), 1, e * 0.475, 0.62, 0), at(box(1, 0.018, 0.02), 2, 0, 0.955, e * 0.496), at(box(0.02, 0.018, 1), 2, e * 0.496, 0.955, 0), ...[-1, 1].map((k) => at(box(0.05, 0.9, 0.05), 1, e * 0.475, 0.5, k * 0.475))]),
    at(rod(0.4, 0.008, 30), 0.3, 0, 0.984), ...[0.41, 0.28, 0.12].map((r) => at(ring(r, 0.011, 30, 5), 0.85, 0, 0.987, 0, Math.PI / 2)), ...many(4, (i) => at(box(0.8, 0.008, 0.022), 0.85, 0, 0.987, 0, 0, i * 0.785))],
  // a stretch of security fence, one metre each way before stretching
  fence: () => [...many(9, (i) => at(box(0.035, 0.95, 0.02), 1, -0.444 + i * 0.111, 0.5)), ...many(9, (i) => at(new THREE.ConeGeometry(0.024, 0.04, 4), 1, -0.444 + i * 0.111, 0.985)), ...[0.12, 0.5, 0.86].map((y) => at(box(1, 0.025, 0.06), 0.7, 0, y)), at(box(0.05, 1, 0.12), 0.6, -0.5, 0.5), at(box(0.12, 0.01, 0.3), 0.6, -0.5, 0.005)],
  // for the edges of a roof: two pipes on blocks, and a bent vent
  runs: () => [...[[-0.1, 0.075], [0.11, 0.05]].flatMap(([x, r]) => [at(rod(r, 3, 12).rotateX(Math.PI / 2), 1.2, x, 0.13), at(rod(r * 1.25, 0.08, 12).rotateX(Math.PI / 2), 0.8, x, 0.13, 0.6)]), ...[-1.1, 0, 1.1].map((z) => at(box(0.42, 0.07, 0.12), 0.4, 0, 0.03, z))],
  cowl: () => [at(tube([[0, 0, 0], [0, 0.7, 0], [0.06, 0.95, 0], [0.3, 1.02, 0], [0.46, 0.86, 0], [0.48, 0.72, 0]], 0.13, 26, 14), 1.2), at(ring(0.14, 0.022, 18, 5), 0.8, 0.48, 0.7, 0, Math.PI / 2), at(rod(0.2, 0.05, 18), 0.7, 0, 0.025)],
  drain: () => [at(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 24), 0.7, 0, 0.012), ...many(3, (i) => at(ring(0.04 + i * 0.045, 0.007, 20, 4), 0.25, 0, 0.028, 0, Math.PI / 2)), at(rod(0.02, 0.03, 8), 1.2, 0, 0.02)],
  rail: () => [...[0.35, 0.7, 1.05].map((y) => bar([-1.2, y, 0], [1.2, y, 0], 0.022, 0.6)), ...[-1.2, 0, 1.2].map((x) => bar([x, 0, 0], [x, 1.05, 0], 0.028, 0.6)), ...[-1.2, 0, 1.2].map((x) => at(box(0.12, 0.02, 0.12), 0.5, x, 0.01))],
  // the little house at the top of the stairs
  hut: () => [at(box(2.8, 2.6, 3.2), 1, 0, 1.3), at(box(3.1, 0.14, 3.5), 1.35, 0, 2.66), at(box(1.05, 2.1, 0.08), 0.35, 0.3, 1.05, 1.62), at(box(1.25, 0.1, 0.14), 1.3, 0.3, 2.15, 1.64), at(box(0.1, 2.15, 0.14), 1.3, -0.28, 1.07, 1.64), at(box(0.1, 2.15, 0.14), 1.3, 0.88, 1.07, 1.64), at(box(0.04, 0.16, 0.06), 1.6, 0.68, 1.05, 1.7), at(box(1.5, 0.06, 0.7), 1.2, 0.3, 2.35, 1.9), ...many(7, (i) => at(box(0.02, 0.05, 1.3), 0.5, 1.42, 1.3 + i * 0.12, -0.3, 0, 0, 0.5))],
  // flat things: a hatch, and a grating
  hatch: () => [at(box(1.3, 0.035, 1.3), 0.35, 0, 0.012), at(box(1.14, 0.03, 1.14), 0.5, 0, 0.024), ...many(5, (i) => at(box(0.9, 0.008, 0.05), 0.75, 0, 0.041, -0.36 + i * 0.18, 0, 0.5)), ...[[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]].map(([x, z]) => at(rod(0.025, 0.02, 6), 1.5, x, 0.035, z))],
  grate: () => [at(box(0.6, 0.02, 2.2), 0.25, 0, 0.008), at(box(0.05, 0.035, 2.2), 0.9, -0.3, 0.015), at(box(0.05, 0.035, 2.2), 0.9, 0.3, 0.015), ...many(21, (i) => at(box(0.58, 0.02, 0.028), 0.75, 0, 0.024, -1.05 + i * 0.105))],
  // a cable tray along a roof's edge
  tray: () => [...[-0.05, 0, 0.05].map((x, i) => at(tube([[x, 0.022, -1.5], [x + 0.02 * (i - 1), 0.022, -0.5], [x - 0.015, 0.022, 0.5], [x, 0.022, 1.5]], 0.016, 14, 6), 0.3 + i * 0.3)), ...[-1.1, 0, 1.1].map((z) => at(box(0.18, 0.045, 0.05), 0.9, 0, 0.018, z))],
  // the braced steel behind a screen, 8.4 wide by 4.2
  truss: () => [...[-2.1, 2.1].flatMap((y) => [bar([-4.2, y, -0.1], [4.2, y, -0.1], 0.06, 0.5, 8), bar([-4.2, y, -0.9], [4.2, y, -0.9], 0.05, 0.5, 8)]), ...many(7, (i) => i).flatMap((i) => { const x = -4.2 + i * 1.4; return [bar([x, -2.1, -0.9], [x, 2.1, -0.9], 0.035, 0.45), bar([x, -2.1, -0.1], [x, -2.1, -0.9], 0.03, 0.45), bar([x, 2.1, -0.1], [x, 2.1, -0.9], 0.03, 0.45), ...(i < 6 ? [bar([x, i % 2 ? 2.1 : -2.1, -0.9], [x + 1.4, i % 2 ? -2.1 : 2.1, -0.9], 0.028, 0.45)] : [])] }),
    ...[-3.4, -1.15, 1.15, 3.4].flatMap((x) => [bar([x, 2.1, 0], [x, 2.55, 0.7], 0.03, 0.5), at(lathe([[0, 0.1], [0.06, 0.1], [0.17, 0], [0.16, -0.01], [0, 0.03]], 14), 0.7, x, 2.5, 0.72, 0.5)])],
}
export type Part = keyof typeof PARTS
/** Big enough to matter from a long way off. */
const BIG: Part[] = ['cab', 'cabfan', 'cabbox', 'post', 'brace', 'tank', 'mast', 'hut', 'truss', 'fan', 'dish', 'plate', 'rungs', 'flank']
/** What is run at: always drawn, from however far. */
const WAY: Part[] = ['main', 'lines', 'unit', 'trunk', 'air', 'grille', 'spiral', 'bridge', 'fence', 'chiller']
const CLAD: Part[] = ['cab', 'cabfan', 'cabbox', 'post', 'brace', 'plate', 'rungs', 'flank', 'main', 'lines', 'unit', 'trunk', 'air', 'grille', 'spiral', 'bridge', 'chiller']
const made = new Map<Part, G>()
const part = (p: Part) => { let g = made.get(p); if (!g) { g = mergeGeometries(PARTS[p]()) as G; made.set(p, g) } return g }

/** A geometry that borrows its shape, so a hundred of them send it to the graphics card once. Letting one go leaves the shape there. */
export function lend(base: G) {
  const g = new THREE.BufferGeometry(), end = g.dispose.bind(g)
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k])
  g.setIndex(base.index)
  g.dispose = () => { for (const k in base.attributes) g.deleteAttribute(k); g.index = null; end() }
  return g
}

/** Gathers parts, then makes one mesh for each kind in each block of the city, so what is behind you costs nothing. */
export class Kit {
  private bins = new Map<string, { part: Part; m: THREE.Matrix4; c: number; top: number }[]>()
  meshes: THREE.InstancedMesh[] = []
  private q = new THREE.Quaternion()
  private up = new THREE.Vector3(0, 1, 0)

  put(p: Part, x: number, y: number, z: number, yaw: number, color: number, scale: number | [number, number, number] = 1, top = y + 5) {
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale, key = `${p} ${Math.floor(x / 28)} ${Math.floor(z / 28)}`
    const b = this.bins.get(key) ?? []; this.bins.set(key, b)
    b.push({ part: p, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q.setFromAxisAngle(this.up, yaw), new THREE.Vector3(...s)), c: color, top })
  }

  *build(mat: THREE.Material, group: THREE.Group, owned: { dispose(): void }[], rich: boolean) {
    const col = new THREE.Color()
    for (const list of this.bins.values()) {
      const g = lend(part(list[0].part)), mesh = new THREE.InstancedMesh(g, mat, list.length), info = new Float32Array(list.length * 2)
      list.forEach((o, i) => { mesh.setMatrixAt(i, o.m); mesh.setColorAt(i, col.setHex(o.c)); info[i * 2] = CLAD.includes(o.part) ? 11 : 10; info[i * 2 + 1] = o.top })
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2))
      const big = BIG.includes(list[0].part); mesh.userData.way = WAY.includes(list[0].part); mesh.castShadow = mesh.userData.way || big && !CLAD.includes(list[0].part) || rich && ['balcony', 'ac', 'pipes', 'stairs'].includes(list[0].part); mesh.userData.big = big; mesh.receiveShadow = true
      mesh.computeBoundingSphere(); mesh.visible = false; group.add(mesh); owned.push(g, mesh); this.meshes.push(mesh); yield
    }
  }

  /** Small things far off are lost in the haze: leave them out. */
  /** `dim`: how far off the small ones still throw a shadow. */
  cull(eye: THREE.Vector3, far: number, way = true, dim = Infinity) {
    for (const m of this.meshes) {
      const s = m.boundingSphere!, d = s.center.distanceTo(eye) - s.radius; m.visible = m.userData.way && way || d < (m.userData.big ? far * 2.4 : far)
      if (dim < Infinity) m.castShadow = (m.userData.cast ??= m.castShadow) && d < (m.userData.way ? dim * 2 : dim)
    }
  }
}

/** A unit box whose edges are rounded by the same few centimetres however it is stretched. */
export function bevelled() {
  const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], off: number[] = [], idx: number[] = []
  // each face is a 4 by 4 grid: the inner square is flat, the outer strip leans over to meet its neighbour
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3, base = pos.length / 3
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const a = i < 2 ? -1 : 1, b = j < 2 ? -1 : 1, ou = i % 3 === 0 ? a : 0, ow = j % 3 === 0 ? b : 0
      const d = [0, 0, 0]; d[axis] = s; d[u] = ou; d[w] = ow
      const l = Math.hypot(...d), n = d.map((k) => k / l), c = [0, 0, 0]; c[axis] = s; c[u] = a; c[w] = b
      pos.push(...c.map((k) => k * 0.5)); nor.push(...n); off.push(...n.map((k, m) => k - c[m]))
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = base + j * 4 + i, q = [a, a + 1, a + 5, a, a + 5, a + 4]; idx.push(...(s > 0 ? q : q.reverse())) }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 3)); g.setIndex(idx)
  return g
}
