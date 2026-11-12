import {
  DEFAULT_COMMAND_TIMEOUT_MS,
  MAX_EVENTS_PER_SESSION,
  type DownCommand,
  type UpCommandResult,
  type UpEvent,
} from '../protocol/index.js'
import { type EventLogCache, mergeEventsByTs } from './eventLogCache.js'

export interface SessionRecord {
  sessionId: string
  events: UpEvent[]
  connected: boolean
  lastSeen: number
  ws?: import('ws').WebSocket
}

export class SessionStore {
  private sessions = new Map<string, SessionRecord>()
  private pending = new Map<
    string,
    { resolve: (r: UpCommandResult) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }
  >()

  constructor(private readonly eventLog?: EventLogCache) {}

  getOrCreate(sessionId: string): SessionRecord {
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = { sessionId, events: [], connected: false, lastSeen: Date.now() }
      this.sessions.set(sessionId, s)
    }
    return s
  }

  list(): SessionRecord[] {
    const byId = new Map<string, SessionRecord>(
      [...this.sessions.values()].map(s => [s.sessionId, { ...s }]),
    )
    if (this.eventLog) {
      for (const d of this.eventLog.listSessions()) {
        const live = byId.get(d.sessionId)
        if (live) {
          live.lastSeen = Math.max(live.lastSeen, d.lastSeen)
          continue
        }
        byId.set(d.sessionId, {
          sessionId: d.sessionId,
          events: [],
          connected: false,
          lastSeen: d.lastSeen,
        })
      }
    }
    return [...byId.values()].sort((a, b) => b.lastSeen - a.lastSeen)
  }

  appendEvents(sessionId: string, events: UpEvent[]): void {
    const s = this.getOrCreate(sessionId)
    s.lastSeen = Date.now()
    for (const e of events) {
      if (e.type === 'commandResult') {
        const pending = this.pending.get(e.commandId)
        if (pending) {
          clearTimeout(pending.timer)
          this.pending.delete(e.commandId)
          pending.resolve(e)
        }
        continue
      }
      if (s.events.length >= MAX_EVENTS_PER_SESSION) s.events.shift()
      s.events.push(e)
      this.eventLog?.append(sessionId, e)
    }
  }

  queryEvents(sessionId: string, since?: number, limit = 200, types?: string[]): UpEvent[] {
    const mem = this.sessions.get(sessionId)?.events ?? []
    const disk = this.eventLog?.queryEvents(sessionId, undefined, Number.MAX_SAFE_INTEGER) ?? []
    let items = this.eventLog ? mergeEventsByTs(disk, mem) : [...mem]
    if (since != null) items = items.filter(e => e.ts > since)
    if (types?.length) items = items.filter(e => types.includes(e.type))
    return items.slice(-limit)
  }

  setConnected(sessionId: string, connected: boolean, ws?: import('ws').WebSocket): void {
    const s = this.getOrCreate(sessionId)
    s.connected = connected
    s.ws = connected ? ws : undefined
    s.lastSeen = Date.now()
  }

  sendCommand(sessionId: string, command: DownCommand, timeoutMs = DEFAULT_COMMAND_TIMEOUT_MS): Promise<UpCommandResult> {
    const s = this.sessions.get(sessionId)
    if (!s?.ws || s.ws.readyState !== 1) {
      return Promise.reject(new Error('session not connected'))
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(command.commandId)
        reject(new Error('command timeout'))
      }, timeoutMs)
      this.pending.set(command.commandId, { resolve, reject, timer })
      s.ws!.send(JSON.stringify({ dir: 'down', command }))
    })
  }
}
