// Pictures along the course, run by the bot. [COURSE=two] [SHORT=1] node scripts/shots.cjs <out dir> [seconds...]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path')
const out = process.argv[2] || 'shots', at = process.argv.slice(3).map(Number)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const srv = http.createServer((q, r) => { const f = path.join(__dirname, '../dist', q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d) }) })
srv.listen(0, async () => {
  fs.mkdirSync(out, { recursive: true })
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } })
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' && !/GPU stall|swiftshader/i.test(m.text())) console.log(m.text().slice(0, 1200)) }); p.on('pageerror', (e) => console.log('ERR', e.stack))
  await p.goto(`http://localhost:${srv.address().port}/`)
  await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/title.png` })
  await p.evaluate(([c, s]) => { nc.place(c); nc.begin(false); nc.useBot(s); nc.stop(); document.querySelector('#card').innerHTML = ''; document.querySelector('#fade').style.display = 'none' }, [process.env.COURSE || 'one', !!process.env.SHORT])
  let t = 0
  for (const s of at) {
    await p.evaluate((n) => nc.step(n), Math.round((s - t) * 120)); t = s
    await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${String(s).padStart(5, '0')}.png` })
  }
  await b.close(); srv.close()
})
