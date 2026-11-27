import {
  type DownCommand,
  type UpEvent,
  type UpMeta,
  type WsEnvelopeDown,
  type WsEnvelopeUp,
} from '../protocol/index.js'
import { type CommandOptions, executeCommand } from './commandExecutor.js'
import { ensurePageInstrument, setBridgeEventSink } from './instrument.js'

export interface BridgeConfig {
  /** WebSocket URL, e.g. `ws://host:3080/eruda-mcp/ws` */
  relayUrl: string
  sessionId: string
  token: string
  clientVersion?: string
  commands?: CommandOptions & {
    eval?: boolean
    inspect?: boolean
    reload?: boolean
    navigate?: boolean
  }
}

const FLUSH_MS = 100
const MAX_BATCH = 50
const MAX_QUEUE = 2_000

/** Auto-reconnect attempts after a non-user-initiated close (initial try is separate). */
export const BRIDGE_MAX_RECONNECT_ATTEMPTS = 3

export type BridgeConnectionState = 'disconnected' | 'connecting' | 'connected'

export type ConnectBridgeOptions = {
  onFirstOpen?: (config: Readonly<BridgeConfig>) => void
  onStateChange?: (state: BridgeConnectionState) => void
}

const liveBridgeClients = new Set<BridgeClient>()

export class BridgeClient {
  private ws: WebSocket | null = null
  private queue: UpEvent[] = []
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0
  private closed = false
  private state: BridgeConnectionState = 'disconnected'
  private socketGen = 0
  private firstOpenFired = false
  private readonly onFirstOpen?: (config: Readonly<BridgeConfig>) => void
  private readonly onStateChange?: (state: BridgeConnectionState) => void

  constructor(
    private readonly config: BridgeConfig,
    options?: ConnectBridgeOptions,
  ) {
    this.onFirstOpen = options?.onFirstOpen
    this.onStateChange = options?.onStateChange
    liveBridgeClients.add(this)
  }

  private setState(next: BridgeConnectionState): void {
    if (this.state === next) return
    this.state = next
    this.onStateChange?.(next)
  }

  getConfig(): Readonly<BridgeConfig> {
    return this.config
  }

  getConnectionState(): BridgeConnectionState {
    if (this.closed) return 'disconnected'
    return this.state
  }

  isConnected(): boolean {
    return !this.closed && this.state === 'connected'
  }

  getWsUrl(): string {
    return this.wsUrl()
  }

  connect(): void {
    if (typeof WebSocket === 'undefined') return
    ensurePageInstrument()
    setBridgeEventSink(event => this.enqueue(event))
    this.openSocket()
    const meta: UpMeta = {
      type: 'meta',
      pageUrl: location.href,
      userAgent: navigator.userAgent,
      sessionId: this.config.sessionId,
      clientVersion: this.config.clientVersion ?? '0.1.0',
      ts: Date.now(),
    }
    this.enqueue(meta)
  }

  disconnect(): void {
    this.closed = true
    this.socketGen += 1
    this.setState('disconnected')
    if (active === this) {
      setBridgeEventSink(null)
      active = null
    }
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = null
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    const ws = this.ws
    this.ws = null
    ws?.close()
    liveBridgeClients.delete(this)
  }

  private wsUrl(): string {
    const u = new URL(this.config.relayUrl, location.href)
    u.searchParams.set('sessionId', this.config.sessionId)
    u.searchParams.set('token', this.config.token)
    return u.toString()
  }

  private dropSocket(ws: WebSocket | null): void {
    if (!ws) return
    if (this.ws === ws) this.ws = null
    try {
      ws.close()
    } catch {
      // ignore
    }
  }

  private openSocket(): void {
    if (this.closed) return
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.dropSocket(this.ws)
    this.setState('connecting')
    const gen = ++this.socketGen
    const ws = new WebSocket(this.wsUrl())
    this.ws = ws
    ws.addEventListener('open', () => {
      if (this.closed || this.socketGen !== gen || this.ws !== ws) {
        this.dropSocket(ws)
        return
      }
      this.setState('connected')
      this.reconnectAttempt = 0
      if (!this.firstOpenFired) {
        this.firstOpenFired = true
        this.onFirstOpen?.(this.config)
      }
      this.flush()
    })
    ws.addEventListener('message', ev => {
      if (this.closed || this.socketGen !== gen || this.ws !== ws) return
      void this.onMessage(String(ev.data))
    })
    ws.addEventListener('error', () => {
      if (this.closed || this.socketGen !== gen) return
      console.warn('[eruda-ai] MCP WebSocket error', this.wsUrl())
    })
    ws.addEventListener('close', ev => {
      if (this.ws === ws) this.ws = null
      if (this.closed || this.socketGen !== gen) return
      if (ev.code !== 1000 && ev.code !== 1005) {
        console.warn(
          '[eruda-ai] MCP WebSocket closed',
          ev.code,
          ev.reason || '',
          this.wsUrl(),
        )
      }
      if (this.closed) {
        this.setState('disconnected')
        return
      }
      const attempt = this.reconnectAttempt
      if (attempt >= BRIDGE_MAX_RECONNECT_ATTEMPTS) {
        console.warn(
          '[eruda-ai] MCP reconnect gave up after',
          BRIDGE_MAX_RECONNECT_ATTEMPTS,
          'retries',
          this.wsUrl(),
        )
        this.setState('disconnected')
        return
      }
      this.setState('connecting')
      const delay = Math.min(30_000, 1_000 * 2 ** attempt)
      this.reconnectAttempt = attempt + 1
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null
        this.openSocket()
      }, delay)
    })
  }

  private async onMessage(raw: string): Promise<void> {
    try {
      const parsed = JSON.parse(raw) as WsEnvelopeDown
      if (parsed.dir !== 'down' || !parsed.command) return
      const cmd = parsed.command
      if (!this.isCommandAllowed(cmd)) return
      const result = await executeCommand(cmd, {
        allowNavigate: this.config.commands?.navigate !== false,
        navigateAllowOrigins: this.config.commands?.navigateAllowOrigins,
      })
      this.sendUp([result])
    } catch {
      // ignore malformed downlink
    }
  }

  private isCommandAllowed(cmd: DownCommand): boolean {
    const c = this.config.commands
    if (cmd.kind === 'eval' && c?.eval === false) return false
    if (cmd.kind === 'inspect' && c?.inspect === false) return false
    if (cmd.kind === 'reload' && c?.reload === false) return false
    if (cmd.kind === 'navigate' && c?.navigate === false) return false
    return true
  }

  private enqueue(event: UpEvent): void {
    if (this.closed) return
    if (this.queue.length >= MAX_QUEUE) this.queue.shift()
    this.queue.push(event)
    if (this.queue.length >= MAX_BATCH) {
      this.flush()
      return
    }
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flush(), FLUSH_MS)
    }
  }

  private flush(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    if (!this.queue.length) return
    const batch = this.queue.splice(0, MAX_BATCH)
    this.sendUp(batch)
  }

  private sendUp(events: UpEvent[]): void {
    const envelope: WsEnvelopeUp = {
      dir: 'up',
      sessionId: this.config.sessionId,
      events,
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(envelope))
    } else {
      this.queue.unshift(...events)
    }
  }
}

let active: BridgeClient | null = null

function disconnectAllBridgeClients(): void {
  for (const client of [...liveBridgeClients]) {
    client.disconnect()
  }
  liveBridgeClients.clear()
  active = null
}

export function connectBridge(
  config: BridgeConfig,
  options?: ConnectBridgeOptions,
): BridgeClient {
  disconnectAllBridgeClients()
  active = new BridgeClient(config, options)
  active.connect()
  return active
}

export function disconnectBridge(): void {
  disconnectAllBridgeClients()
}

export function getActiveBridge(): BridgeClient | null {
  return active
}