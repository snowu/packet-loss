// Renders art/icon.html into the app icons. node scripts/icon.cjs [out dir]
const { chromium } = require('playwright'), path = require('path')
;(async () => {
  const out = process.argv[2] || path.join(__dirname, '../public')
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage()
  p.on('console', (m) => m.type() === 'error' && console.log(m.text()))
  await p.goto('file://' + path.join(__dirname, '../art/icon.html')); await p.waitForFunction('window.done')
  for (const [name, n] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180], ['icon-64', 64]]) {
    const url = await p.evaluate((n) => { let s = document.querySelector('canvas'); for (let w = 1024; w > n;) { w = Math.max(n, w / 2); const d = document.createElement('canvas'); d.width = d.height = w; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, w, w); s = d } return s.toDataURL('image/png') }, n)
    require('fs').writeFileSync(path.join(out, name + '.png'), Buffer.from(url.split(',')[1], 'base64'))
  }
  await b.close()
})()
