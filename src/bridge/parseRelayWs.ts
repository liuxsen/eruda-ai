import type { BridgeConfig } from './client.js'

const STORAGE_KEY = 'eruda-ai.relayWsUrl'

/** Build full WebSocket URL (query carries sessionId + token). */
export function formatRelayWsUrl(config: Pick<BridgeConfig, 'relayUrl' | 'sessionId' | 'token'>): string {
  const u = new URL(config.relayUrl, typeof location !== 'undefined' ? location.href : 'http://localhost')
  u.searchParams.set('sessionId', config.sessionId)
  u.searchParams.set('token', config.token)
  return u.toString()
}

/** Parse `ws://host:port/ws?sessionId=…&token=…` into bridge config. */
export function parseRelayWsUrl(input: string): Pick<BridgeConfig, 'relayUrl' | 'sessionId' | 'token'> | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  try {
    const u = new URL(trimmed, typeof location !== 'undefined' ? location.href : 'http://localhost')
    const sessionId = u.searchParams.get('sessionId') ?? ''
    const token = u.searchParams.get('token') ?? ''
    u.search = ''
    const relayUrl = u.toString()
    if (!sessionId || !token) return null
    return { relayUrl, sessionId, token }
  } catch {
    return null
  }
}

export function loadSavedRelayWsUrl(): string {
  if (typeof localStorage === 'undefined') return ''
  return localStorage.getItem(STORAGE_KEY) ?? ''
}

export function saveRelayWsUrl(url: string): void {
  if (typeof localStorage === 'undefined') return
  if (url.trim()) localStorage.setItem(STORAGE_KEY, url.trim())
  else localStorage.removeItem(STORAGE_KEY)
}

export { STORAGE_KEY as RELAY_WS_STORAGE_KEY }
