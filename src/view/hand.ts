// A sculpted, jointed hand. The mesh is the WebXR generic hand (MIT, see art/hand-LICENSE.md); the skin, glove and chrome are ours.
import * as THREE from 'three'
import glb from '../art/hand.glb?inline'

const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']

/** Just enough of a glTF reader for this one file. */
function read() {
  const bin = atob(glb.slice(glb.indexOf(',') + 1)), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
  const dv = new DataView(buf.buffer), n = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + n))), body = 28 + n
  const get = (i: number) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], size = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type]
    const T = ({ 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as unknown as Record<number, typeof Float32Array>)[a.componentType]
    const from = body + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), wide = v.byteStride ?? size * T.BYTES_PER_ELEMENT, out = new T(a.count * size)
    for (let k = 0; k < a.count; k++) out.set(new T(buf.buffer.slice(from + k * wide, from + k * wide + size * T.BYTES_PER_ELEMENT)), k * size)
    return out
  }
  const p = j.meshes[0].primitives[0], g = new THREE.BufferGeometry(), at = p.attributes
  g.setAttribute('position', new THREE.BufferAttribute(get(at.POSITION), 3)); g.setAttribute('normal', new THREE.BufferAttribute(get(at.NORMAL), 3))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(get(at.JOINTS_0), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(at.WEIGHTS_0), 4))
  g.setIndex(new THREE.BufferAttribute(get(p.indices), 1))
  const joints: { name: string; m: THREE.Matrix4 }[] = j.skins[0].joints.map((i: number) => {
    const o = j.nodes[i]; return { name: o.name, m: new THREE.Matrix4().compose(new THREE.Vector3(...o.translation), new THREE.Quaternion(...o.rotation), new THREE.Vector3(1, 1, 1)) }
  })
  // stand it so the wrist is at the origin, fingers along -z, palm down
  const fix = joints.find((o) => o.name === 'wrist')!.m.clone().invert()
  g.applyMatrix4(fix); for (const o of joints) o.m.premultiply(fix)
  return { g, joints }
}
let data: ReturnType<typeof read> | null = null

/** How much each joint bends: knuckle, middle, end. */
const SHARE = [0.8, 1.12, 0.72], UNEVEN = [1, 0.86, 0.97, 1.07, 1.16]

function dress(m: THREE.MeshStandardMaterial, chrome: boolean, joints: { name: string; m: THREE.Matrix4 }[]) {
  const pos: THREE.Vector3[] = [], fwd: THREE.Vector3[] = [], back: THREE.Vector3[] = []
  for (const f of FINGERS) for (const part of f === 'thumb' ? ['phalanx-proximal', 'phalanx-distal', 'tip'] : ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal']) {
    const o = joints.find((k) => k.name === `${f}-${part}`)!.m, e = o.elements
    pos.push(new THREE.Vector3(e[12], e[13], e[14])); fwd.push(new THREE.Vector3(-e[8], -e[9], -e[10]).normalize()); back.push(new THREE.Vector3(e[4], e[5], e[6]).normalize())
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { jp: { value: pos }, jf: { value: fwd }, jb: { value: back } })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vB; uniform vec3 jp[15], jf[15], jb[15]; vec3 gGlow; float gRough, gMetal, gH;
      float hh(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { gGlow = vec3(0.); gH = 0.;
        // find the finger we are on: the joint line passing closest
        float best = 9., past = -1., ring = 9., crease = 9.; vec3 nail = vec3(9.); int who = 0;
        for (int i = 0; i < 15; i++) { vec3 o = vB - jp[i]; float d = dot(o, jf[i]), r = length(o - jf[i] * d); int k = i - (i / 3) * 3;
          if (d > -.022 && d < .03 && r < best) { best = r; who = i; past = d; }
          if (r < .0135) ring = min(ring, abs(d));
          if (r < .0135 && k > 0) crease = min(crease, abs(d)); 
          if (k == 2 && r < .0135 && d > -.003) nail = vec3(d - (i == 2 ? -.004 : .012), dot(o, cross(jf[i], jb[i])), dot(o, jb[i])); }
        int finger = who / 3, part = who - finger * 3; bool on = best < .0145;
        float reach = on ? float(part) * .03 + past : -.05; // roughly, metres past the knuckle
        ${chrome ? `
        diffuseColor.rgb = vec3(.42, .45, .56); gMetal = 1.; gRough = .30 + .16 * n3(vB * 160.);
        float seam = 1. - smoothstep(.0006, .0013, ring); float dark = 1. - smoothstep(.0013, .0036, ring);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .03, .06), dark); gRough = mix(gRough, .6, dark); gGlow = vec3(.10, .95, 1.) * seam * .9;
        // plates over the back of the hand, with a light running down the middle
        float pl = min(abs(vB.x + .008), abs(vB.x - .020)); float bk = smoothstep(.002, .006, vB.y) * step(vB.z, -.012) * step(-.088, vB.z);
        float cut = (1. - smoothstep(.0005, .0011, pl)) * bk; float cross_ = (1. - smoothstep(.0006, .0012, abs(vB.z + .052 + vB.x * .3))) * bk;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02), max(cut, cross_)); gGlow += vec3(.1, .95, 1.) * (1. - smoothstep(.0008, .0016, abs(vB.x - .006))) * bk * step(vB.z, -.03) * .8;
        gH = -max(max(dark, cut), cross_) * .0007;`
        : `
        float skin = finger == 0 ? smoothstep(-.001, .0004, reach - .031) : smoothstep(-.001, .0004, reach - .036); if (!on) skin = 0.;
        float f = n3(vB * 900.), g = n3(vB * 260.);
        vec3 sk = vec3(.60, .33, .21) * (.88 + .2 * g); sk = mix(sk, vec3(.62, .22, .16), .45 * smoothstep(.055, .085, reach)); // warmer at the tips
        float cr = (1. - smoothstep(.0002, .0016, crease)); sk *= 1. - .28 * cr;
        float nl = 1. - smoothstep(.9, 1.02, length(vec2(nail.x / .0068, nail.y / .0052))); nl *= step(.0025, nail.z);
        sk = mix(sk, vec3(.02, .55, .66), nl);
        vec3 gl = vec3(.040, .040, .062) * (.8 + .5 * f); float hem = on ? 1. - smoothstep(.0008, .0016, abs(reach - (finger == 0 ? .029 : .034))) : 0.;
        gl = mix(gl, vec3(.10, .10, .15), hem);
        // a padded back and knuckles, and a strap at the wrist
        float bk = smoothstep(.0, .008, vB.y); float pad = bk * (1. - smoothstep(.0008, .0016, abs(abs(vB.x - .006) - .022 - .06 * (vB.z + .05)))) * step(vB.z, -.02) * step(-.085, vB.z);
        gl = mix(gl, vec3(.16, .16, .23), pad); float strap = step(-.012, vB.z) * step(vB.z, .012); gl = mix(gl, vec3(.09, .09, .13) * (.8 + .4 * step(.5, fract(vB.z * 260.))), strap);
        gGlow = vec3(1., .10, .06) * bk * (1. - smoothstep(.0009, .0018, abs(vB.z + .0145))) * 1.1;
        diffuseColor.rgb = mix(gl, sk, skin); gMetal = 0.; gRough = mix(mix(.62, .85, f), mix(.46, .14, nl), skin);
        gH = mix(f * .00045 + hem * .0006 + pad * .0005, g * .00016 - cr * .0005 + nl * .0003, skin);`}
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); det *= faceDirection;
        vec3 gr = sign(det) * (dFdx(gH) * R1 + dFdy(gH) * R2); normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;')
  }
  m.customProgramCacheKey = () => (chrome ? 'chrome' : 'glove')
}

export class Hand {
  group = new THREE.Group()
  /** thumb to little finger: how far each is curled */
  curl = [0.3, 0.4, 0.4, 0.4, 0.4]
  spread = 0
  private chain: { bone: THREE.Bone; rest: THREE.Quaternion }[][] = []
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()

  /** `side` 1 is the right hand. */
  constructor(private side: number, readonly material: THREE.MeshStandardMaterial, chrome: boolean) {
    data ??= read()
    dress(material, chrome, data.joints)
    const bones = data.joints.map((o) => { const b = new THREE.Bone(); b.name = o.name; o.m.decompose(b.position, b.quaternion, b.scale); return b })
    const by = (n: string) => bones.find((b) => b.name === n)!, root = by('wrist'), world = new Map(data.joints.map((o) => [o.name, o.m]))
    const skeleton = new THREE.Skeleton(bones, data.joints.map((o) => o.m.clone().invert()))
    const join = (p: THREE.Bone, c: THREE.Bone) => { new THREE.Matrix4().copy(world.get(p.name)!).invert().multiply(world.get(c.name)!).decompose(c.position, c.quaternion, c.scale); p.add(c) }
    for (const f of FINGERS) {
      const parts = (f === 'thumb' ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']).map((n) => by(`${f}-${n}`))
      let at = root; for (const b of parts) { join(at, b); at = b }
      this.chain.push((f === 'thumb' ? parts.slice(0, 3) : parts.slice(1, 4)).map((bone) => ({ bone, rest: bone.quaternion.clone() })))
    }
    const mesh = new THREE.SkinnedMesh(data.g, material); mesh.add(root); mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false
    this.group.add(mesh); this.group.scale.x = side // the mesh is a left hand
  }

  pose() {
    this.chain.forEach((c, i) => c.forEach(({ bone, rest }, k) => {
      const a = this.curl[i]
      if (i === 0) this.e.set(-a * [0.18, 0.55, 0.75][k], k === 0 ? a * -0.35 + this.spread * 0.5 : 0, k === 0 ? a * 0.5 : 0)
      else this.e.set(-a * SHARE[k] * UNEVEN[i], k === 0 ? this.spread * (2.4 - i) * 0.16 : 0, 0)
      bone.quaternion.copy(rest).multiply(this.q.setFromEuler(this.e))
    }))
    this.group.scale.x = this.side
  }
}
