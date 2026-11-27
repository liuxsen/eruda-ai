import { DEFAULT_RELAY_PORT, relayWsScheme } from './defaultRelayUrl.js'
import { DEFAULT_TEAM_RELAY_BASE_PATH } from './parseRelayTarget.js'

/** `192.168.0.1:3080` → relay WebSocket URL. */
export function hostPortToRelayUrl(hostPort: string, pageProtocol?: string): string {
  const hp = normalizeRelayHostPort(hostPort)
  if (!hp) return ''
  const [host, port] = hp.includes(':') ? splitHostPort(hp) : [hp, String(DEFAULT_RELAY_PORT)]
  return `${relayWsScheme(pageProtocol)}//${host}:${port}${DEFAULT_TEAM_RELAY_BASE_PATH}/ws`
}

function splitHostPort(hp: string): [string, string] {
  const idx = hp.lastIndexOf(':')
  if (idx <= 0) return [hp, String(DEFAULT_RELAY_PORT)]
  return [hp.slice(0, idx), hp.slice(idx + 1)]
}

/** Accept `ip:port`, `ip`, or `ws(s)://ip:port/...` → canonical `host:port`. */
export function normalizeRelayHostPort(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  if (/^https?:\/\//i.test(trimmed) || /^wss?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed)
      const port = u.port || String(DEFAULT_RELAY_PORT)
      const host = u.hostname
      if (!host) return null
      return `${host}:${port}`
    } catch {
      return null
    }
  }

  const hostPort = trimmed.replace(/^\/+|\/+$/g, '')
  if (!hostPort || /\s/.test(hostPort)) return null

  if (!hostPort.includes(':')) {
    if (!isValidHostToken(hostPort)) return null
    return `${hostPort}:${DEFAULT_RELAY_PORT}`
  }

  const [host, port] = splitHostPort(hostPort)
  if (!host || !isValidHostToken(host) || !/^\d+$/.test(port)) return null
  const n = Number(port)
  if (!Number.isInteger(n) || n < 1 || n > 65535) return null
  return `${host}:${port}`
}

function isValidHostToken(host: string): boolean {
  if (!host) return false
  if (host === 'localhost') return true
  if (/^[\d.]+$/.test(host)) return true
  return /^[a-zA-Z0-9.-]+$/.test(host)
}

export function isRelayDevHost(host: string): boolean {
  const h = host.trim().toLowerCase()
  if (!h) return false
  if (h === 'localhost') return true
  if (
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  ) {
    return true
  }
  return false
}