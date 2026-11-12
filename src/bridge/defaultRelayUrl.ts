import { isRelayDevHost } from './relayHost.js'

export const DEFAULT_RELAY_PORT = 9240

/** HTTPS pages must use `wss:` (mixed-content blocks `ws:`). */
export function relayWsScheme(pageProtocol?: string): 'ws:' | 'wss:' {
  const protocol =
    pageProtocol ?? (typeof location !== 'undefined' ? location.protocol : 'http:')
  return protocol === 'https:' ? 'wss:' : 'ws:'
}

/**
 * Default relay WebSocket URL when opened via dev machine LAN IP (same host as relay).
 * Public page origins (test/prod domains) return null — user must enter LAN IP in the MCP panel.
 */
export function resolveDefaultRelayWsUrl(
  hostname?: string,
  pageProtocol?: string,
): string | null {
  const host =
    (hostname ?? (typeof location !== 'undefined' ? location.hostname : '')).trim() ||
    '127.0.0.1'
  if (!isRelayDevHost(host)) return null
  return `${relayWsScheme(pageProtocol)}//${host}:${DEFAULT_RELAY_PORT}/ws`
}
