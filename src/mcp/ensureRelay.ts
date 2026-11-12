import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

async function relayHealthy(relayUrl: string): Promise<boolean> {
  try {
    const res = await fetch(new URL('/health', relayUrl), { signal: AbortSignal.timeout(800) })
    if (!res.ok) return false
    const body = (await res.json()) as { ok?: boolean }
    return body.ok === true
  } catch {
    return false
  }
}

function spawnRelay(token: string, relayUrl: string): void {
  const url = new URL(relayUrl)
  const port = url.port || '9240'
  const built = join(pkgRoot, 'dist/node/cli.js')
  const cmd = existsSync(built) ? process.execPath : 'npx'
  const args = existsSync(built)
    ? [built, 'relay', 'start', '--port', port, '--token', token]
    : ['tsx', join(pkgRoot, 'src/cli.ts'), 'relay', 'start', '--port', port, '--token', token]

  const child = spawn(cmd, args, {
    cwd: pkgRoot,
    detached: true,
    stdio: 'ignore',
    env: process.env,
  })
  child.unref()
  console.error(`[eruda-ai] relay not running — started background relay on port ${port}`)
}

export async function ensureRelayRunning(relayUrl: string, token: string): Promise<void> {
  if (await relayHealthy(relayUrl)) return

  spawnRelay(token, relayUrl)

  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 200))
    if (await relayHealthy(relayUrl)) return
  }

  console.error('[eruda-ai] relay still not reachable at', relayUrl)
}
