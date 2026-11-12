export const SESSION_ID_STORAGE_KEY = 'eruda-ai.sessionId'

const SESSION_ID_PREFIX = 'h5-'
const MAX_SESSION_ID_LEN = 64
const SESSION_ID_RE = /^[\w.-]+$/

export function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${SESSION_ID_PREFIX}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
  }
  return `${SESSION_ID_PREFIX}${Math.random().toString(36).slice(2, 14)}`
}

function isValidSessionId(id: string): boolean {
  return id.length > 0 && id.length <= MAX_SESSION_ID_LEN && SESSION_ID_RE.test(id)
}

function readStoredSessionId(): string {
  if (typeof localStorage === 'undefined') return ''
  const raw = localStorage.getItem(SESSION_ID_STORAGE_KEY)?.trim() ?? ''
  if (!raw) return ''
  if (!isValidSessionId(raw)) {
    localStorage.removeItem(SESSION_ID_STORAGE_KEY)
    return ''
  }
  return raw
}

function writeStoredSessionId(sessionId: string): void {
  if (typeof localStorage === 'undefined') return
  if (!isValidSessionId(sessionId)) return
  localStorage.setItem(SESSION_ID_STORAGE_KEY, sessionId)
}

/**
 * Stable per-origin session for MCP: random on first visit, then localStorage.
 * Explicit overrides (init / query) win and are persisted for later visits.
 */
export function getOrCreatePersistedSessionId(explicit?: string | null): string {
  const fromCaller = explicit?.trim()
  if (fromCaller) {
    writeStoredSessionId(fromCaller)
    return fromCaller
  }

  const stored = readStoredSessionId()
  if (stored) return stored

  const created = createSessionId()
  writeStoredSessionId(created)
  return created
}
