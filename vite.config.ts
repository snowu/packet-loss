import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string
const builtAt = new Date().toISOString()
let id = process.env.GITHUB_SHA
if (!id) { try { id = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() } catch { id = builtAt } }

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  define: { __BUILD__: JSON.stringify(id) },
  test: { include: ['tests/**/*.test.ts'] },
  plugins: [{
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      // installed copies ask for version.json to see whether there is a newer release
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id, version, builtAt }) })
      const files = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle).filter((f) => !f.endsWith('.html') && !/latin-ext|vietnamese/.test(f))]
      const sw = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const RELEASE = ${JSON.stringify(id)}\nconst FILES = ${JSON.stringify(files)}\n${sw}` })
    },
  }],
})
