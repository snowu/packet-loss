// The signs of the city: the 2D game's brands and its own pixel adverts, shown on LED screens and in neon.
import * as THREE from 'three'

const ART = import.meta.glob<string>('../art/*.png', { eager: true, query: '?inline', import: 'default' })
const art = (n: string) => ART[`../art/${n}.png`]

/** Wide screens: brand, line, picture, two colours. */
const WIDE: [string, string, string, string, string][] = [
  ['拉麺', 'OPEN ALL NIGHT', 'cat', '#ff3fb4', '#2a0a38'],
  ['KITE', 'RUN FASTER', 'shoe', '#29f3ff', '#07243c'],
  ['CALM+', 'FEEL NOTHING', 'pill', '#b5ff4d', '#123018'],
  ['NEXA', 'WE SEE YOU', 'eye', '#ffe14d', '#3a2408'],
  ['ORBIT', 'LEAVE TODAY', 'planet', '#b98bff', '#170e42'],
  ['KOI', 'COLD NOODLES', 'koi', '#29f3ff', '#0b1c46'],
  ['VOLT', 'STAY AWAKE', 'can', '#ffe14d', '#1f1440'],
  ['HELIX', 'BE SOMEONE ELSE', 'face', '#ff3fb4', '#160c40'],
]
/** Tall neon blades. */
const TALL: [string, string][] = [['電脳街', '#29f3ff'], ['ホテル', '#ff3fb4'], ['ZEN24', '#b5ff4d'], ['薬局', '#7dffcf'], ['PULSE', '#ffd23d'], ['カラオケ', '#b98bff'], ['酒場', '#ffd23d'], ['NOVA', '#29f3ff']]

export const SHEET = { wide: WIDE.length, tall: TALL.length }
/** Where each picture sits on the sheet, as u, v, width, height. */
export const wideAt = (i: number): [number, number, number, number] => [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 8, 1 / 4, 1 / 8]
export const tallAt = (i: number): [number, number, number, number] => [i / 8, 0.25, 1 / 8, 1 / 2]
export const wideColor = (i: number) => WIDE[i % WIDE.length][3]
export const tallColor = (i: number) => TALL[i % TALL.length][1]

let sheet: THREE.CanvasTexture | null = null
export function signs() {
  if (sheet) return sheet
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d')!, tex = sheet = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const font = "'Archivo Variable','Hiragino Sans','Noto Sans CJK JP','Yu Gothic',sans-serif"
  const fit = (t: string, w: number, size: number, weight = 850) => { do { g.font = `${weight} ${size}px ${font}`; size -= 2 } while (g.measureText(t).width > w && size > 8) }
  WIDE.forEach(([brand, line, pic, col, dark], i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 128
    const bg = g.createLinearGradient(x, y, x, y + 128); bg.addColorStop(0, dark); bg.addColorStop(1, col)
    const draw = (im?: HTMLImageElement) => {
      g.save(); g.beginPath(); g.rect(x, y, 256, 128); g.clip()
      g.fillStyle = dark; g.fillRect(x, y, 256, 128); g.globalAlpha = 0.38; g.fillStyle = bg; g.fillRect(x, y, 256, 128); g.globalAlpha = 1
      g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'left'
      fit(brand, 138, 58); g.fillText(brand, x + 12, y + 50)
      g.fillStyle = '#fff'; fit(line, 138, 19, 700); g.fillText(line, x + 13, y + 96)
      if (im) { // whole pixels, big ones
        const k = Math.min(94 / im.width, 104 / im.height), s = Math.max(1, Math.floor(k)); g.imageSmoothingEnabled = false
        g.drawImage(im, Math.round(x + 204 - (im.width * s) / 2), Math.round(y + 64 - (im.height * s) / 2), im.width * s, im.height * s)
      }
      g.restore(); tex.needsUpdate = true
    }
    draw()
    const im = new Image(); im.onload = () => draw(im); im.src = art(pic)
    void document.fonts?.load(`850 40px 'Archivo Variable'`).then(() => { if (im.complete) draw(im) })
  })
  TALL.forEach(([t, col], i) => {
    const x = i * 128, y = 256, n = [...t].length, step = Math.min(118, 470 / n)
    g.save(); g.fillStyle = '#0b0a1e'; g.fillRect(x, y, 128, 512)
    g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 14; g.strokeRect(x + 11, y + 11, 106, 490)
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.min(88, step * 0.86)}px ${font}`
    ;[...t].forEach((ch, k) => { // a tube has a white heart
      const cy = y + 256 + (k - (n - 1) / 2) * step
      g.fillStyle = col; g.shadowBlur = 18; g.fillText(ch, x + 64, cy)
      g.shadowBlur = 0; g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.fillText(ch, x + 64, cy); g.globalAlpha = 1
    })
    g.restore()
  })
  tex.needsUpdate = true
  return tex
}
