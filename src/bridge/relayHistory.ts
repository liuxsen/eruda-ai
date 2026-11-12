import { normalizeRelayHostPort } from './relayHost.js'

export const RELAY_HOST_HISTORY_KEY = 'eruda-ai.relayHostHistory'
export const LAST_RELAY_HOST_KEY = 'eruda-ai.relayHostPort'
export const MAX_RELAY_HOST_HISTORY = 20

export type RelayHostEntry = {
  hostPort: string
  usedAt: number
}

function readHistory(): RelayHostEntry[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(RELAY_HOST_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(row => {
        if (!row || typeof row !== 'object') return null
        const hostPort = normalizeRelayHostPort(String((row as RelayHostEntry).hostPort ?? ''))
        if (!hostPort) return null
        const usedAt = Number((row as RelayHostEntry).usedAt)
        return { hostPort, usedAt: Number.isFinite(usedAt) ? usedAt : 0 }
      })
      .filter((e): e is RelayHostEntry => e !== null)
      .slice(0, MAX_RELAY_HOST_HISTORY)
  } catch {
    return []
  }
}

function writeHistory(entries: RelayHostEntry[]): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(RELAY_HOST_HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_RELAY_HOST_HISTORY)))
}

export function loadRelayHostHistory(): RelayHostEntry[] {
  return readHistory().sort((a, b) => b.usedAt - a.usedAt)
}

export function addRelayHostHistory(hostPortInput: string): RelayHostEntry | null {
  const hostPort = normalizeRelayHostPort(hostPortInput)
  if (!hostPort) return null
  const now = Date.now()
  const rest = readHistory().filter(e => e.hostPort !== hostPort)
  const entry: RelayHostEntry = { hostPort, usedAt: now }
  writeHistory([entry, ...rest])
  saveLastRelayHostPort(hostPort)
  return entry
}

export function removeRelayHostHistory(hostPort: string): void {
  const normalized = normalizeRelayHostPort(hostPort)
  if (!normalized) return
  writeHistory(readHistory().filter(e => e.hostPort !== normalized))
}

export function clearRelayHostHistory(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(RELAY_HOST_HISTORY_KEY)
}

export function loadLastRelayHostPort(): string {
  if (typeof localStorage === 'undefined') return ''
  const fromLast = localStorage.getItem(LAST_RELAY_HOST_KEY)?.trim() ?? ''
  const normalized = normalizeRelayHostPort(fromLast)
  if (normalized) return normalized
  return ''
}

export function saveLastRelayHostPort(hostPortInput: string): void {
  if (typeof localStorage === 'undefined') return
  const hostPort = normalizeRelayHostPort(hostPortInput)
  if (!hostPort) return
  localStorage.setItem(LAST_RELAY_HOST_KEY, hostPort)
}
