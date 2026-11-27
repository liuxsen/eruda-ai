import { normalizeRelayHostPort } from './relayHost.js'

export const RELAY_HOST_HISTORY_KEY = 'eruda-ai.relayHostHistory'
export const LAST_RELAY_HOST_KEY = 'eruda-ai.relayHostLast'
/** @deprecated stored as hostPort */
export const LAST_RELAY_HOST_LEGACY_KEY = 'eruda-ai.relayHostPort'
export const MAX_RELAY_HOST_HISTORY = 20

export type RelayHostEntry = {
  /** Display + re-apply input. */
  label: string
  usedAt: number
  /** Optional canonical ws base when label alone is ambiguous. */
  relayUrl?: string
}

/** @deprecated use `label` */
export type LegacyRelayHostEntry = {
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
        const rec = row as RelayHostEntry & LegacyRelayHostEntry
        let label = String(rec.label ?? '').trim()
        if (!label && rec.hostPort) {
          label = normalizeRelayHostPort(rec.hostPort) ?? rec.hostPort.trim()
        }
        if (!label) return null
        const usedAt = Number(rec.usedAt)
        const relayUrlRaw = typeof rec.relayUrl === 'string' ? rec.relayUrl.trim() : ''
        const entry: RelayHostEntry = {
          label,
          usedAt: Number.isFinite(usedAt) ? usedAt : 0,
        }
        if (relayUrlRaw) entry.relayUrl = relayUrlRaw
        return entry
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

export function addRelayHostHistory(
  labelInput: string,
  relayUrl?: string,
): RelayHostEntry | null {
  const label = labelInput.trim()
  if (!label) return null
  const now = Date.now()
  const rest = readHistory().filter(e => e.label !== label)
  const entry: RelayHostEntry = { label, usedAt: now, relayUrl: relayUrl?.trim() || undefined }
  writeHistory([entry, ...rest])
  saveLastRelayTarget(label, entry.relayUrl)
  return entry
}

export function removeRelayHostHistory(label: string): void {
  const key = label.trim()
  if (!key) return
  writeHistory(readHistory().filter(e => e.label !== key))
}

export function clearRelayHostHistory(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(RELAY_HOST_HISTORY_KEY)
}

export function loadLastRelayTarget(): { label: string; relayUrl?: string } | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(LAST_RELAY_HOST_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { label?: string; relayUrl?: string }
      const label = String(parsed.label ?? '').trim()
      if (label) {
        return { label, relayUrl: parsed.relayUrl?.trim() || undefined }
      }
    } catch {
      // legacy plain string
      const label = raw.trim()
      if (label) return { label }
    }
  }
  const legacy = localStorage.getItem(LAST_RELAY_HOST_LEGACY_KEY)?.trim() ?? ''
  const fromLegacy = normalizeRelayHostPort(legacy)
  if (fromLegacy) return { label: fromLegacy }
  return null
}

export function saveLastRelayTarget(label: string, relayUrl?: string): void {
  if (typeof localStorage === 'undefined') return
  const trimmed = label.trim()
  if (!trimmed) return
  localStorage.setItem(LAST_RELAY_HOST_KEY, JSON.stringify({ label: trimmed, relayUrl }))
}

/** @deprecated use `loadLastRelayTarget` */
export function loadLastRelayHostPort(): string {
  return loadLastRelayTarget()?.label ?? ''
}

/** @deprecated use `saveLastRelayTarget` */
export function saveLastRelayHostPort(hostPortInput: string): void {
  saveLastRelayTarget(hostPortInput)
}
