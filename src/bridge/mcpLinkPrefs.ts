export const MCP_AUTO_LINK_KEY = 'eruda-ai.mcpAutoLink'

/** Whether to auto-connect MCP on init / MCP tab open (default on). */
export function loadMcpAutoLink(fallback = true): boolean {
  if (typeof localStorage === 'undefined') return fallback
  const raw = localStorage.getItem(MCP_AUTO_LINK_KEY)
  if (raw === null) return fallback
  return raw === '1' || raw === 'true'
}

export function saveMcpAutoLink(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(MCP_AUTO_LINK_KEY, enabled ? '1' : '0')
}

export function toggleMcpAutoLink(): boolean {
  const next = !loadMcpAutoLink()
  saveMcpAutoLink(next)
  return next
}