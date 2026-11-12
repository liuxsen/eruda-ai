import type erudaTypes from 'eruda'
import {
  addRelayHostHistory,
  clearRelayHostHistory,
  connectBridge,
  disconnectBridge,
  getActiveBridge,
  hostPortToRelayUrl,
  loadLastRelayHostPort,
  loadRelayHostHistory,
  isRelayDevHost,
  normalizeRelayHostPort,
  removeRelayHostHistory,
  saveLastRelayHostPort,
  type BridgeConfig,
} from '../bridge/index.js'
import { resolveDefaultRelayWsUrl } from '../bridge/defaultRelayUrl.js'
import { getOrCreatePersistedSessionId } from '../bridge/persistedSessionId.js'

export interface McpPanelDefaults {
  relayUrl?: string
  sessionId?: string
  token?: string
}

let panelDefaults: McpPanelDefaults = {}
let panelRelayOverride: string | null = null

export function setMcpPanelDefaults(defaults: McpPanelDefaults): void {
  panelDefaults = { ...defaults }
}

export function setMcpPanelRelayUrl(relayUrl: string | null): void {
  panelRelayOverride = relayUrl
}

function relayUrlFromLastHost(): string | null {
  const last = loadLastRelayHostPort()
  if (!last) return null
  return hostPortToRelayUrl(last)
}

export function resolveMcpBridgeConfig(
  bridge?: McpPanelDefaults,
): Pick<BridgeConfig, 'relayUrl' | 'sessionId' | 'token'> {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
  return {
    relayUrl:
      panelRelayOverride ??
      bridge?.relayUrl ??
      q?.get('relay') ??
      panelDefaults.relayUrl ??
      relayUrlFromLastHost() ??
      resolveDefaultRelayWsUrl() ??
      '',
    sessionId: getOrCreatePersistedSessionId(
      bridge?.sessionId ?? q?.get('sessionId') ?? panelDefaults.sessionId ?? null,
    ),
    token: bridge?.token ?? q?.get('token') ?? panelDefaults.token ?? 'dev',
  }
}

const PANEL_CSS = `
.eruda-mcp-panel {
  padding: 12px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--eruda-fg, #333);
  box-sizing: border-box;
}
.eruda-mcp-panel * {
  box-sizing: border-box;
}
.eruda-mcp-panel h3 {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
}
.eruda-mcp-panel .eruda-mcp-label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  opacity: 0.8;
}
.eruda-mcp-panel .eruda-mcp-field {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.eruda-mcp-panel .eruda-mcp-input {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--eruda-border, #dadce0);
  border-radius: 6px;
  font-size: 12px;
  background: var(--eruda-bg, #fff);
  color: inherit;
}
.eruda-mcp-panel .eruda-mcp-toggle {
  width: 100%;
  padding: 10px 12px;
  margin-bottom: 10px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  background: #1a73e8;
  color: #fff;
}
.eruda-mcp-panel .eruda-mcp-toggle.is-on {
  background: #5f6368;
}
.eruda-mcp-panel .eruda-mcp-history {
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
  max-height: 160px;
  overflow-y: auto;
  border: 1px solid var(--eruda-border, #e8eaed);
  border-radius: 6px;
}
.eruda-mcp-panel .eruda-mcp-history-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-bottom: 1px solid var(--eruda-border, #f1f3f4);
}
.eruda-mcp-panel .eruda-mcp-history-item:last-child {
  border-bottom: none;
}
.eruda-mcp-panel .eruda-mcp-pick {
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 6px 8px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eruda-mcp-panel .eruda-mcp-pick:hover {
  background: rgba(26, 115, 232, 0.08);
}
.eruda-mcp-panel .eruda-mcp-del,
.eruda-mcp-panel .eruda-mcp-clear {
  padding: 6px 10px;
  border: none;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
  background: transparent;
  color: var(--eruda-fg, #5f6368);
}
.eruda-mcp-panel .eruda-mcp-del {
  padding: 4px 8px;
  font-size: 14px;
  line-height: 1;
}
.eruda-mcp-panel .eruda-mcp-del:hover,
.eruda-mcp-panel .eruda-mcp-clear:hover {
  background: rgba(217, 48, 37, 0.08);
  color: #d93025;
}
.eruda-mcp-panel .eruda-mcp-history-empty {
  padding: 12px;
  text-align: center;
  font-size: 11px;
  opacity: 0.65;
}
.eruda-mcp-panel .eruda-mcp-history-bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10px;
}
.eruda-mcp-panel .eruda-mcp-status {
  font-size: 11px;
  opacity: 0.85;
  white-space: pre-wrap;
}
.eruda-mcp-panel .eruda-mcp-err {
  margin-bottom: 8px;
  font-size: 11px;
  color: #d93025;
}
`

type LiciaEl = {
  html: (s: string) => LiciaEl
  show: () => void
  hide: () => void
}

function liciaHost($el: unknown): HTMLElement | null {
  if ($el instanceof HTMLElement) return $el
  const wrap = $el as { get?: (i?: number) => HTMLElement; 0?: HTMLElement }
  const fromGet = wrap.get?.(0)
  if (fromGet instanceof HTMLElement) return fromGet
  if (wrap[0] instanceof HTMLElement) return wrap[0]
  return null
}

function defaultHostPortForInput(): string {
  const last = loadLastRelayHostPort()
  if (last) {
    const [host] = last.includes(':') ? last.split(/:(?=\d+$)/) : [last]
    if (isRelayDevHost(host)) return last
  }
  if (typeof location !== 'undefined' && location.hostname) {
    const fromPage = normalizeRelayHostPort(location.hostname)
    const pageHost = fromPage?.split(':')[0] ?? ''
    if (fromPage && isRelayDevHost(pageHost)) return fromPage
  }
  return ''
}

function statusText(): string {
  const client = getActiveBridge()
  const cfg = resolveMcpBridgeConfig()
  const relayDisplay = cfg.relayUrl.replace(/^wss?:\/\//, '')
  if (!client) {
    return `未连接\nrelay: ${relayDisplay}\nsession: ${cfg.sessionId}\n填写 IP:端口 后点连接`
  }
  const state = client.getConnectionState()
  return `relay: ${relayDisplay}\nsession: ${cfg.sessionId}\n状态: ${state}`
}

function isLinked(): boolean {
  const client = getActiveBridge()
  return !!client && client.getConnectionState() !== 'disconnected'
}

/** Eruda DevTools tab bar (undocumented). */
interface ErudaTabBar {
  length: number
  remove(id: string): void
  insert(index: number, item: { id: string; title: string }): void
  updateSlider?(): void
}

function mcpTabInsertIndex(eruda: typeof erudaTypes): number {
  if (!eruda.get('console')) return 0
  return 1
}

/** Place MCP tab immediately after Console (Eruda.add inserts before Settings). */
export function placeMcpTabAfterConsole(eruda: typeof erudaTypes): void {
  const tab = (eruda.get() as { _tab?: ErudaTabBar })._tab
  if (!tab?.remove || !tab.insert) return
  const item = { id: 'mcp', title: 'mcp' }
  tab.remove('mcp')
  tab.insert(mcpTabInsertIndex(eruda), item)
  tab.updateSlider?.()
}

function applyHostPortInput(hostPortInput: string): string | null {
  const normalized = normalizeRelayHostPort(hostPortInput)
  if (!normalized) return null
  const relayUrl = hostPortToRelayUrl(normalized)
  saveLastRelayHostPort(normalized)
  addRelayHostHistory(normalized)
  setMcpPanelRelayUrl(relayUrl)
  return normalized
}

function toggleMcpLink(hostPortInput?: string): boolean {
  if (isLinked()) {
    disconnectBridge()
    console.info('[eruda-ai] MCP disconnected')
    return true
  }
  if (hostPortInput !== undefined) {
    const applied = applyHostPortInput(hostPortInput)
    if (!applied) return false
  }
  const resolved = resolveMcpBridgeConfig()
  if (!resolved.relayUrl?.trim()) {
    console.warn('[eruda-ai] MCP: set relay IP:port (dev machine LAN), not the page domain')
    return false
  }
  connectBridge({
    ...resolved,
    clientVersion: '0.1.0',
  })
  console.info('[eruda-ai] MCP connecting', resolved.sessionId, resolved.relayUrl)
  return true
}

export function registerMcpPanel(eruda: typeof erudaTypes): void {
  eruda.add(instance => {
    class McpBridgePanel extends instance.Tool {
      private _$el!: LiciaEl
      private _panelRoot: HTMLElement | null = null
      private _onPanelClick: ((ev: MouseEvent) => void) | null = null
      private _style: HTMLStyleElement | null = null
      private _statusTimer: ReturnType<typeof setInterval> | null = null

      constructor() {
        super()
        this.name = 'mcp'
      }

      init($el: LiciaEl) {
        super.init($el)
        this._$el = $el
        this._style = instance.util.evalCss(PANEL_CSS)
        $el.html(`
          <div class="eruda-mcp-panel">
            <h3>MCP</h3>
            <label class="eruda-mcp-label">Relay 地址（IP:端口）</label>
            <div class="eruda-mcp-field">
              <input type="text" class="eruda-mcp-input" placeholder="192.168.1.2:9240" autocomplete="off" />
            </div>
            <div class="eruda-mcp-err" hidden></div>
            <ul class="eruda-mcp-history"></ul>
            <div class="eruda-mcp-history-bar">
              <button type="button" class="eruda-mcp-clear">清空全部历史</button>
            </div>
            <button type="button" class="eruda-mcp-toggle">连接 MCP</button>
            <div class="eruda-mcp-status"></div>
          </div>
        `)

        const host = liciaHost($el)
        this._panelRoot =
          host?.querySelector('.eruda-mcp-panel') ??
          (host?.firstElementChild as HTMLElement | null) ??
          host

        const input = this._panelRoot?.querySelector('.eruda-mcp-input') as HTMLInputElement | null
        if (input) input.value = defaultHostPortForInput()

        this._onPanelClick = (ev: MouseEvent) => {
          const target = ev.target as HTMLElement | null
          if (!target) return

          if (target.closest('.eruda-mcp-toggle')) {
            ev.preventDefault()
            const value = input?.value ?? ''
            const ok = toggleMcpLink(value)
            if (!ok) this.setError('地址格式无效，示例：192.168.1.2:9240')
            else this.setError('')
            this.refreshStatus()
            this.renderHistory()
            return
          }

          const pick = target.closest('.eruda-mcp-pick') as HTMLButtonElement | null
          if (pick?.dataset.hostPort && input) {
            input.value = pick.dataset.hostPort
            applyHostPortInput(pick.dataset.hostPort)
            this.setError('')
            this.refreshStatus()
            this.renderHistory()
            return
          }

          const del = target.closest('.eruda-mcp-del') as HTMLButtonElement | null
          if (del?.dataset.hostPort) {
            ev.preventDefault()
            removeRelayHostHistory(del.dataset.hostPort)
            this.renderHistory()
            return
          }

          if (target.closest('.eruda-mcp-clear')) {
            ev.preventDefault()
            clearRelayHostHistory()
            this.renderHistory()
          }
        }
        this._panelRoot?.addEventListener('click', this._onPanelClick)

        const override = relayUrlFromLastHost()
        if (override) setMcpPanelRelayUrl(override)

        this.renderHistory()
        this.refreshStatus()
      }

      setError(msg: string) {
        const el = this._panelRoot?.querySelector('.eruda-mcp-err') as HTMLElement | null
        if (!el) return
        if (msg) {
          el.textContent = msg
          el.hidden = false
        } else {
          el.textContent = ''
          el.hidden = true
        }
      }

      renderHistory() {
        const list = this._panelRoot?.querySelector('.eruda-mcp-history')
        if (!list) return
        const entries = loadRelayHostHistory()
        const clearBtn = this._panelRoot?.querySelector('.eruda-mcp-clear') as HTMLButtonElement | null
        if (clearBtn) clearBtn.disabled = entries.length === 0

        if (entries.length === 0) {
          list.innerHTML = `<li class="eruda-mcp-history-empty">暂无历史（连接成功后会记住，最多 20 条）</li>`
          return
        }

        list.innerHTML = entries
          .map(
            e => `
          <li class="eruda-mcp-history-item">
            <button type="button" class="eruda-mcp-pick" data-host-port="${escapeAttr(e.hostPort)}" title="${escapeAttr(e.hostPort)}">${escapeHtml(e.hostPort)}</button>
            <button type="button" class="eruda-mcp-del" data-host-port="${escapeAttr(e.hostPort)}" aria-label="删除">×</button>
          </li>`,
          )
          .join('')
      }

      refreshStatus() {
        const on = isLinked()
        const btn = this._panelRoot?.querySelector('.eruda-mcp-toggle')
        if (btn) {
          btn.textContent = on ? '断开 MCP' : '连接 MCP'
          btn.classList.toggle('is-on', on)
        }
        const el = this._panelRoot?.querySelector('.eruda-mcp-status')
        if (el) el.textContent = statusText()
      }

      show() {
        this._$el.show()
        this.renderHistory()
        this.refreshStatus()
        this._statusTimer = setInterval(() => this.refreshStatus(), 1000)
        return this
      }

      hide() {
        this._$el.hide()
        if (this._statusTimer) {
          clearInterval(this._statusTimer)
          this._statusTimer = null
        }
        return this
      }

      destroy() {
        if (this._panelRoot && this._onPanelClick) {
          this._panelRoot.removeEventListener('click', this._onPanelClick)
        }
        this._style?.remove()
        if (this._statusTimer) clearInterval(this._statusTimer)
      }
    }

    return new McpBridgePanel()
  })
  placeMcpTabAfterConsole(eruda)
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

function escapeAttr(s: string): string {
  return escapeHtml(s)
}
