// The signs of the city: the 2D game's brands and its own pixel adverts, shown on LED screens and in neon.
import * as THREE from 'three'

const ART = import.meta.glob<string>('../art/*.png', { eager: true, query: '?inline', import: 'default' })
const art = (n: string) => ART[`../art/${n}.png`]

/** Pictures of our own, in the same big pixels: # takes the sign's colour, o is white. */
const BITS: Record<string, string[]> = {
  look: ['.....##.....', '.#...##...#.', '..#......#..', '....####....', '..########..', '.###oooo###.', '###oo##oo###', '###oo##oo###', '.###oooo###.', '..########..', '....####....', '............'],
  brain: ['...####.....', '..#o####.##.', '.#o##.#####.', '.###.##.####', '####.###.###', '##.####.####', '###.##.#####', '.####.###.##', '..#######.#.', '....##.##...', '......##....', '.......#....'],
  hand: ['.....##.....', '..##.##.##..', '..##.##.##..', '..##.##.##.#', '..##.##.####', '..#########.', '#.########..', '##########..', '.###oooo##..', '..##o##o#...', '...#oooo#...', '...######...'],
  needle: ['.........##.', '........####', '.......###.#', '......##o#..', '.....##oo#..', '....##oo##..', '...##oo##...', '...#oo##....', '...####.....', '..##........', '.##.........', '#...........'],
  lungs: ['.....##.....', '.....##.....', '..##.##.##..', '.###.##.###.', '.####..####.', '####.##.####', '###o#..#o###', '####....####', '####....####', '###......###', '##........##', '............'],
  ear: ['...#####....', '..##...##...', '.##.###.##..', '.#.##.##.#..', '.#.#...#.#..', '.#.#..##.#..', '.#..###.##..', '.##..##.#...', '..##..###...', '...##.##....', '....###.....', '............'],
  heart: ['..##....##..', '.####..####.', '#oo########.', '#o#######.#.', '#########.##', '.######.....', '..####.####.', '...##.######', '....#.##o###', '......#oo###', '.......####.', '............'],
  runner: ['.......##...', '......####..', '......####..', '...#####....', '..#.####....', '.#..###.##..', '....###...#.', '...####.....', '..##..##....', '.##....##...', '##......#...', '#.......##..'],
  drone: ['##........##', '.##########.', '...##..##...', '..########..', '.###oooo###.', '.##oo..oo##.', '.##oo..oo##.', '.###oooo###.', '..########..', '....#..#....', '...#....#...', '............'],
}
const PINK = '#ff3fb4', CYAN = '#29f3ff', LIME = '#b5ff4d', GOLD = '#ffe14d', LILAC = '#b98bff', MINT = '#7dffcf'
/** Wide screens. `ad`: brand, line, picture. `law`: the city talking, in hazard stripes. `sum`: a number that only goes one way. */
type Wide = [kind: 'ad' | 'law' | 'sum', big: string, line: string, pic: string, color: string, dark: string]
const WIDE: Wide[] = [
  ['ad', '拉麺', 'OPEN ALL NIGHT', 'cat', PINK, '#2a0a38'], ['ad', 'MNEMO', 'SELL US A MEMORY', 'brain', LILAC, '#1a0e42'], ['law', 'CURFEW 22:00', 'STAY IN. STAY COUNTED.', '', GOLD, '#15121f'], ['ad', 'KITE', 'RUN FASTER', 'shoe', CYAN, '#07243c'],
  ['sum', '¢9,481,227,064', 'YOUR CITY OWES', '', PINK, '#1c0a2a'], ['ad', 'CALM+', 'FEEL NOTHING', 'pill', LIME, '#123018'], ['ad', 'RENT-A-LUNG', 'BREATHE BY THE MONTH', 'lungs', CYAN, '#06263a'], ['ad', 'NEXA', 'WE SEE YOU', 'eye', GOLD, '#3a2408'],
  ['law', 'REPORT A RUNNER', '¢5,000 AND A CLEAN NAME', 'runner', GOLD, '#15121f'], ['ad', 'ORBIT', 'LEAVE TODAY', 'planet', LILAC, '#170e42'], ['ad', 'SOMA-9', 'SLEEP IS LOST INCOME', 'needle', MINT, '#062c2a'], ['sum', 'DAY 2,117', 'WITHOUT SUN', '', CYAN, '#07162e'],
  ['ad', 'EIDOLON', 'CALL THE DEAD, 9¢ A MINUTE', 'skull', LILAC, '#150b34'], ['ad', 'KOI', 'COLD NOODLES', 'koi', CYAN, '#0b1c46'], ['law', 'AIR 412', 'DO NOT BREATHE DEEPLY', '', LIME, '#10160f'], ['ad', 'TWIN', 'A SPARE YOU, JUST IN CASE', 'face', PINK, '#2a0a34'],
  ['ad', 'HUSH', 'SILENCE, BY THE HOUR', 'ear', MINT, '#08262c'], ['ad', 'VOLT', 'STAY AWAKE', 'can', GOLD, '#1f1440'], ['law', 'SMILE', 'CAMERA 0451 SEES YOU', 'eye', CYAN, '#0c1220'], ['ad', '合成肉', 'GROWN THIS MORNING', 'bowl', GOLD, '#33200a'],
  ['sum', '312 / 900', 'YOUR SCORE HAS DROPPED', '', GOLD, '#241a08'], ['ad', 'HEARTBANK', 'MISS A PAYMENT, MISS A BEAT', 'heart', PINK, '#300a2c'], ['ad', 'HELIX', 'BE SOMEONE ELSE', 'face', PINK, '#160c40'], ['law', 'WAVE AT IT', 'DRONES ARE YOUR FRIENDS', 'drone', MINT, '#0a1a1c'],
  ['ad', 'DEBTLINE', 'YOU OWE. WE CAN WAIT.', 'hand', GOLD, '#2c1c06'], ['ad', 'AQUA', 'RAIN, NEARLY CLEAN', 'bottle', CYAN, '#062238'], ['sum', '41,882,018', 'PEOPLE. ONE FEWER THAN BEFORE', '', LILAC, '#120c2e'], ['law', 'SKY CLOSED', 'BY ORDER OF THE OWNERS', '', LILAC, '#121022'],
  ['ad', '義体', 'FLESH IS SLOW', 'hand', CYAN, '#08203a'], ['ad', 'OBEY FM', 'IT IS ALWAYS ON', 'ear', LIME, '#16280c'], ['sum', '97% LOST', 'PACKETS THIS HOUR', '', LIME, '#0f200e'], ['law', 'THIS IS NOT A WAY', 'ROOFS ARE PRIVATE', 'runner', PINK, '#1a0d1e'],
]
/** Tall neon blades. */
const TALL: [string, string][] = [['電脳街', CYAN], ['ホテル', PINK], ['ZEN24', LIME], ['薬局', MINT], ['PULSE', '#ffd23d'], ['カラオケ', LILAC], ['酒場', '#ffd23d'], ['NOVA', CYAN], ['闇市', PINK], ['CLINIC', MINT], ['質屋', '#ffd23d'], ['BODY', LILAC], ['夢', CYAN], ['24H', LIME], ['義眼', PINK], ['DATA', CYAN]]
/** Tall posters: a picture, a big word, a small line. */
const POST: [string, string, string, string, string][] = [
  ['WANTED', 'FOR RUNNING', 'runner', GOLD, '#2a1c08'], ['SEEN', 'NEXA NEVER BLINKS', 'eye', CYAN, '#071e38'], ['CALL HER', 'EIDOLON KEEPS THEM ALL', 'skull', LILAC, '#170c3a'], ['FORGET', 'MNEMO PAYS TODAY', 'brain', PINK, '#2c0a36'],
  ['OBEY', 'IT IS EASIER', 'drone', LIME, '#12260e'], ['PAY', 'OR WE TAKE IT BACK', 'heart', PINK, '#2e0a26'], ['BREATHE', 'FIRST MONTH FREE', 'lungs', MINT, '#06282a'], ['BETTER', 'THAN YOU WERE', 'face', LILAC, '#150e42'],
]
/** Pictures of light, over a projector. */
const HOLO: [string, string][] = [['koi', CYAN], ['eye', GOLD], ['skull', LILAC], ['cat', PINK], ['face', MINT], ['hand', CYAN], ['planet', LILAC], ['runner', GOLD]]

// The sheet, 2048 a side: four rows of wide screens, one of blades, one of posters, one of holograms.
type Cell = [u: number, v: number, w: number, h: number]
const family = (n: number, at: (i: number) => Cell, color: (i: number) => string) => ({ n, at, color })
export const wide = family(WIDE.length, (i) => [(i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 16, 1 / 8, 1 / 16], (i) => WIDE[i][4])
export const tall = family(TALL.length, (i) => [i / 16, 0.5, 1 / 16, 1 / 4], (i) => TALL[i][1])
export const post = family(POST.length, (i) => [i / 8, 0.25, 1 / 8, 1 / 4], (i) => POST[i][3])
export const holo = family(HOLO.length, (i) => [i / 8, 0.125, 1 / 8, 1 / 8], (i) => HOLO[i][1])

let sheet: THREE.CanvasTexture | null = null
export function signs() {
  if (sheet) return sheet
  const c = document.createElement('canvas'); c.width = c.height = 2048
  const g = c.getContext('2d')!, tex = sheet = new THREE.CanvasTexture(c), pics = new Map<string, HTMLImageElement>()
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const font = "'Archivo Variable','Hiragino Sans','Noto Sans CJK JP','Yu Gothic',sans-serif"
  const fit = (t: string, w: number, size: number, weight = 850) => { do { g.font = `${weight} ${size}px ${font}`; size -= 2 } while (g.measureText(t).width > w && size > 8) }
  /** words on as many lines as they need, round a middle */
  const lines = (t: string, x: number, y: number, w: number, size: number, weight = 700) => {
    g.font = `${weight} ${size}px ${font}`; const out: string[] = []
    for (const word of t.split(' ')) { const last = out[out.length - 1]; if (last && g.measureText(`${last} ${word}`).width <= w) out[out.length - 1] = `${last} ${word}`; else out.push(word) }
    out.forEach((l, i) => g.fillText(l, x, y + (i - (out.length - 1) / 2) * size * 1.12))
  }
  /** whole pixels, big ones */
  const picture = (name: string, x: number, y: number, w: number, h: number, col: string) => {
    const bits = BITS[name], im = pics.get(name); g.imageSmoothingEnabled = false
    if (bits) { const s = Math.floor(Math.min(w / 12, h / 12)); bits.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; g.fillStyle = ch === 'o' ? '#fff' : col; g.fillRect(Math.round(x - 6 * s) + i * s, Math.round(y - 6 * s) + j * s, s, s) })) }
    else if (im) { const s = Math.max(1, Math.floor(Math.min(w / im.width, h / im.height))); g.drawImage(im, Math.round(x - (im.width * s) / 2), Math.round(y - (im.height * s) / 2), im.width * s, im.height * s) }
  }
  const cell = (x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(); g.restore() }
  const wash = (w: number, h: number, col: string, dark: string) => { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, dark); bg.addColorStop(1, col); g.fillStyle = dark; g.fillRect(0, 0, w, h); g.globalAlpha = 0.38; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.globalAlpha = 1 }
  const stripes = (y: number, w: number, h: number, col: string) => { g.fillStyle = col; for (let i = -1; i < w / 24 + 1; i++) { g.beginPath(); g.moveTo(i * 24, y + h); g.lineTo(i * 24 + 12, y + h); g.lineTo(i * 24 + 12 + h, y); g.lineTo(i * 24 + h, y); g.fill() } }
  const draw = () => {
    g.textBaseline = 'middle'
    WIDE.forEach(([kind, big, line, pic, col, dark], i) => cell((i % 8) * 256, Math.floor(i / 8) * 128, 256, 128, () => {
      if (kind === 'law') { // the city's own notices: flat, square and striped
        g.fillStyle = dark; g.fillRect(0, 0, 256, 128); stripes(0, 256, 14, col); stripes(114, 256, 14, col)
        if (pic) picture(pic, 212, 64, 72, 84, col)
        g.textAlign = pic ? 'left' : 'center'; const x = pic ? 12 : 128, w = pic ? 154 : 236
        g.fillStyle = col; if (big.length > 12) lines(big, x, 50, w, 26, 850); else { fit(big, w, 48); g.fillText(big, x, 50) }
        g.fillStyle = '#fff'; fit(line, w, 17, 700); g.fillText(line, x, 95)
      } else if (kind === 'sum') { // one number, and a line falling away behind it
        wash(256, 128, col, dark); g.strokeStyle = col; g.globalAlpha = 0.45; g.lineWidth = 3; g.beginPath(); for (let k = 0; k <= 16; k++) g.lineTo(k * 16, 40 + k * 4.4 + ((k * 37) % 11) * 2.4 - 12); g.stroke(); g.globalAlpha = 1
        g.textAlign = 'center'; g.fillStyle = '#fff'; fit(line, 232, 18, 700); g.fillText(line, 128, 28); fit(big, 236, 58); g.fillStyle = col; g.fillText(big, 128, 76)
        for (let k = 0; k < 24; k++) { g.globalAlpha = k < 7 ? 1 : 0.25; g.fillRect(10 + k * 10, 111, 7, 7) } g.globalAlpha = 1
      } else {
        wash(256, 128, col, dark); g.fillStyle = col; g.textAlign = 'left'; fit(big, 138, 58); g.fillText(big, 12, 46)
        g.fillStyle = '#fff'; if (line.length > 15) lines(line, 13, 93, 142, 17); else { fit(line, 138, 19, 700); g.fillText(line, 13, 96) }
        picture(pic, 204, 64, 94, 104, col)
      }
    }))
    TALL.forEach(([t, col], i) => cell(i * 128, 512, 128, 512, () => {
      const n = [...t].length, step = Math.min(118, 470 / n)
      g.fillStyle = '#0b0a1e'; g.fillRect(0, 0, 128, 512)
      g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 14; g.strokeRect(11, 11, 106, 490)
      g.textAlign = 'center'; g.font = `800 ${Math.min(88, step * 0.86)}px ${font}`
      ;[...t].forEach((ch, k) => { // a tube has a white heart
        const cy = 256 + (k - (n - 1) / 2) * step
        g.fillStyle = col; g.shadowBlur = 18; g.fillText(ch, 64, cy)
        g.shadowBlur = 0; g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.fillText(ch, 64, cy); g.globalAlpha = 1
      })
    }))
    POST.forEach(([big, line, pic, col, dark], i) => cell(i * 256, 1024, 256, 512, () => {
      wash(256, 512, col, dark); g.strokeStyle = col; g.globalAlpha = 0.5; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(128, 190, 70 + k * 34, 0, 7); g.stroke() } g.globalAlpha = 1
      picture(pic, 128, 190, 204, 210, col); g.textAlign = 'center'; g.fillStyle = col; fit(big, 228, 74); g.fillText(big, 128, 378); g.fillStyle = '#fff'; lines(line, 128, 440, 220, 22); stripes(488, 256, 24, col)
    }))
    HOLO.forEach(([pic, col], i) => cell(i * 256, 1536, 256, 256, () => { // only its light shows, so the ground is black
      g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); picture(pic, 128, 128, 220, 220, col); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; g.fillStyle = col; g.fillRect(0, 0, 256, 256)
    }))
    tex.needsUpdate = true
  }
  draw() // and once more when the pictures and the typeface are in: all at once, as each time the whole sheet goes to the graphics card
  const names = [...new Set([...WIDE.map((o) => o[3]), ...POST.map((o) => o[2]), ...HOLO.map((o) => o[0])])].filter((n) => n && !BITS[n])
  void Promise.allSettled([document.fonts?.load(`850 40px 'Archivo Variable'`), ...names.map((n) => new Promise<void>((ok) => { const im = new Image(); im.onload = () => { pics.set(n, im); ok() }; im.onerror = () => ok(); im.src = art(n) }))]).then(draw)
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

let walls: THREE.CanvasTexture | null = null
/** What the runners paint on the walls you can run along: a 2 by 2 sheet of murals, worn through to the brick. */
export function murals() {
  if (walls) return walls
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024
  const g = c.getContext('2d', { willReadFrequently: false })!, t = walls = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  // [the word, picture, ground, picture's colour, shade]
  const SET: [string, string, string, string, string][] = [['RUN', 'runner', '#f2c230', '#1b1440', '#e07a2a'], ['HOLD ON', 'hand', '#38c6cf', '#f4efdc', '#1b5f8c'], ['LOOK UP', 'look', '#8d6ce0', '#ffe9a8', '#4a2f96'], ['STILL HERE', 'heart', '#efe6cf', '#2aa79b', '#d9a441']]
  const draw = () => {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, 2048, 1024); g.textBaseline = 'middle'; g.textAlign = 'center'
    SET.forEach(([word, pic, ground, ink, shade], i) => {
      g.save(); g.translate((i % 2) * 1024, Math.floor(i / 2) * 512); g.beginPath(); g.rect(10, 10, 1004, 492); g.clip()
      g.fillStyle = ground; g.fillRect(0, 0, 1024, 512)
      g.fillStyle = shade; for (let k = 0; k < 9; k++) { const y = 26 + k * 56, x = (k * 173) % 420; g.fillRect(x, y, 260 + (k * 97) % 330, 20); g.fillRect(x + 640, y + 26, 300, 9) } // speed, both ways
      g.beginPath(); g.arc(256, 256, 226, 0, 7); g.fill()
      const bits = BITS[pic], s = 31
      for (const [ox, oy, a] of [[12, 12, 1], [0, 0, 0]]) bits.forEach((row, j) => [...row].forEach((ch, x) => { if (ch === '.') return; g.fillStyle = a ? 'rgba(10,8,30,.55)' : ch === 'o' ? '#fff' : ink; g.fillRect(256 - 6 * s + x * s + ox, 256 - (bits.length * s) / 2 + j * s + oy, s + 0.5, s + 0.5) }))
      const w = word.split(' '), size = Math.min(230, 1020 / Math.max(...w.map((q) => q.length)) * 0.72, 400 / w.length)
      g.font = `850 ${size}px 'Archivo Variable',sans-serif`
      w.forEach((q, k) => { const y = 256 + (k - (w.length - 1) / 2) * size * 0.98; g.fillStyle = 'rgba(10,8,30,.6)'; g.fillText(q, 750 + 10, y + 10, 500); g.fillStyle = ink; g.fillText(q, 750, y, 500) })
      g.restore()
    })
    g.globalCompositeOperation = 'destination-out'; let n = 5; const r = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    for (let i = 0; i < 60; i++) { // flaked off in patches, a chip at a time, thickest in the middle
      const x = r() * 2048, y = r() * 1024, wide = 20 + r() * 70, tall = 14 + r() * 40
      for (let k = 0; k < 130; k++) { const a = r() * 6.283, d = r() ** 0.8, s = (1 - d) * 11 + 2; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(x + Math.cos(a) * d * wide, y + Math.sin(a) * d * tall, s * (0.6 + r() * 1.6), s * (0.4 + r() * 0.7)) }
    }
    for (let i = 0; i < 5000; i++) { g.globalAlpha = 0.2 + r() * 0.5; const s = r() ** 3 * 5 + 1; g.fillRect(r() * 2048, r() * 1024, s * 1.6, s) }
    for (let i = 0; i < 150; i++) { g.globalAlpha = 0.12 + r() * 0.2; g.fillRect(r() * 2048, r() * 1024, 2 + r() * 5, 60 + r() * 200) } // where rain has run down
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; t.needsUpdate = true
  }
  draw(); void document.fonts?.load(`850 40px 'Archivo Variable'`).then(draw)
  return t
}
