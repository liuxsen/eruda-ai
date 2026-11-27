import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveRelayRequestUrl } from './relayUrl.js'

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

export type RelaySpawnMode = 'server' | 'off'

export function relaySpawnMode(): RelaySpawnMode {
  const raw = (process.env.ERUDA_AI_RELAY_SPAWN ?? 'server').trim().toLowerCase()
  if (raw === 'off' || raw === 'none' || raw === '0' || raw === 'false') return 'off'
  if (raw === 'builtin' || raw === 'legacy') {
    console.error(
      '[eruda-ai] ERUDA_AI_RELAY_SPAWN=builtin is removed — use eruda-server (default server, or off for remote)',
    )
  }
  return 'server'
}

/** eruda-server exposes GET /api/ai/capabilities with publicBasePath; legacy eruda-ai relay does not. */
export async function teamRelayHealthy(relayUrl: string): Promise<boolean> {
  try {
    const res = await fetch(resolveRelayRequestUrl(relayUrl, '/api/ai/capabilities'), {
      signal: AbortSignal.timeout(1200),
    })
    if (!res.ok) return false
    const body = (await res.json()) as { publicBasePath?: unknown }
    return typeof body.publicBasePath === 'string'
  } catch {
    return false
  }
}

/** Something answers /health but is not eruda-server (deprecated local eruda-ai relay). */
export async function legacyRelayOccupyingPort(relayUrl: string): Promise<boolean> {
  try {
    const res = await fetch(resolveRelayRequestUrl(relayUrl, '/health'), {
      signal: AbortSignal.timeout(800),
    })
    if (!res.ok) return false
    const body = (await res.json()) as { ok?: boolean }
    if (body.ok !== true) return false
    return !(await teamRelayHealthy(relayUrl))
  } catch {
    return false
  }
}

function spawnTeamRelay(relayUrl: string): void {
  const url = new URL(relayUrl)
  const port = url.port || '3080'
  const host = process.env.ERUDA_MCP_HOST ?? '0.0.0.0'
  const customCli = process.env.ERUDA_AI_RELAY_SERVER_CLI

  const cmd = customCli && existsSync(customCli) ? process.execPath : 'npx'
  const args =
    customCli && existsSync(customCli)
      ? [customCli, 'start', '--port', port, '--host', host]
      : ['-y', '@eruda-mcp/eruda-server', 'start', '--port', port, '--host', host]

  const child = spawn(cmd, args, {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  })
  child.unref()
  console.error(`[eruda-ai] started background eruda-server on port ${port}`)
}

export async function ensureRelayRunning(relayUrl: string, _token: string): Promise<void> {
  if (await teamRelayHealthy(relayUrl)) return

  const mode = relaySpawnMode()
  if (mode === 'off') {
    console.error(
      '[eruda-ai] eruda-server not reachable at',
      relayUrl,
      '(ERUDA_AI_RELAY_SPAWN=off — start eruda-server manually or fix ERUDA_AI_RELAY_URL)',
    )
    return
  }

  if (await legacyRelayOccupyingPort(relayUrl)) {
    const port = new URL(relayUrl).port || '3080'
    console.error(
      `[eruda-ai] port ${port} is occupied by the removed eruda-ai relay — stop it, then use eruda-server (npx @eruda-mcp/eruda-server start --port ${port})`,
    )
    return
  }

  spawnTeamRelay(relayUrl)

  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 200))
    if (await teamRelayHealthy(relayUrl)) return
  }

  console.error('[eruda-ai] eruda-server still not reachable at', relayUrl)
}