import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UpEvent } from '../protocol/index.js'

const DAY_DIR_RE = /^\d{4}-\d{2}-\d{2}$/

export interface EventLogCacheOptions {
  logDir: string
  retentionDays: number
}

export function resolveEventLogCacheOptions(
  overrides?: Partial<EventLogCacheOptions>,
): EventLogCacheOptions | null {
  if (process.env.ERUDA_AI_LOG_DISABLE === '1' || process.env.ERUDA_AI_LOG_DISABLE === 'true') {
    return null
  }
  const logDir =
    overrides?.logDir ??
    process.env.ERUDA_AI_LOG_DIR ??
    join(homedir(), '.eruda-ai', 'logs')
  const retentionDays =
    overrides?.retentionDays ??
    Number(process.env.ERUDA_AI_LOG_RETENTION_DAYS ?? '7')
  if (!Number.isFinite(retentionDays) || retentionDays < 1) {
    return { logDir, retentionDays: 7 }
  }
  return { logDir, retentionDays: Math.floor(retentionDays) }
}

export function formatLocalDay(ts = Date.now()): string {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function sessionFileName(sessionId: string): string {
  return `${encodeURIComponent(sessionId)}.jsonl`
}

function sessionIdFromFileName(file: string): string | null {
  if (!file.endsWith('.jsonl')) return null
  try {
    return decodeURIComponent(file.slice(0, -'.jsonl'.length))
  } catch {
    return null
  }
}

function parseDayStartMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d).getTime()
}

export class EventLogCache {
  constructor(private readonly options: EventLogCacheOptions) {}

  get logDir(): string {
    return this.options.logDir
  }

  pruneExpired(): void {
    const { logDir, retentionDays } = this.options
    if (!existsSync(logDir)) return
    const cutoff = new Date()
    cutoff.setHours(0, 0, 0, 0)
    cutoff.setDate(cutoff.getDate() - (retentionDays - 1))
    const cutoffMs = cutoff.getTime()

    for (const name of readdirSync(logDir)) {
      if (!DAY_DIR_RE.test(name)) continue
      if (parseDayStartMs(name) < cutoffMs) {
        rmSync(join(logDir, name), { recursive: true, force: true })
      }
    }
  }

  append(sessionId: string, event: UpEvent): void {
    const day = formatLocalDay(event.ts)
    const dir = join(this.options.logDir, day)
    mkdirSync(dir, { recursive: true })
    const line = `${JSON.stringify(event)}\n`
    appendFileSync(join(dir, sessionFileName(sessionId)), line, 'utf8')
  }

  listSessions(): Array<{ sessionId: string; lastSeen: number; eventCount: number }> {
    const byId = new Map<string, { sessionId: string; lastSeen: number; eventCount: number }>()
    for (const day of this.listDayDirs()) {
      const dir = join(this.options.logDir, day)
      for (const file of readdirSync(dir)) {
        const sessionId = sessionIdFromFileName(file)
        if (!sessionId) continue
        const path = join(dir, file)
        const st = statSync(path)
        let lastTs = st.mtimeMs
        let count = 0
        const text = readFileSync(path, 'utf8')
        for (const line of text.split('\n')) {
          if (!line.trim()) continue
          count++
          try {
            const e = JSON.parse(line) as UpEvent
            if (typeof e.ts === 'number' && e.ts > lastTs) lastTs = e.ts
          } catch {
            // skip bad line
          }
        }
        const prev = byId.get(sessionId)
        if (!prev) {
          byId.set(sessionId, { sessionId, lastSeen: lastTs, eventCount: count })
        } else {
          prev.lastSeen = Math.max(prev.lastSeen, lastTs)
          prev.eventCount += count
        }
      }
    }
    return [...byId.values()].sort((a, b) => b.lastSeen - a.lastSeen)
  }

  queryEvents(
    sessionId: string,
    since?: number,
    limit = 200,
    types?: string[],
  ): UpEvent[] {
    const merged: UpEvent[] = []
    for (const day of this.listDayDirs()) {
      const path = join(this.options.logDir, day, sessionFileName(sessionId))
      if (!existsSync(path)) continue
      merged.push(...this.readEventsFile(path))
    }
    merged.sort((a, b) => a.ts - b.ts)
    let items = merged
    if (since != null) items = items.filter(e => e.ts > since)
    if (types?.length) items = items.filter(e => types.includes(e.type))
    return items.slice(-limit)
  }

  private listDayDirs(): string[] {
    const { logDir, retentionDays } = this.options
    if (!existsSync(logDir)) return []
    const cutoff = new Date()
    cutoff.setHours(0, 0, 0, 0)
    cutoff.setDate(cutoff.getDate() - (retentionDays - 1))
    const cutoffMs = cutoff.getTime()

    return readdirSync(logDir)
      .filter(name => DAY_DIR_RE.test(name) && parseDayStartMs(name) >= cutoffMs)
      .sort()
  }

  private readEventsFile(path: string): UpEvent[] {
    const out: UpEvent[] = []
    const text = readFileSync(path, 'utf8')
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        out.push(JSON.parse(line) as UpEvent)
      } catch {
        // skip
      }
    }
    return out
  }
}

export function mergeEventsByTs(disk: UpEvent[], memory: UpEvent[]): UpEvent[] {
  const seen = new Set<string>()
  const all = [...disk, ...memory].sort((a, b) => a.ts - b.ts)
  const out: UpEvent[] = []
  for (const e of all) {
    const key = JSON.stringify(e)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out
}
