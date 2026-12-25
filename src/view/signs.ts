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

let stencils: THREE.CanvasTexture | null = null
/** Stencils for the roofs, scuffed: a 4 by 4 sheet, of which the top two rows are used. */
export function paint() {
  if (stencils) return stencils
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d')!, t = stencils = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const cell = (i: number, f: () => void) => { g.save(); g.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128); f(); g.restore() }
  const draw = () => {
    g.clearRect(0, 0, 1024, 1024); g.fillStyle = g.strokeStyle = '#e9ecff'; g.textAlign = 'center'; g.textBaseline = 'middle'
    const text = (s: string, size: number, y = 0) => { g.font = `850 ${size}px 'Archivo Variable',sans-serif`; g.fillText(s, 0, y) }
    cell(0, () => { g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 108, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); text('H', 130, 6) })
    cell(1, () => { text('07', 170, 8); g.fillRect(-104, 88, 208, 10) })
    cell(2, () => { g.fillStyle = '#ffd23d'; g.beginPath(); g.rect(-116, -44, 232, 88); g.clip(); for (let i = -6; i < 7; i++) { g.beginPath(); g.moveTo(i * 44, 44); g.lineTo(i * 44 + 22, 44); g.lineTo(i * 44 + 110, -44); g.lineTo(i * 44 + 88, -44); g.fill() } })
    cell(3, () => { text('B-24', 92, -20); text('NO SIGNAL', 34, 48); g.lineWidth = 6; g.strokeRect(-116, -84, 232, 164) })
    cell(4, () => { g.lineWidth = 9; g.setLineDash([34, 16]); g.strokeRect(-108, -108, 216, 216) })
    cell(5, () => { text('12', 170, 8); g.fillRect(-104, -104, 208, 10) })
    cell(6, () => { g.fillStyle = '#ffd23d'; for (let i = 0; i < 3; i++) { const y = 50 - i * 52; g.beginPath(); g.moveTo(-70, y); g.lineTo(0, y - 46); g.lineTo(70, y); g.lineTo(70, y + 26); g.lineTo(0, y - 20); g.lineTo(-70, y + 26); g.fill() } })
    cell(7, () => { [6, 3, 9, 4, 12, 5, 3, 8, 6, 10, 3, 5].reduce((x, w, i) => { g.fillRect(x, -80, w * 1.4, 130); return x + w * 1.4 + 6 + (i % 3) * 2 }, -98); text('PKT 0451', 36, 78) })
    g.globalCompositeOperation = 'destination-out'; let n = 9; const r = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    for (let i = 0; i < 5200; i++) { g.globalAlpha = 0.25 + r() * 0.6; const s = r() ** 4 * 16 + 1; g.beginPath(); g.ellipse(r() * 1024, r() * 512, s * (0.5 + r()), s * 0.6, r() * 3, 0, 7); g.fill() }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; t.needsUpdate = true
  }
  draw(); void document.fonts?.load(`850 40px 'Archivo Variable'`).then(draw)
  return t
}
