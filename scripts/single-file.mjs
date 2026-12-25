// Packs dist/ into one HTML file that runs anywhere: dist/packet-loss.html
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const dir = 'dist/assets/', files = readdirSync(dir)
const read = (e) => readFileSync(dir + files.find((f) => f.endsWith(e)), 'utf8')
const css = read('.css').replace(/@font-face\{[^}]*\}/g, (r) => {
  const f = r.match(/([\w.-]+\.woff2)/)?.[1]
  return f && /archivo-latin-wdth/.test(f) ? r.replace(/url\([^)]*\)/, `url(data:font/woff2;base64,${readFileSync(dir + f).toString('base64')})`) : ''
})
const js = read('.js').replaceAll('</script', '<\\/script')
let html = readFileSync('dist/index.html', 'utf8').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/, '')
html = html.replace('</body>', () => `<script type="module">${js}</script>\n</body>`)
html = html.replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\s*/g, '')
writeFileSync('dist/packet-loss.html', html)
console.log(Math.round(html.length / 1024) + ' KB')
