// What carries you up: the light that runs along a hoist's line, and the fan with its rising air. Both show the way they go,
// in the same pale light, so that you can tell a way up from across the street.
import * as THREE from 'three'
import { HOIST } from '../sim/config'
import type { World } from '../sim/world'
import { U } from './surface'

const uniforms = { uTime: U.uTime, uSense: U.uSense }
const HEAD = 'uniform float uTime, uSense; varying vec2 vUv; varying float vFar, vSeed; const float TAU = 6.2831853; vec3 tone(){ return mix(vec3(.62, .95, 1.), vec3(1., .16, .1), uSense); }'
const vert = `attribute vec2 aSize; varying vec2 vUv; varying float vFar, vSeed;
  void main(){ vec4 at = modelMatrix * vec4(position, 1.); vUv = uv * aSize; vSeed = aSize.x + aSize.y; vFar = distance(at.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * at; }`

export const lines = () => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: `${HEAD}
  void main(){ float k = fract(vUv.y * .4 - uTime * 2.2), on = smoothstep(.0, .5, k) * smoothstep(1., .94, k); gl_FragColor = vec4(mix(vec3(.10, .10, .16), tone() * 1.7, on) * exp(-vFar * .004), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` })
export const blades = () => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fragmentShader: `${HEAD}
  void main(){ vec2 p = vUv * 2. - 1.; float r = length(p), a = atan(p.y, p.x), w = fwidth(r) * 1.5;
    if (r > .98) discard;
    float b = sin(a * 5. + r * 2.6 - uTime * 11.), blade = smoothstep(-.1, .1, b);
    vec3 c = mix(tone() * (.95 - .35 * r), vec3(.05, .05, .09) + tone() * .06 * (b + 1.), blade);
    c = mix(c, vec3(.13, .13, .2), smoothstep(.2 + w, .2, r)); // the hub
    float ring = smoothstep(.03 + w, .03, abs(fract(r * 5.) - .5) / 5.), bar = smoothstep(.02 + w, .02, abs(sin(a * 4.)) * r * .25);
    c = mix(c, vec3(.16, .16, .24), max(ring, bar) * .85); // the guard over it
    gl_FragColor = vec4(mix(c, vec3(.2, .2, .3), smoothstep(.9, .93, r)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` })
export const air = () => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fragmentShader: `${HEAD}
  float h(float n){ return fract(sin(n * 91.7) * 437.5); }
  void main(){ float x = vUv.x * 26., n = floor(x), s = h(n + 3.), y = vUv.y * 9. + s * 7. - uTime * (6. + 5. * h(n)) * .55, k = fract(y * .22);
    float streak = smoothstep(.5, .0, abs(fract(x) - .5) * (1.6 + s)) * smoothstep(0., .7, k) * smoothstep(1., .9, k) * step(.35, h(n * 1.7));
    float ends = smoothstep(0., .04, vUv.y) * smoothstep(1., .55, vUv.y);
    gl_FragColor = vec4(tone() * (streak * .55 + .05) * ends * smoothstep(.6, 7., vFar) * exp(-vFar * .006), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` })

/** All of a block's lifts, one mesh to each kind. */
export function lifts(w: World, mats: { lines: THREE.Material; blades: THREE.Material; air: THREE.Material }, group: THREE.Group, owned: { dispose(): void }[]) {
  const put = (parts: [THREE.BufferGeometry, number, number][], mat: THREE.Material) => {
    if (!parts.length) return
    const pos: number[] = [], uv: number[] = [], size: number[] = [], index: number[] = []
    for (const [g, a, b] of parts) {
      const o = pos.length / 3, p = g.attributes.position, t = g.attributes.uv
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(t.getX(i), t.getY(i)); size.push(a, b) }
      for (const i of g.index!.array) index.push(i + o)
      g.dispose()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 2)); g.setIndex(index)
    group.add(new THREE.Mesh(g, mat)); owned.push(g)
  }
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), d = new THREE.Vector3()
  put(w.zips.filter(rises).map((z) => [new THREE.CylinderGeometry(0.045, 0.045, z.len, 6, 1, true).applyQuaternion(q.setFromUnitVectors(up, d.set(z.dir.x, z.dir.y, z.dir.z))).translate((z.a.x + z.b.x) / 2, (z.a.y + z.b.y) / 2, (z.a.z + z.b.z) / 2), 1, z.len]), mats.lines)
  put(w.fans.map((f) => [new THREE.PlaneGeometry(f.r * 1.9, f.r * 1.9).rotateX(-Math.PI / 2).translate(f.x, f.y + 0.015, f.z), 1, 1]), mats.blades)
  put(w.fans.flatMap((f) => [0.86, 0.5].map((k): [THREE.BufferGeometry, number, number] => { const h = f.top - f.y - 0.6; return [new THREE.CylinderGeometry(f.r * k * 1.06, f.r * k, h, 20, 1, true).rotateY(k * 5).translate(f.x, f.y + 0.1 + h / 2, f.z), 1, 1] })), mats.air)
}
export const rises = (z: { dir: { y: number } }) => z.dir.y > HOIST.steep
