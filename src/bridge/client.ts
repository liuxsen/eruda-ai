import {
  type DownCommand,
  type UpEvent,
  type UpMeta,
  type WsEnvelopeDown,
  type WsEnvelopeUp,
} from '../protocol/index.js'
import { type CommandOptions, executeCommand } from './commandExecutor.js'
import { installInstrument } from './instrument.js'

export interface BridgeConfig {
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

export type BridgeConnectionState = 'disconnected' | 'connecting' | 'connected'

export class BridgeClient {
  private ws: WebSocket | null = null
  private queue: UpEvent[] = []
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0
  private closed = false
  private state: BridgeConnectionState = 'disconnected'

  constructor(private readonly config: BridgeConfig) {}

  getConfig(): Readonly<BridgeConfig> {
    return this.config
  }

  getConnectionState(): BridgeConnectionState {
    if (this.closed) return 'disconnected'
    return this.state
  }

  getWsUrl(): string {
    return this.wsUrl()
  }

  connect(): void {
    if (typeof WebSocket === 'undefined') return
    installInstrument({ onEvent: e => this.enqueue(e) })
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
    this.state = 'disconnected'
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.ws?.close()
    this.ws = null
  }

  private wsUrl(): string {
    const u = new URL(this.config.relayUrl, location.href)
    u.searchParams.set('sessionId', this.config.sessionId)
    u.searchParams.set('token', this.config.token)
    return u.toString()
  }

  private openSocket(): void {
    if (this.closed) return
    this.state = 'connecting'
    const ws = new WebSocket(this.wsUrl())
    this.ws = ws
    ws.addEventListener('open', () => {
      this.state = 'connected'
      this.reconnectAttempt = 0
      this.flush()
    })
    ws.addEventListener('message', ev => {
      void this.onMessage(String(ev.data))
    })
    ws.addEventListener('error', () => {
      console.warn('[eruda-ai] MCP WebSocket error', this.wsUrl())
    })
    ws.addEventListener('close', ev => {
      if (ev.code !== 1000 && ev.code !== 1005) {
        console.warn(
          '[eruda-ai] MCP WebSocket closed',
          ev.code,
          ev.reason || '',
          this.wsUrl(),
        )
      }
      if (this.closed) {
        this.state = 'disconnected'
        return
      }
      this.state = 'connecting'
      const delay = Math.min(30_000, 1_000 * 2 ** this.reconnectAttempt++)
      setTimeout(() => this.openSocket(), delay)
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

export function connectBridge(config: BridgeConfig): BridgeClient {
  if (active) active.disconnect()
  active = new BridgeClient(config)
  active.connect()
  return active
}

export function disconnectBridge(): void {
  active?.disconnect()
  active = null
}

export function getActiveBridge(): BridgeClient | null {
  return active
}
