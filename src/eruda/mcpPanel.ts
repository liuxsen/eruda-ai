import type erudaTypes from 'eruda'
import {
  addRelayHostHistory,
  clearRelayHostHistory,
  connectBridge,
  disconnectBridge,
  getActiveBridge,
  loadLastRelayTarget,
  loadMcpAutoLink,
  loadRelayHostHistory,
  parseRelayTarget,
  removeRelayHostHistory,
  saveLastRelayTarget,
  saveMcpAutoLink,
  DEFAULT_TEAM_RELAY_BASE_PATH,
  relayWsBasesMatch,
  type BridgeConfig,
} from '../bridge/index.js'
import { resolveDefaultRelayWsUrl } from '../bridge/defaultRelayUrl.js'
import { coerceLoopbackDevRelayBase } from '../bridge/relayWs.js'
import { getOrCreatePersistedSessionId } from '../bridge/persistedSessionId.js'

export interface McpPanelDefaults {
  relayUrl?: string
  sessionId?: string
  token?: string
  clientVersion?: string
  /** Dev relay port on same host (e.g. 3080 for eruda-server). */
  relayPort?: number
  /** Relay WebSocket base path (default `/eruda-mcp/ws`). */
  relayBasePath?: string
}

/** eruda-server default (Nuxt dev :3000 → same host :3080). */
const ERUDA_MCP_RELAY_PORT = 3080

let panelDefaults: McpPanelDefaults = {}
let panelRelayOverride: string | null = null
let mcpPanelRegistered = false
let pendingHistoryLabel: string | null = null
let pendingHistoryRelayUrl: string | undefined
let panelStatusSink: (() => void) | null = null

function notifyMcpPanelStatus(): void {
  panelStatusSink?.()
}

export function setMcpPanelDefaults(defaults: McpPanelDefaults): void {
  panelDefaults = { ...defaults }
}

export function setMcpPanelRelayUrl(relayUrl: string | null): void {
  panelRelayOverride = relayUrl
}

function parseOpts() {
  return {
    defaultBasePath: panelDefaults.relayBasePath ?? DEFAULT_TEAM_RELAY_BASE_PATH,
  }
}

function relayFromLastTarget(): string | null {
  const last = loadLastRelayTarget()
  if (!last) return null
  if (last.relayUrl?.trim()) return last.relayUrl.trim()
  const parsed = parseRelayTarget(last.label, parseOpts())
  return parsed?.relayUrl ?? null
}

function resolveOriginDefaultRelayUrl(): string | null {
  const basePath = panelDefaults.relayBasePath ?? DEFAULT_TEAM_RELAY_BASE_PATH
  return resolveDefaultRelayWsUrl(undefined, undefined, {
    basePath,
    relayPort: preferredRelayPort(),
  })
}

export function resolveMcpBridgeConfig(
  bridge?: McpPanelDefaults,
): Pick<BridgeConfig, 'relayUrl' | 'sessionId' | 'token' | 'clientVersion'> {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
  const clientVersion =
    bridge?.clientVersion ?? panelDefaults.clientVersion ?? '0.1.0'
  const rawRelay =
    panelRelayOverride ??
    bridge?.relayUrl ??
    q?.get('relay') ??
    panelDefaults.relayUrl ??
    relayFromLastTarget() ??
    resolveOriginDefaultRelayUrl() ??
    ''
  return {
    relayUrl: rawRelay ? coerceLoopbackDevRelayBase(rawRelay) : '',
    sessionId: getOrCreatePersistedSessionId(
      bridge?.sessionId ?? q?.get('sessionId') ?? panelDefaults.sessionId ?? null,
    ),
    token: bridge?.token ?? q?.get('token') ?? panelDefaults.token ?? 'dev',
    clientVersion,
  }
}

const PANEL_CSS = `
.eruda-mcp-panel-host {
  height: 100%;
  overflow: hidden;
}
.eruda-mcp-panel {
  height: 100%;
  padding: 10px 12px 14px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--eruda-fg, #333);
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
}
.eruda-mcp-panel * {
  box-sizing: border-box;
}
.eruda-mcp-panel h3 {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.eruda-mcp-panel .eruda-mcp-hint {
  margin: 0 0 12px;
  padding: 8px 10px;
  font-size: 11px;
  line-height: 1.45;
  border-radius: 8px;
  background: rgba(26, 115, 232, 0.08);
  border: 1px solid rgba(26, 115, 232, 0.18);
}
.eruda-mcp-panel .eruda-mcp-hint strong {
  font-weight: 600;
}
.eruda-mcp-panel .eruda-mcp-card {
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 8px;
  border: 1px solid var(--eruda-border, #e8eaed);
  background: rgba(0, 0, 0, 0.02);
}
.eruda-mcp-panel .eruda-mcp-section {
  margin-bottom: 12px;
}
.eruda-mcp-panel .eruda-mcp-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.eruda-mcp-panel .eruda-mcp-section-title {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.7;
}
.eruda-mcp-panel .eruda-mcp-field {
  display: flex;
  gap: 8px;
}
.eruda-mcp-panel .eruda-mcp-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--eruda-border, #dadce0);
  border-radius: 8px;
  font-size: 12px;
  background: var(--eruda-bg, #fff);
  color: inherit;
  outline: none;
}
.eruda-mcp-panel .eruda-mcp-input:focus {
  border-color: #1a73e8;
  box-shadow: 0 0 0 2px rgba(26, 115, 232, 0.15);
}
.eruda-mcp-panel .eruda-mcp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}
.eruda-mcp-panel .eruda-mcp-switch {
  flex-shrink: 0;
  min-width: 44px;
  padding: 5px 14px;
  border-radius: 999px;
  border: 1px solid var(--eruda-border, #dadce0);
  background: var(--eruda-bg, #fff);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  color: inherit;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}
.eruda-mcp-panel .eruda-mcp-switch.is-on {
  border-color: #1a73e8;
  background: rgba(26, 115, 232, 0.14);
  color: #1a73e8;
}
.eruda-mcp-panel .eruda-mcp-toggle {
  width: 100%;
  padding: 11px 12px;
  margin-bottom: 12px;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  background: #1a73e8;
  color: #fff;
  transition: background 0.15s, transform 0.05s;
}
.eruda-mcp-panel .eruda-mcp-toggle:active {
  transform: scale(0.99);
}
.eruda-mcp-panel .eruda-mcp-toggle.is-on {
  background: transparent;
  border: 1px solid rgba(217, 48, 37, 0.45);
  color: #d93025;
}
.eruda-mcp-panel .eruda-mcp-toggle.is-on:active {
  background: rgba(217, 48, 37, 0.08);
}
.eruda-mcp-panel .eruda-mcp-history {
  margin: 0;
  padding: 4px;
  list-style: none;
  max-height: 148px;
  overflow-y: auto;
  border: 1px solid var(--eruda-border, #e8eaed);
  border-radius: 8px;
  background: var(--eruda-bg, #fff);
}
.eruda-mcp-panel .eruda-mcp-history-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 6px;
}
.eruda-mcp-panel .eruda-mcp-history-item + .eruda-mcp-history-item {
  margin-top: 2px;
}
.eruda-mcp-panel .eruda-mcp-pick {
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 7px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eruda-mcp-panel .eruda-mcp-pick:hover {
  background: rgba(26, 115, 232, 0.1);
}
.eruda-mcp-panel .eruda-mcp-del,
.eruda-mcp-panel .eruda-mcp-clear {
  padding: 4px 8px;
  border: none;
  border-radius: 6px;
  font-size: 11px;
  cursor: pointer;
  background: transparent;
  color: var(--eruda-fg, #5f6368);
  opacity: 0.85;
}
.eruda-mcp-panel .eruda-mcp-clear:disabled {
  opacity: 0.35;
  cursor: default;
}
.eruda-mcp-panel .eruda-mcp-del {
  padding: 4px 10px;
  font-size: 16px;
  line-height: 1;
  opacity: 0.55;
}
.eruda-mcp-panel .eruda-mcp-del:hover,
.eruda-mcp-panel .eruda-mcp-clear:hover:not(:disabled) {
  background: rgba(217, 48, 37, 0.1);
  color: #d93025;
  opacity: 1;
}
.eruda-mcp-panel .eruda-mcp-history-empty {
  padding: 14px 10px;
  text-align: center;
  font-size: 11px;
  opacity: 0.55;
  line-height: 1.4;
}
.eruda-mcp-panel .eruda-mcp-status-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--eruda-border, #e8eaed);
  background: rgba(0, 0, 0, 0.02);
}
.eruda-mcp-panel .eruda-mcp-status-card.is-connected {
  border-color: rgba(30, 142, 62, 0.35);
  background: rgba(30, 142, 62, 0.06);
}
.eruda-mcp-panel .eruda-mcp-status-card.is-pending {
  border-color: rgba(227, 116, 0, 0.35);
  background: rgba(227, 116, 0, 0.06);
}
.eruda-mcp-panel .eruda-mcp-status-head {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}
.eruda-mcp-panel .eruda-mcp-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
}
.eruda-mcp-panel .eruda-mcp-badge::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.9;
}
.eruda-mcp-panel .eruda-mcp-badge.is-ok {
  color: #1e8e3e;
  background: rgba(30, 142, 62, 0.12);
}
.eruda-mcp-panel .eruda-mcp-badge.is-pending {
  color: #e37400;
  background: rgba(227, 116, 0, 0.12);
}
.eruda-mcp-panel .eruda-mcp-badge.is-off {
  color: #5f6368;
  background: rgba(95, 99, 104, 0.12);
}
.eruda-mcp-panel .eruda-mcp-kv {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 4px 8px;
  font-size: 11px;
  line-height: 1.4;
}
.eruda-mcp-panel .eruda-mcp-kv + .eruda-mcp-kv {
  margin-top: 6px;
}
.eruda-mcp-panel .eruda-mcp-kv .k {
  opacity: 0.55;
  font-weight: 500;
}
.eruda-mcp-panel .eruda-mcp-kv .v {
  word-break: break-all;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
}
.eruda-mcp-panel .eruda-mcp-status-foot {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--eruda-border, #e8eaed);
  font-size: 10px;
  opacity: 0.6;
  line-height: 1.4;
}
.eruda-mcp-panel .eruda-mcp-err {
  margin: 6px 0 0;
  padding: 6px 8px;
  font-size: 11px;
  color: #d93025;
  border-radius: 6px;
  background: rgba(217, 48, 37, 0.08);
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

function preferredRelayPort(): number | undefined {
  if (panelDefaults.relayPort != null) return panelDefaults.relayPort
  if (typeof location !== 'undefined' && location.port === '3000') {
    return ERUDA_MCP_RELAY_PORT
  }
  return panelDefaults.relayPort
}

function defaultRelayInputValue(): string {
  const last = loadLastRelayTarget()
  if (last?.label) return last.label
  const origin = resolveOriginDefaultRelayUrl()
  if (!origin) return ''
  const parsed = parseRelayTarget(origin, parseOpts())
  return parsed?.label ?? origin.replace(/^wss?:\/\//, '')
}

function coerceRelayInput(input: string): { relayUrl: string; label: string } | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  let parsed = parseRelayTarget(trimmed, parseOpts())
  if (!parsed && typeof location !== 'undefined') {
    parsed = parseRelayTarget(`${location.protocol}//${trimmed}`, parseOpts())
  }
  return parsed
}

export function connectMcp(relayInput?: string): boolean {
  if (relayInput !== undefined && relayInput.trim()) {
    const applied = applyRelayInput(relayInput)
    if (!applied) return false
  }
  const resolved = resolveMcpBridgeConfig()
  if (!resolved.relayUrl?.trim()) {
    console.warn('[eruda-ai] MCP: set relay URL (default is current origin)')
    return false
  }
  const existing = getActiveBridge()
  if (existing) {
    const sameRelay = relayWsBasesMatch(existing.getConfig().relayUrl, resolved.relayUrl)
    const state = existing.getConnectionState()
    if (sameRelay && (state === 'connected' || state === 'connecting')) {
      return true
    }
    disconnectBridge()
  }
  connectBridge(resolved, {
    onFirstOpen: cfg => {
      if (pendingHistoryLabel) {
        addRelayHostHistory(pendingHistoryLabel, pendingHistoryRelayUrl ?? cfg.relayUrl)
        pendingHistoryLabel = null
        pendingHistoryRelayUrl = undefined
      }
    },
    onStateChange: () => notifyMcpPanelStatus(),
  })
  console.info('[eruda-ai] MCP connecting', resolved.sessionId, resolved.relayUrl)
  return true
}

export function shouldAutoConnectMcp(): boolean {
  return loadMcpAutoLink(true)
}

export function autoConnectMcp(): boolean {
  if (!shouldAutoConnectMcp()) return false
  if (isMcpConnected() || isMcpConnecting()) return isMcpConnected()
  const presetRelay = panelDefaults.relayUrl?.trim()
  if (!presetRelay) {
    const origin = resolveOriginDefaultRelayUrl()
    if (origin) {
      applyRelayInput(origin)
    } else {
      const last = loadLastRelayTarget()
      if (last) applyRelayInput(last.relayUrl ?? last.label)
    }
  }
  return connectMcp()
}

interface StatusSnapshot {
  relay: string
  session: string
  state: string
  connected: boolean
  pending: boolean
}

function activeRelayMatchesSelection(client: NonNullable<ReturnType<typeof getActiveBridge>>): boolean {
  const selected = resolveMcpBridgeConfig().relayUrl
  if (!selected.trim()) return false
  return relayWsBasesMatch(client.getConfig().relayUrl, selected)
}

function statusSnapshot(): StatusSnapshot {
  const client = getActiveBridge()
  const cfg = resolveMcpBridgeConfig()
  const relayDisplay = cfg.relayUrl.replace(/^wss?:\/\//, '') || '—'
  if (!client) {
    return {
      relay: relayDisplay,
      session: cfg.sessionId,
      state: 'disconnected',
      connected: false,
      pending: false,
    }
  }
  const rawState = client.getConnectionState()
  const matches = activeRelayMatchesSelection(client)
  const state =
    rawState !== 'disconnected' && !matches ? 'disconnected' : rawState
  return {
    relay: relayDisplay,
    session: cfg.sessionId,
    state,
    connected: state === 'connected',
    pending: state === 'connecting',
  }
}

function statusLabel(snap: StatusSnapshot): string {
  if (snap.connected) return '已连接'
  if (snap.pending) return '连接中'
  return '未连接'
}

function statusBadgeClass(snap: StatusSnapshot): string {
  if (snap.connected) return 'is-ok'
  if (snap.pending) return 'is-pending'
  return 'is-off'
}

function renderStatusHtml(snap: StatusSnapshot): string {
  const foot =
  snap.connected || snap.pending
    ? ''
    : '<div class="eruda-mcp-status-foot">填写 Relay 地址后点「连接 MCP」</div>'
  return `
    <div class="eruda-mcp-status-head">
      <span class="eruda-mcp-badge ${statusBadgeClass(snap)}">${escapeHtml(statusLabel(snap))}</span>
    </div>
    <div class="eruda-mcp-kv"><span class="k">Relay</span><span class="v">${escapeHtml(snap.relay)}</span></div>
    <div class="eruda-mcp-kv"><span class="k">Session</span><span class="v">${escapeHtml(snap.session)}</span></div>
    ${foot}
  `
}

function isMcpConnected(): boolean {
  const client = getActiveBridge()
  return !!client && client.isConnected() && activeRelayMatchesSelection(client)
}

function isMcpConnecting(): boolean {
  const client = getActiveBridge()
  return (
    client?.getConnectionState() === 'connecting' &&
    !!client &&
    activeRelayMatchesSelection(client)
  )
}

/** Drop WS when the selected relay no longer matches the active session. */
function syncBridgeOnRelayTargetChange(nextRelayUrl: string): void {
  const client = getActiveBridge()
  if (client && relayWsBasesMatch(client.getConfig().relayUrl, nextRelayUrl)) {
    notifyMcpPanelStatus()
    return
  }
  if (client) {
    disconnectBridge()
    pendingHistoryLabel = null
    pendingHistoryRelayUrl = undefined
    console.info('[eruda-ai] MCP disconnected (relay target changed)')
  }
  notifyMcpPanelStatus()
  if (shouldAutoConnectMcp()) connectMcp()
}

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

export function placeMcpTabAfterConsole(eruda: typeof erudaTypes): void {
  const tab = (eruda.get() as { _tab?: ErudaTabBar })._tab
  if (!tab?.remove || !tab.insert) return
  const item = { id: 'mcp', title: 'mcp' }
  tab.remove('mcp')
  tab.insert(mcpTabInsertIndex(eruda), item)
  tab.updateSlider?.()
}

function applyRelayInput(input: string): string | null {
  const coerced = coerceRelayInput(input)
  if (!coerced) {
    if (input.trim()) {
      setMcpPanelRelayUrl(input.trim())
      saveLastRelayTarget(input.trim(), input.trim())
      syncBridgeOnRelayTargetChange(input.trim())
    }
    return input.trim() || null
  }
  const { relayUrl, label } = coerced
  pendingHistoryLabel = label
  pendingHistoryRelayUrl = relayUrl
  saveLastRelayTarget(label, relayUrl)
  setMcpPanelRelayUrl(relayUrl)
  syncBridgeOnRelayTargetChange(relayUrl)
  return label
}

function toggleMcpLink(relayInput?: string): boolean {
  if (isMcpConnected() || isMcpConnecting()) {
    disconnectBridge()
    pendingHistoryLabel = null
    pendingHistoryRelayUrl = undefined
    console.info('[eruda-ai] MCP disconnected')
    notifyMcpPanelStatus()
    return true
  }
  return connectMcp(relayInput)
}

export function registerMcpPanel(eruda: typeof erudaTypes): void {
  if (mcpPanelRegistered || eruda.get('mcp')) return
  mcpPanelRegistered = true
  eruda.add(instance => {
    class McpBridgePanel extends instance.Tool {
      private _$el!: LiciaEl
      private _panelRoot: HTMLElement | null = null
      private _onPanelClick: ((ev: MouseEvent) => void) | null = null
      private _style: HTMLStyleElement | null = null
      private _statusTimer: ReturnType<typeof setInterval> | null = null
      private _historySynced = false
      private readonly _onBridgeStateChange = () => this.refreshStatus()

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
            <p class="eruda-mcp-hint">日志在 <strong>Console</strong> 页；连接后通过 WebSocket 上报到 relay。</p>
            <div class="eruda-mcp-card">
              <div class="eruda-mcp-row">
                <span>打开页面时自动连接</span>
                <button type="button" class="eruda-mcp-switch" aria-pressed="false">关</button>
              </div>
            </div>
            <section class="eruda-mcp-section">
              <div class="eruda-mcp-section-head">
                <span class="eruda-mcp-section-title">Relay</span>
              </div>
              <div class="eruda-mcp-field">
                <input type="text" class="eruda-mcp-input" placeholder="192.168.x.x:3080 或 host/eruda-mcp" autocomplete="off" spellcheck="false" />
              </div>
              <div class="eruda-mcp-err" hidden></div>
            </section>
            <section class="eruda-mcp-section">
              <div class="eruda-mcp-section-head">
                <span class="eruda-mcp-section-title">最近成功</span>
                <button type="button" class="eruda-mcp-clear">清空</button>
              </div>
              <ul class="eruda-mcp-history"></ul>
            </section>
            <button type="button" class="eruda-mcp-toggle">连接 MCP</button>
            <div class="eruda-mcp-status-card">
              <div class="eruda-mcp-status"></div>
            </div>
          </div>
        `)

        const host = liciaHost($el)
        host?.classList.add('eruda-mcp-panel-host')
        this._panelRoot =
          host?.querySelector('.eruda-mcp-panel') ??
          (host?.firstElementChild as HTMLElement | null) ??
          host

        const input = this._panelRoot?.querySelector('.eruda-mcp-input') as HTMLInputElement | null
        if (input) {
          input.value = defaultRelayInputValue()
          input.addEventListener('change', () => {
            const value = input.value
            if (!value.trim()) return
            applyRelayInput(value)
            this.setError('')
            this.refreshStatus()
          })
        }

        this.refreshAutoLinkSwitch()
        this._onPanelClick = (ev: MouseEvent) => {
          const target = ev.target as HTMLElement | null
          if (!target) return

          if (target.closest('.eruda-mcp-switch')) {
            ev.preventDefault()
            const next = !loadMcpAutoLink(true)
            saveMcpAutoLink(next)
            this.refreshAutoLinkSwitch()
            return
          }

          if (target.closest('.eruda-mcp-toggle')) {
            ev.preventDefault()
            const value = input?.value ?? ''
            const ok = toggleMcpLink(value)
            if (!ok) this.setError('无法解析地址，请检查 relay 输入')
            else this.setError('')
            this.refreshStatus()
            this.renderHistory()
            return
          }

          const pick = target.closest('.eruda-mcp-pick') as HTMLButtonElement | null
          if (pick?.dataset.relayLabel && input) {
            input.value = pick.dataset.relayLabel
            applyRelayInput(pick.dataset.relayLabel)
            this.setError('')
            this.refreshStatus()
            return
          }

          const del = target.closest('.eruda-mcp-del') as HTMLButtonElement | null
          if (del?.dataset.relayLabel) {
            ev.preventDefault()
            removeRelayHostHistory(del.dataset.relayLabel)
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

        const override = relayFromLastTarget()
        if (override) setMcpPanelRelayUrl(override)

        this.renderHistory()
        this.refreshStatus()
        panelStatusSink = this._onBridgeStateChange
        if (shouldAutoConnectMcp() && !isMcpConnected() && !isMcpConnecting()) autoConnectMcp()
        this.refreshStatus()
      }

      refreshAutoLinkSwitch() {
        const on = loadMcpAutoLink(true)
        const btn = this._panelRoot?.querySelector('.eruda-mcp-switch')
        if (btn) {
          btn.textContent = on ? '开' : '关'
          btn.classList.toggle('is-on', on)
          btn.setAttribute('aria-pressed', on ? 'true' : 'false')
        }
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
          list.innerHTML = `<li class="eruda-mcp-history-empty">暂无成功记录（连上后自动记住，最多 20 条）</li>`
          return
        }

        list.innerHTML = entries
          .map(
            e => `
          <li class="eruda-mcp-history-item">
            <button type="button" class="eruda-mcp-pick" data-relay-label="${escapeAttr(e.label)}" data-relay-url="${escapeAttr(e.relayUrl ?? '')}" title="${escapeAttr(e.label)}">${escapeHtml(e.label)}</button>
            <button type="button" class="eruda-mcp-del" data-relay-label="${escapeAttr(e.label)}" aria-label="删除">×</button>
          </li>`,
          )
          .join('')
      }

      refreshStatus() {
        const client = getActiveBridge()
        const connected = isMcpConnected()
        const connecting = isMcpConnecting()
        if (connected && !this._historySynced) {
          this._historySynced = true
          this.renderHistory()
        }
        if (!connected) this._historySynced = false
        const btn = this._panelRoot?.querySelector('.eruda-mcp-toggle')
        if (btn) {
          btn.textContent = connected
            ? '断开 MCP'
            : connecting
              ? '取消连接'
              : '连接 MCP'
          btn.classList.toggle('is-on', connected)
        }
        const snap = statusSnapshot()
        const card = this._panelRoot?.querySelector('.eruda-mcp-status-card')
        card?.classList.toggle('is-connected', snap.connected)
        card?.classList.toggle('is-pending', snap.pending)
        const el = this._panelRoot?.querySelector('.eruda-mcp-status')
        if (el) el.innerHTML = renderStatusHtml(snap)
      }

      show() {
        this._$el.show()
        this.renderHistory()
        this.refreshAutoLinkSwitch()
        if (shouldAutoConnectMcp() && !isMcpConnected() && !isMcpConnecting()) autoConnectMcp()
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
        if (panelStatusSink === this._onBridgeStateChange) panelStatusSink = null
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