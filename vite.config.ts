import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/** Fills in sw.js with this build's id and the files that make up the app shell. Records stay out: they're cached as they play. */
function serviceWorker(): Plugin {
  return {
    name: 'trainwreck-sw',
    apply: 'build',
    closeBundle() {
      const out = 'dist'
      const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
      const shell = walk(out).map(p => relative(out, p).split('\\').join('/'))
        .filter(p => !p.startsWith('tracks/') && p !== 'sw.js')
      const sw = readFileSync(join(out, 'sw.js'), 'utf8')
        .replace('__BUILD__', Date.now().toString(36))
        .replace('__ASSETS__', JSON.stringify(['./', ...shell.map(p => './' + p)]))
      writeFileSync(join(out, 'sw.js'), sw)
    },
  }
}

export default defineConfig({ plugins: [react(), serviceWorker()], base: './', build: { assetsInlineLimit: 0 } })
