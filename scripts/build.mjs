import * as esbuild from 'esbuild'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const distBrowser = join(root, 'dist/browser')
const distNode = join(root, 'dist/node')

mkdirSync(distBrowser, { recursive: true })
mkdirSync(distNode, { recursive: true })

await esbuild.build({
  entryPoints: [join(root, 'src/browser/index.ts')],
  bundle: true,
  format: 'esm',
  outfile: join(distBrowser, 'index.mjs'),
  platform: 'browser',
  sourcemap: true,
  minify: false,
})

await esbuild.build({
  entryPoints: [join(root, 'src/cli.ts')],
  bundle: true,
  format: 'esm',
  outfile: join(distNode, 'cli.js'),
  platform: 'node',
  sourcemap: true,
  banner: { js: '#!/usr/bin/env node' },
  external: ['ws'],
})

await esbuild.build({
  entryPoints: [join(root, 'src/mcp/index.ts')],
  bundle: true,
  format: 'esm',
  outfile: join(distNode, 'mcp.js'),
  platform: 'node',
  sourcemap: true,
  external: ['ws'],
})

const dashboard = readFileSync(join(root, 'src/relay/dashboard.html'), 'utf8')
mkdirSync(join(distNode, 'relay'), { recursive: true })
writeFileSync(join(distNode, 'relay/dashboard.html'), dashboard)

execSync('npx tsc -p tsconfig.declarations.json', { cwd: root, stdio: 'inherit' })

console.log('build ok: dist/browser/index.mjs, dist/browser/index.d.ts, dist/node/cli.js, dist/node/mcp.js')
