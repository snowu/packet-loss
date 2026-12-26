// The one material the city is made of. Panels, lit windows, puddles and glow are all worked out from where a pixel is,
// so there are no textures to load and nothing extra to draw.
import * as THREE from 'three'
import type { Mood } from './mood'

const col = (n = 0) => ({ value: new THREE.Color(n) })
/** Shared by everything that needs to know the weather. */
export const U = {
  uTime: { value: 0 }, uRain: { value: 0 }, uWet: { value: 0 }, uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector3(0, 0.4, -1).normalize() },
  uSky: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, uCloud: { value: [0, 1].map(() => new THREE.Color()) }, uClouds: { value: 1 }, uStars: { value: 0 },
  /** how much of the runner's instinct is on: 1 paints everything you can use red, 0 leaves it bare steel */
  uSense: { value: 0 },
  uHaze: col(), uDeep: col(), uRim: col(), uLit: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, uWindows: { value: 0.4 },
  uDisc: { value: new THREE.Vector4(0, 1, 0, 0) }, uDiscCol: col(), uHalo: { value: 0 },
  uLight: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uLightCol: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
  /** the two nearest searchlights: where it is and how far it gets (0 is off), which way it points and the cosine of its half width */
  uBeam: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uBeamDir: { value: [new THREE.Vector4(0, -1, 0, 1), new THREE.Vector4(0, -1, 0, 1)] }, uBeamCol: { value: [new THREE.Color(), new THREE.Color()] },
}
export function setMood(m: Mood) {
  m.sky.forEach((c, i) => U.uSky.value[i].setHex(c)); m.cloud.forEach((c, i) => U.uCloud.value[i].setHex(c)); m.lit.forEach((c, i) => U.uLit.value[i].setHex(c))
  U.uHaze.value.setHex(m.haze); U.uDeep.value.setHex(m.deep); U.uRim.value.setHex(m.rim); U.uDiscCol.value.setHex(m.disc.color)
  const d = new THREE.Vector3(...m.disc.at).normalize(); U.uDisc.value.set(d.x, d.y, d.z, m.disc.size); U.uHalo.value = m.disc.halo
  U.uRain.value = m.rain; U.uWet.value = m.wet; U.uWindows.value = m.windows; U.uClouds.value = m.clouds; U.uStars.value = m.stars; U.uFlash.value = 0
}

export const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`

/** `kind`: plain boxes, boxes with rounded edges, or modelled parts with their own shades. */
export function surface(lights: number, kind: 'plain' | 'bevel' | 'part' = 'plain') {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: kind === 'part' })
  m.defines = { NL: lights, ...(kind === 'bevel' ? { BEVEL: '' } : {}) }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef BEVEL
        attribute vec3 aOff;
        #endif
        attribute vec2 aInfo; flat varying vec2 vInfo; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vS; flat varying vec3 vTurn;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #ifdef BEVEL
          vec3 size_ = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); objectNormal *= size_; // turned, not stretched
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vInfo = aInfo; vL = position; vS = vec3(0.); vTurn = vec3(1., 0., 0.);
        #ifdef USE_INSTANCING
          vec3 sq = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
          vS = sqrt(sq); vec3 nn = normal; vTurn = vec3(instanceMatrix[0].x / vS.x, instanceMatrix[0].z / vS.x, fract(dot(instanceMatrix[3].xyz, vec3(.137, .311, .173))));
          #ifdef BEVEL
            transformed += aOff * min(.05, min(vS.x, min(vS.y, vS.z)) * .3) / vS; nn *= vS; vL = transformed;
          #endif
          vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (nn / sq));
        #else
          vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal);
        #endif`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        flat varying vec2 vInfo; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vS; flat varying vec3 vTurn; vec3 gTilt = vec3(0.);
        uniform float uTime, uRain, uWet, uFlash, uWindows, uSense; uniform vec3 uSky[4], uLit[4], uHaze, uDeep, uRim, uDiscCol; uniform vec4 uDisc;
        uniform vec4 uLight[6]; uniform vec3 uLightCol[6]; uniform vec4 uBeam[2], uBeamDir[2]; uniform vec3 uBeamCol[2];
        vec3 gAdd = vec3(0.);
        ${NOISE}
        // a line every s, w wide, that fades out before it can shimmer
        float line(float x, float s, float w){ float f = fwidth(x); float d = abs(fract(x / s - .5) - .5) * s; return (1. - smoothstep(w, w + f * 1.2, d)) * clamp(1.6 - f * 5., 0., 1.); }
        // what a wet or shiny thing sees: the sky, and a lit city along the bottom of it
        vec3 mirror(vec3 r){
          float y = clamp(r.y, 0., 1.);
          vec3 c = mix(mix(uSky[0], uSky[1], smoothstep(0., .22, y)), uSky[2], smoothstep(.18, .6, y));
          float a = atan(r.x, r.z) * 9., b = floor(a), t = fract(sin(b * 91.7) * 437.5) * .30 - .06, in_ = 1. - smoothstep(t - .04, t + .04, r.y);
          vec3 city = uHaze * .5; city += uLit[int(mod(b, 4.))] * .16 * smoothstep(-.1, .1, r.y);
          c = mix(c, city, in_);
          float s = max(dot(r, uDisc.xyz), 0.);
          return c + uDiscCol * (pow(s, 260.) * 1.6 + pow(s, 18.) * .16) + vec3(.75, .8, 1.) * uFlash * .7;
        }
        // rings where drops land
        vec2 rings(vec2 p){
          vec2 g = vec2(0.);
          for (int i = 0; i < 2; i++) {
            vec2 q = p * (1.7 + float(i) * .9) + float(i) * 7.3, id = floor(q), f = fract(q) - .5; float h = h21(id), t = fract(uTime * 1.25 + h);
            vec2 o = f - (vec2(h, h21(id + 3.7)) - .5) * .55; float d = length(o), k = d - t * .42;
            g += o / (d + .001) * sin(k * 70.) * (1. - smoothstep(.0, .055, abs(k))) * (1. - t);
          }
          return g;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float look = vInfo.x, down = vInfo.y - vW.y;
          vec3 n = normalize(vN); vec3 base = diffuseColor.rgb;
          vec3 side = normalize(vec3(-n.z, 0.0001, n.x)); float u = dot(vW, side);
          bool top = n.y > .6; vec3 ray = vW - cameraPosition; float away = length(ray); vec3 eye = ray / away;
          vec3 e = (.5 - abs(vL)) * vS; // how far in from each edge of the box
          float edge = top ? min(e.x, e.z) : min(e.y, max(min(e.x, e.z), 0.) + max(e.x, e.z) * step(max(e.x, e.z), .001));
          if (!top) { float across = e.x < e.z ? e.z : e.x; edge = min(e.y, across); }
          float fw = fwidth(vW.x) + fwidth(vW.y) + fwidth(vW.z);
          float wet = 0., puddle = 0., gloss = 0.; vec3 bump = n;
          if (look < .5) {
            if (top) {
              // four ways to cover a roof, laid square to its edges
              vec2 p = vL.xz * vS.xz, t = vec2(0.); float kind = floor(vTurn.z * 4.), close = 1. - smoothstep(7., 24., away), mid = 1. - smoothstep(24., 60., away), low = 0., own = .5;
              float g = vn(vW.xz * 1.3) * .6 + vn(vW.xz * 5.) * .4, grit = vn(vW.xz * 38.) * .6 + vn(vW.xz * 90.) * .4;
              if (kind < .5) { // paving: every slab its own shade, and not quite level
                float row = floor(p.y / 1.2); vec2 q = vec2(p.x + mod(row, 2.) * .9, p.y) / vec2(1.8, 1.2), id = floor(q), f = fract(q); vec2 m = min(f, 1. - f) * vec2(1.8, 1.2);
                own = h21(id + vTurn.z * 40.); float gap = min(m.x, m.y); low = 1. - smoothstep(.012, .030 + fw * .3, gap);
                t = (vec2(h21(id + 3.), h21(id + 8.)) - .5) * .035; float lip = 1. - smoothstep(.02, .055, gap); t += (m.x < m.y ? vec2(f.x < .5 ? -1. : 1., 0.) : vec2(0., f.y < .5 ? -1. : 1.)) * lip * .55 * close;
                base *= .80 + .42 * own;
                float chip = step(.86, own) * smoothstep(.62, .66, vn(p * 6.)) * (1. - smoothstep(.1, .3, gap)); base *= 1. - .5 * chip;
              } else if (kind < 1.5) { // metal sheet: standing seams, laps and screws
                float x = p.x / .55, f = fract(x) - .5, rib = 1. - smoothstep(.05, .10, abs(f)); own = h21(vec2(floor(x + .5), floor(p.y / 4.5)));
                t.x = -sign(f) * rib * smoothstep(.02, .05, abs(f)) * .9 * mid; low = (1. - smoothstep(.0, .035, abs(abs(f) - .11))) * .7;
                float lap = abs(fract(p.y / 4.5) - .5) * 4.5; low = max(low, 1. - smoothstep(.01, .03 + fw * .3, lap));
                vec2 sc = vec2(abs(fract(x + .5) - .5) * .55 - .10, fract(p.y / .5) - .5); float screw = 1. - smoothstep(.014, .02, length(sc * vec2(1., .5))); base = mix(base, base * 1.9, screw * close);
                base *= .9 + .25 * own; base = mix(base, base * vec3(1.25, .82, .72), smoothstep(.58, .8, vn(p * vec2(2.2, .5) + 9.)) * .5); // rust, a little
              } else if (kind < 2.5) { // felt: rolls with lapped edges, tar, and patches where it leaked
                float x = p.x + .012 * sin(p.y * 1.7), f = fract(x), id = floor(x); own = h21(vec2(id, 4.)); low = 1. - smoothstep(.01, .03 + fw * .3, f); t.x = -(1. - smoothstep(.02, .10, f)) * .5 * close;
                vec2 c = floor(p / 3.1), o = fract(p / 3.1) * 3.1 - 1.55, z = vec2(.5 + h21(c), .4 + h21(c + 5.) * .7); vec2 e2 = z - abs(o - (vec2(h21(c + 1.), h21(c + 2.)) - .5) * .8); float in_ = min(e2.x, e2.y), has = step(.62, h21(c + 9.));
                float tar = has * (1. - smoothstep(.0, .05, abs(in_ + .02))) , patch_ = has * step(0., in_); base *= .72 + .3 * own; base *= mix(1., .72, patch_); low = max(low, tar); grit *= 1.25;
              } else { // poured concrete: joints, cracks, stains
                vec2 q = p / 3.6, f = fract(q), m = min(f, 1. - f) * 3.6; float gap = min(m.x, m.y); own = h21(floor(q)); low = 1. - smoothstep(.014, .034 + fw * .3, gap);
                float lip = 1. - smoothstep(.025, .06, gap); t += (m.x < m.y ? vec2(f.x < .5 ? -1. : 1., 0.) : vec2(0., f.y < .5 ? -1. : 1.)) * lip * .4 * close;
                float cr = abs(vn(p * .8 + 3.) + .35 * vn(p * 3.1) + .12 * vn(p * 11.) - .74), crack = (1. - smoothstep(.0, .010 + fw * .12, cr)) * smoothstep(.45, .6, vn(p * .35 + 20.)) * mid; low = max(low, crack);
                base *= .92 + .2 * own;
              }
              t += (vec2(vn(vW.xz * 26.), vn(vW.zx * 26. + 9.)) - .5) * .07 * close;
              base *= .70 + .40 * g; base *= mix(1., .62 + .76 * grit, .55 * close); base *= 1. - .62 * low;
              // drips and dirt gather along the edge
              base *= 1. - .35 * (1. - smoothstep(.0, 1.4, edge)) * vn(p * 2.3);
              float pool = vn(vW.xz * .23 + 11.) * .72 + vn(vW.xz * .9) * .28;
              puddle = smoothstep(.50, .60, pool + low * .05 - (own - .5) * .05) * uWet; wet = uWet; gloss = mix(kind > .5 && kind < 1.5 ? .5 : .22, 1., puddle);
              t *= 1. - puddle * .85; gTilt = vec3(t.x * vTurn.x - t.y * vTurn.y, 0., t.x * vTurn.y + t.y * vTurn.x);
              // chalk stripes along the edge, so every drop reads
              base += uRim * .10 * (1. - smoothstep(.28, .30, edge)) * step(.2, edge);
            } else if (down > 1.4) {
              float far = clamp(fwidth(u) * 1.4 - .15, 0., 1.);
              vec2 cell = vec2(u / 2.4, (down - 1.4) / 3.4), id = floor(cell), f = fract(cell);
              float k = fwidth(u) / 2.4 + .004, j = fwidth(vW.y) / 3.4 + .004;
              // three kinds of front: set-in windows, ribbons, and sheer glass
              vec4 g = look < .1 ? vec4(.14, .86, .20, .76) : look < .3 ? vec4(-.1, 1.1, .28, .78) : look < .42 ? vec4(.018, .982, .03, .95) : vec4(.10, .90, .56, .80);
              if (look > .42) base *= .8 + .28 * mix(sin(u * 21.) * .5 + .5, .5, clamp(fwidth(u) * 8., 0., 1.)); // a shed: ribbed sheet, and a strip of light under each floor
              float win = smoothstep(g.x, g.x + k, f.x) * (1. - smoothstep(g.y - k, g.y, f.x)) * smoothstep(g.z, g.z + j, f.y) * (1. - smoothstep(g.w - j, g.w, f.y));
              float cover = look < .1 ? .40 : look < .3 ? .50 : look < .42 ? .89 : .19;
              vec2 seed = id + floor(vInfo.y * 7.) * .37 + floor(n.x * 3.1 + .5) * 5.; float h = h21(seed), floorLit = h21(vec2(id.y, floor(vInfo.y)));
              float on = step(1. - uWindows * (look < .3 ? 1. : .62) * (floorLit > .8 ? 1.9 : .9), h);
              float pick = h21(seed + 9.1); vec3 lamp = pick < .16 ? uLit[0] : pick < .34 ? uLit[1] : pick < .72 ? uLit[2] : uLit[3];
              // a lit room: bright by the ceiling, a blind part way down, something standing in it
              float blind = step(h21(seed + 2.2) * .55, f.y); float room = mix(1.15, .32, f.y) * mix(.55, 1., blind);
              room *= 1. - .55 * step(.55, h21(seed + 4.)) * step(.5, f.y) * step(abs(f.x - .3 - .4 * pick), .10);
              vec3 pn = normalize(n + side * (h - .5) * .05 + vec3(0., (h21(seed + 7.) - .5) * .04, 0.));
              float fr = (look < .3 ? .30 : .5) + .5 * pow(1. - abs(dot(eye, n)), 3.);
              vec3 pane = mirror(reflect(eye, mix(pn, n, far))) * fr * .8;
              vec3 lit = mix(pane, lamp * room * 1.05 + pane * .25, on);
              vec3 avg = mirror(reflect(eye, n)) * fr * .6 + (uLit[2] + uLit[1] * .4 + uLit[0] * .5) * uWindows * .30;
              gAdd += mix(lit * win, avg * cover, far); base *= 1. - mix(win, cover, far);
              if (look < .1) base *= 1. - .3 * smoothstep(.76, .78, f.y) * step(f.y, .84);
              base *= .86 + .2 * vn(vec2(u * 1.7, vW.y * .22)); // rain has run down it for years
            }
          } else if (look < 1.5) { base *= .85 + .25 * vn(vW.xz * 3. + vW.y); wet = top ? uWet : 0.; gloss = .35; }
          else if (look > 2.5 && look < 3.5) { base *= 1. - .3 * max(line(u, 2., .018), line(vW.y, 2., .018)); }
          else if (look > 3.5 && look < 4.5 || look > 6.5 && look < 8.5) { // the way on: hot red, edged with light
            bool on = look < 4.5 || (look < 7.5 ? (top || down < .3) : (n.y < -.6 || (!top && vW.y < vInfo.y + .32)));
            if (on) {
              float rim = 1. - smoothstep(.05, .05 + fw, look < 4.5 ? edge : top ? edge : 9.), wear = vn(vec2(u * 2.1, vW.y * .7)) * .6 + vn(vec2(u, vW.y) * 9.) * .4;
              vec3 hot = vec3(1., .045, .02), sheen = mirror(reflect(eye, n)) * (.04 + .5 * pow(1. - abs(dot(eye, n)), 4.));
              // close to, this is only the backing: the plates on it carry the colour
              float glow = mix(.05, .52, smoothstep(14., 60., away)); if (top) glow = .42;
              if (n.y < -.5) { // the underside you slide beneath: ribbed, with a tube along the middle
                vec2 q = vL.xz * vS.xz; if (vS.x < vS.z) q = q.yx; float rib = abs(fract(q.x / .8) - .5) * .8, lip = min(vS.x, vS.z) * .5 - abs(q.y);
                glow = .30 * smoothstep(.02, .05, rib) * (.7 + .3 * smoothstep(.05, .16, rib)) * smoothstep(.06, .10, lip);
                gAdd += vec3(1.5, .30, .18) * (1. - smoothstep(.018, .03, abs(q.y))) * step(.09, rib);
              }
              vec3 lit_ = gAdd + hot * glow * (.72 + .5 * wear) * (top ? 1. - .3 * line(vW.x + vW.z, .5, .10) : 1.) + vec3(1.6, .34, .22) * rim * .8;
              gAdd = mix(uRim * (.03 + rim * .55), lit_, uSense) + sheen;
              base = mix(vec3(.44, .46, .56) * (.62 + .5 * wear), hot * .16, uSense); wet = 0.;
            } else { base = mix(vec3(.36, .37, .47), base, uSense) * (1. - .3 * line(u, 1.25, .014)); }
          }
          else if (look > 4.5 && look < 5.5) { // skylights: a warm room under wet glass
            vec2 q = vW.xz; float bar = max(line(q.x, 2.5, .06), line(q.y, 2.5, .06)); vec2 id = floor(q / 2.5);
            vec3 r = mirror(reflect(eye, n)); gAdd += (1. - bar) * (r * .45 + mix(uLit[1], uLit[2], h21(id)) * (.08 + .20 * step(.45, h21(id + 4.)))); base *= bar * .8; gloss = .8; wet = uWet;
          }
          else if (look > 5.5 && look < 6.5) { gAdd += mirror(reflect(eye, n)) * .55 + uLit[1] * .05; base *= .3; gloss = .8; }
          else if (look > 8.5 && look < 9.5) { gAdd += uRim * .6; base *= 0.; } // light strip
          else if (look > 12.5) { // an old roof: tiles in courses, darker where they lap, some slipped or patched
            if (top || n.y > .3) {
              vec2 dn = normalize(n.xz + 1e-5); float v = dot(vW.xz, dn) / .42, x = dot(vW.xz, vec2(-dn.y, dn.x)) / .34, row = floor(v); x += mod(row, 2.) * .5; vec2 f = vec2(fract(x), fract(v)); float close = 1. - smoothstep(.02, .12, fw), own = h21(vec2(floor(x), row));
              vec3 clay = mix(vec3(.46, .20, .17), vec3(.30, .17, .24), vn(vW.xz * .35)); base = clay * mix(1., .68 + .5 * own, close) * mix(.88, .55 + .5 * smoothstep(0., .25, f.y) * (1. - .35 * abs(f.x * 2. - 1.)), close);
              gloss = .5; wet = uWet * .6;
            } else base *= .8;
          }
          else if (look > 11.5) { // the blind side of an old building: brick, patched and stained
            float v = vW.y / .22, row = floor(v), x = u / .62 + mod(row, 2.) * .5; vec2 id = vec2(floor(x), row), f = vec2(fract(x) * .62, fract(v) * .22), m = min(f, vec2(.62, .22) - f);
            float close = 1. - smoothstep(.02, .09, fw), gap = 1. - smoothstep(.010, .020 + fw * .4, min(m.x, m.y)), own = h21(id), big = vn(vec2(u, vW.y) * .45), run = vn(vec2(u * 2.3, vW.y * .16));
            base *= mix(1., .66 + .6 * own, close) * (.72 + .5 * big) * (.78 + .34 * run); base = mix(base, base * .42, gap * close); base = mix(base, vec3(.42, .41, .46) * (.8 + .3 * vn(vec2(u, vW.y) * 6.)), smoothstep(.70, .73, vn(vec2(u * .5, vW.y * .7) + 5.)) * .55); // render, fallen away
            base = mix(base, vec3(1., .045, .02) * .5, uSense * .8); gAdd += vec3(1., .045, .02) * uSense * (.22 + .2 * big) * (1. - gap * close * .6); wet = 0.; gloss = .12;
          }
          else if (look > 10.5) { // the plates, ribs and tubes of the red walls, told apart by their shade
            float tone = base.r, f = pow(1. - abs(dot(eye, n)), 3.), wear = vn(vec2(u * 2.1, vW.y * .7)) * .6 + vn(vec2(u + vW.y, vW.y) * 11.) * .4, scr = smoothstep(.80, .9, vn(vec2(u * 3. + vW.y * 2., vW.y * 60.))) * smoothstep(.55, .75, vn(vec2(u, vW.y) * 1.3 + 4.));
            vec3 hot = vec3(1., .045, .02), r = mirror(reflect(eye, normalize(n + vec3(0., (vn(vec2(u * 1.3, vW.y * .9)) - .5) * .10, 0.))));
            if (tone < .5) { base = vec3(.055, .05, .085) * (.7 + .6 * wear); gAdd += r * (.10 + .5 * f) + hot * .035 * uSense; }
            else if (tone < 1.5) { vec3 bare = vec3(.50, .52, .62) * tone * (.72 + .3 * wear) * (.86 + .28 * vTurn.z) * (1. - .4 * scr); float lit_ = mix(.27, .54, smoothstep(9., 55., away)); gAdd += uSense * hot * lit_ * tone * (.62 + .62 * wear) * max(.22, 1. + 1.25 * n.y + .55 * dot(n, vec3(.6, 0., .8)) * (1. - abs(dot(n, eye)))) * (1. - .55 * scr) + r * (.035 + .30 * f) + vec3(.10, .03, .03) * scr; base = mix(bare, hot * .22 * tone, uSense); }
            else { gAdd += mix(uRim * .7, vec3(1.5, .30, .18), uSense) * (.85 + .15 * sin(uTime * 2. + u)); base *= 0.; }
          }
          else if (look > 9.5) { base *= .8 + .35 * vn(vW.xz * 4. + vW.y * 3.); gloss = .4; wet = n.y > .5 ? uWet : 0.; vec3 r = mirror(reflect(eye, n)); gAdd += r * base * 1.1 * (.25 + .75 * pow(1. - abs(dot(eye, n)), 3.)) + uRim * .05 * pow(1. - abs(dot(eye, n)), 2.); }
          // outlines of light on the far towers
          if (look < .5 && vS.y > 0. && fw > .03) { float ed = top ? edge : min(e.y, e.x < e.z ? e.z : e.x); gAdd += uRim * (1. - smoothstep(fw * .5, fw * 1.4 + .08, ed)) * clamp((away - 40.) / 60., 0., 1.) * .55; }

          if (wet > 0. && n.y > .5) {
            float near = 1. - smoothstep(14., 34., away);
            vec2 rip = near > 0. ? (rings(vW.xz) * uRain * mix(.10, .34, puddle) + (vec2(vn(vW.xz * 7. + uTime * .6), vn(vW.xz * 7. - uTime * .5)) - .5) * .05 * puddle) * near : vec2(0.);
            bump = normalize(n + gTilt + vec3(rip.x, 0., rip.y) + (1. - puddle) * mix(.03, .10, near) * vec3(vn(vW.xz * 14.) - .5, 0., vn(vW.zx * 14. + 5.) - .5));
            float f = .05 + .95 * pow(1. - max(dot(-eye, bump), 0.), 4.);
            base *= mix(.80, .42, puddle); gAdd += mirror(reflect(eye, bump)) * f * mix(.34, 1., puddle);
          }
          // the signs nearest you light the roof, and streak across it when it is wet
          vec3 r = reflect(eye, bump);
          for (int i = 0; i < 2; i++) if (uBeam[i].w > 0.) { // a drone's searchlight
            vec3 to = vW - uBeam[i].xyz; float d = length(to); to /= d; float c = dot(to, uBeamDir[i].xyz);
            float in_ = smoothstep(uBeamDir[i].w - .004, uBeamDir[i].w + .012, c) * (1. - smoothstep(uBeam[i].w - .5, uBeam[i].w + .3, d)) * (.75 + .25 * smoothstep(uBeamDir[i].w, 1., c));
            gAdd += (base * 6. + .16) * uBeamCol[i] * in_ * (.15 + .85 * max(dot(normalize(n + gTilt * 1.4), -to), 0.));
          }
          for (int i = 0; i < NL; i++) {
            vec3 to = uLight[i].xyz - vW; float d = length(to); to /= d; float reach = uLight[i].w;
            float fall = 1. / (1. + d * d * .022) * (1. - smoothstep(26., 44., d)) * reach;
            gAdd += base * uLightCol[i] * fall * (.25 + .75 * max(dot(normalize(n + gTilt * 1.4), to), 0.)) * 2.2;
            if (gloss > 0. && n.y > .5) {
              vec2 rh = normalize(r.xz + 1e-4), th = normalize(to.xz); float ah = rh.x * th.y - rh.y * th.x, av = r.y - to.y, size = 2.2 / d;
              float s = exp(-ah * ah / (size * size + .0025 + .018 * (1. - gloss)) - av * av / (size * size + mix(.30, .03, gloss))) * step(0., dot(rh, th));
              gAdd += uLightCol[i] * s * reach * mix(.12, .55, gloss) * (1. - smoothstep(34., 52., d));
            }
          }
          // the street end drowns in its own light
          float deep = clamp((-vW.y - 9.) / 56., 0., 1.); deep = min(deep, clamp((down - 8.) / 20., 0., 1.)) * (look > 3.5 && look < 4.5 || look > 10.5 ? 0. : 1.);
          gAdd = mix(gAdd, uDeep * (.10 + .75 * deep * deep), deep * .72); base *= 1. - deep * .7;
          diffuseColor.rgb = base;
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + mat3(viewMatrix) * gTilt);')
      .replace('#include <fog_fragment>', `{ // haze never washes the red out
        float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); if (diffuseColor.r > .1 && diffuseColor.g < diffuseColor.r * .1 || vInfo.x > 10.5) fogFactor *= mix(.75, .4, uSense);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gAdd;')
  }
  return m
}

export function sky() {
  return new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `varying vec3 d; uniform float uTime, uFlash, uClouds, uStars, uHalo; uniform vec3 uSky[4], uCloud[2], uHaze, uDiscCol, uFlashAt; uniform vec4 uDisc;
      ${NOISE}
      float fbm(vec2 p){ float a = 0., s = .5; for (int i = 0; i < 5; i++) { a += s * vn(p); p = p * 2.07 + 3.1; s *= .5; } return a; }
      // scattered on the faces of a cube: laid out by compass and height they would crowd into rings overhead
      vec3 stars(vec3 v){
        vec3 a = abs(v); vec2 q = a.y > a.x && a.y > a.z ? v.xz / a.y : a.x > a.z ? v.zy / a.x + vec2(sign(v.x) * 7., 0.) : v.xy / a.z + vec2(sign(v.z) * 15., 0.);
        q = q * 27. + 500.; vec2 id = floor(q), f = fract(q); float h = h21(id), g = h21(id + 31.7);
        float far = length(f - .15 - .7 * vec2(h21(id + 7.3), h21(id + 19.1))), big = mix(.035, .085, g * g * g);
        return step(.66, h) * (1. - smoothstep(big * .5, big * 1.3, far)) * (.25 + 1.0 * g * g) * (.85 + .15 * sin(uTime * (1. + 2. * g) + h * 40.)) * mix(vec3(1., .86, .74), vec3(.74, .84, 1.), h21(id + 3.9));
      }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(mix(mix(uSky[0], uSky[1], smoothstep(0., .16, y)), uSky[2], smoothstep(.12, .42, y)), uSky[3], smoothstep(.36, .9, y));
        c += stars(v) * uStars * smoothstep(.1, .4, y);
        float s = max(dot(v, uDisc.xyz), 0.), disc = smoothstep(uDisc.w, uDisc.w * .9, acos(min(s, 1.))) * step(.001, uDisc.w);
        float crater = .62 + .38 * smoothstep(.3, .6, vn(v.xy * 70.)); c = mix(c, uDiscCol * 1.05 * crater, disc);
        c += uDiscCol * uHalo * (pow(s, 60.) * .35 + pow(s, 9.) * .16);
        vec2 q = v.xz / (y + .20); float drift = uTime * .012;
        float big = fbm(q * vec2(.9, 1.3) + vec2(drift, 2.)), low = mix(.60, .34, uClouds), cl = smoothstep(low, low + .30, big) * smoothstep(.0, .16, y);
        float under = smoothstep(.35, .8, fbm(q * 2.3 + vec2(drift * 1.6, 9.))); // folds catch the city's light
        vec3 cc = mix(uCloud[1], uCloud[0], under * (1. - smoothstep(.05, .75, y) * .75) + .12);
        cc += uDiscCol * pow(s, 14.) * .28 * uHalo;
        cc += vec3(.72, .78, 1.) * uFlash * (.25 + 1.5 * pow(max(dot(v, uFlashAt), 0.), 5.)) * (.35 + under);
        c = mix(c, cc, cl * mix(.75, .94, uClouds));
        c = mix(c, uHaze, (1. - smoothstep(-.02, .10, v.y)) * .85); c += vec3(.5, .55, .8) * uFlash * .10;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
}

/** The street, seen from very high up: wet lanes between the blocks, lamps, and a haze of light. */
export function tarmac(cell: number) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, cell: { value: cell } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float cell, uTime; uniform vec3 uDeep, uHaze, uLit[4];
      ${NOISE}
      void main(){ vec2 q = w.xz / cell - .5, f = abs(fract(q + .5) - .5) * cell; vec2 id = floor(q + .5); float d = distance(w, cameraPosition);
        float lane = min(f.x, f.y), along = f.x < f.y ? w.z : w.x, road = 1. - smoothstep(5.6, 6.2, lane);
        vec3 c = uDeep * .10 + uHaze * .10; c *= mix(1.6, .55, road);
        float dash = (1. - smoothstep(.10, .22, lane)) * step(.5, fract(along / 5.)) * step(8., max(f.x, f.y)); c += vec3(.5, .45, .4) * dash * .5;
        float zebra = step(6.6, max(f.x, f.y)) * step(max(f.x, f.y), 9.) * road * step(.5, fract(lane / 1.2)); c += vec3(.3) * zebra * step(max(f.x, f.y), 9.);
        float lamp = length(vec2(lane - 6.6, (fract(along / 17.) - .5) * 17.)); vec3 lc = mix(uLit[2], uLit[int(mod(id.x + id.y * 3., 4.))], .5);
        c += lc * (exp(-lamp * lamp * .12) * .55 + exp(-lamp * lamp * 2.) * 1.6);
        c += lc * .35 * road * vn(w.xz * vec2(.35, .35)) * vn(w.xz * 1.3); // light lying on wet tarmac
        c = mix(c, uDeep * .42, .38 + .3 * vn(w.xz * .02 + uTime * .02)); c = mix(c, uHaze * .8, 1. - exp(-d * d * .00001));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
