import type { BridgeConfig } from './client.js'
import { DEFAULT_TEAM_RELAY_BASE_PATH, parseRelayTarget } from './parseRelayTarget.js'
import { DEFAULT_RELAY_PORT, relayWsScheme } from './defaultRelayUrl.js'

const pageHref = (): string =>
  typeof location !== 'undefined' ? location.href : 'http://localhost/'

function wsPathForBase(basePath: string): string {
  const base = basePath.replace(/\/+$/, '') || DEFAULT_TEAM_RELAY_BASE_PATH
  return base.endsWith('/ws') ? base : `${base}/ws`
}

/** Normalize relay URL to `ws(s)://host/.../ws` (no query). */
export function normalizeRelayWsUrl(relayUrl: string): string {
  const u = new URL(relayUrl.trim(), pageHref())
  if (u.protocol === 'http:') u.protocol = 'ws:'
  if (u.protocol === 'https:') u.protocol = 'wss:'
  let path = u.pathname.replace(/\/+$/, '') || ''
  if (!path.endsWith('/ws')) {
    if (path.endsWith('/eruda-mcp') || path === '') {
      path = wsPathForBase(path || DEFAULT_TEAM_RELAY_BASE_PATH)
    } else {
      path = `${path}/ws`
    }
  }
  u.pathname = path
  u.search = ''
  u.hash = ''
  return u.toString()
}

/** Stored MCP panel URLs → canonical ws base (no :3000 devProxy). */
export function coerceLoopbackDevRelayBase(relayUrl: string): string {
  if (!relayUrl.trim()) return relayUrl
  return normalizeRelayWsUrl(relayUrl)
}

export function resolveRelayWsUrl(config: Pick<BridgeConfig, 'relayUrl' | 'sessionId' | 'token'>): string {
  const u = new URL(normalizeRelayWsUrl(config.relayUrl), pageHref())
  u.searchParams.set('sessionId', config.sessionId)
  u.searchParams.set('token', config.token)
  return u.toString()
}

function canonicalRelayBase(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const parsed = parseRelayTarget(trimmed)
  const raw = parsed?.relayUrl ?? trimmed
  try {
    return normalizeRelayWsUrl(raw)
  } catch {
    return null
  }
}

/** Compare relay bases (ws path, host, port) ignoring query/session. */
export function relayWsBasesMatch(a: string, b: string): boolean {
  const ca = canonicalRelayBase(a)
  const cb = canonicalRelayBase(b)
  if (!ca || !cb) return a.trim() === b.trim()
  return ca === cb
}