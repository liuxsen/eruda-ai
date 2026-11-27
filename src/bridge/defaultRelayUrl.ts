import { DEFAULT_TEAM_RELAY_BASE_PATH } from './parseRelayTarget.js'

export const DEFAULT_RELAY_PORT = 3080

/** HTTPS pages must use `wss:` (mixed-content blocks `ws:`). */
export function relayWsScheme(pageProtocol?: string): 'ws:' | 'wss:' {
  const protocol =
    pageProtocol ?? (typeof location !== 'undefined' ? location.protocol : 'http:')
  return protocol === 'https:' ? 'wss:' : 'ws:'
}

export type DefaultRelayUrlOptions = {
  basePath?: string
  /** Direct port on same host (e.g. 3080); omit for same-origin / reverse-proxy path. */
  relayPort?: number
}

function wsPathForBase(basePath: string): string {
  const base = basePath.replace(/\/+$/, '') || DEFAULT_TEAM_RELAY_BASE_PATH
  return base.endsWith('/ws') ? base : `${base}/ws`
}

/**
 * Default relay WebSocket URL from the current page origin (or explicit hostname).
 * Example: `ws://192.168.1.2:3080/eruda-mcp/ws`
 */
export function resolveDefaultRelayWsUrl(
  hostname?: string,
  pageProtocol?: string,
  opts?: DefaultRelayUrlOptions,
): string | null {
  if (typeof location === 'undefined' && !hostname?.trim()) return null

  const protocol =
    pageProtocol ?? (typeof location !== 'undefined' ? location.protocol : 'http:')
  const scheme = relayWsScheme(protocol)
  const basePath = opts?.basePath ?? DEFAULT_TEAM_RELAY_BASE_PATH
  const wsPath = wsPathForBase(basePath)

  const pageHost =
    (hostname ?? (typeof location !== 'undefined' ? location.hostname : '')).trim() || '127.0.0.1'

  const relayPort = opts?.relayPort
  if (relayPort != null && Number.isFinite(relayPort)) {
    // WebSocket has no browser CORS; always hit relay port (not Nuxt devProxy on :3000).
    return `${scheme}//${pageHost}:${relayPort}${wsPath}`
  }

  if (typeof location !== 'undefined' && !hostname) {
    const port = location.port?.trim()
    const authority = port ? `${pageHost}:${port}` : pageHost
    return `${scheme}//${authority}${wsPath}`
  }

  return `${scheme}//${pageHost}${wsPath}`
}