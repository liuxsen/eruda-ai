import { DEFAULT_RELAY_PORT, relayWsScheme } from './defaultRelayUrl.js'

/** eruda-server public base path (same-origin / reverse proxy). */
export const DEFAULT_TEAM_RELAY_BASE_PATH = '/eruda-mcp'

export type ParseRelayTargetOptions = {
  pageProtocol?: string
  defaultBasePath?: string
  defaultPort?: number
}

export type ParsedRelayTarget = {
  relayUrl: string
  label: string
}

function wsSchemeForInput(scheme: string, pageProtocol?: string): 'ws:' | 'wss:' {
  const s = scheme.toLowerCase()
  if (s === 'wss:' || s === 'https:') return 'wss:'
  if (s === 'ws:' || s === 'http:') return 'ws:'
  return relayWsScheme(pageProtocol)
}

function basePathOnly(pathname: string, defaultPath: string): string {
  const p = pathname.replace(/\/+$/, '') || ''
  if (!p || p === '/') return defaultPath
  if (p.endsWith('/ws')) return p.slice(0, -3) || defaultPath
  if (p.includes('/eruda-mcp')) return DEFAULT_TEAM_RELAY_BASE_PATH
  return p.startsWith('/') ? p : `/${p}`
}

function wsPathForBase(basePath: string): string {
  const base = basePath.replace(/\/+$/, '') || DEFAULT_TEAM_RELAY_BASE_PATH
  return `${base}/ws`
}

function labelFromRelayUrl(relayUrl: string): string {
  try {
    const u = new URL(relayUrl)
    const port = u.port ? `:${u.port}` : ''
    const path = u.pathname.replace(/\/ws$/, '') || u.pathname
    const pathLabel = path === '/' ? '' : path
    return `${u.hostname}${port}${pathLabel}`
  } catch {
    return relayUrl.replace(/^wss?:\/\//, '')
  }
}

/**
 * Relay WebSocket URL (includes `/ws` path segment).
 * Accepts host, host:port, http(s)://…, ws(s)://…, domains, IPs.
 */
export function parseRelayTarget(
  input: string,
  opts?: ParseRelayTargetOptions,
): ParsedRelayTarget | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  const pageProtocol =
    opts?.pageProtocol ?? (typeof location !== 'undefined' ? location.protocol : 'http:')
  const defaultPath = opts?.defaultBasePath ?? DEFAULT_TEAM_RELAY_BASE_PATH
  const defaultPort = opts?.defaultPort ?? DEFAULT_RELAY_PORT

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) || trimmed.startsWith('//')

  if (hasScheme) {
    try {
      const base =
        typeof location !== 'undefined' ? location.href : 'http://localhost/'
      const u = new URL(trimmed, base)
      const wsScheme = wsSchemeForInput(u.protocol, pageProtocol)
      const path = wsPathForBase(basePathOnly(u.pathname, defaultPath))
      u.protocol = wsScheme
      u.pathname = path
      u.search = ''
      u.hash = ''
      const relayUrl = u.toString()
      return { relayUrl, label: labelFromRelayUrl(relayUrl) }
    } catch {
      // fall through
    }
  }

  const hostPort = trimmed.replace(/^\/+|\/+$/g, '')
  if (!hostPort) return null

  const wsScheme = relayWsScheme(pageProtocol)
  const withPath = hostPort.includes('/')
  if (withPath) {
    try {
      const u = new URL(`${wsScheme}//${hostPort}`)
      const path = wsPathForBase(basePathOnly(u.pathname, defaultPath))
      u.protocol = wsScheme
      u.pathname = path
      u.search = ''
      u.hash = ''
      const relayUrl = u.toString()
      return { relayUrl, label: labelFromRelayUrl(relayUrl) }
    } catch {
      return null
    }
  }

  let host = hostPort
  let port: string | null = null
  const lastColon = hostPort.lastIndexOf(':')
  if (lastColon > 0 && /^\d+$/.test(hostPort.slice(lastColon + 1))) {
    host = hostPort.slice(0, lastColon)
    port = hostPort.slice(lastColon + 1)
  }

  const path = wsPathForBase(defaultPath)
  const authority = port ? `${host}:${port}` : host
  const relayUrl = `${wsScheme}//${authority}${path}`
  return { relayUrl, label: labelFromRelayUrl(relayUrl) }
}