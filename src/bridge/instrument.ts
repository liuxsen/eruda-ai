import {
  finalizeConsoleBundle,
  noteHeldFrontLog,
  pruneHeldFrontLogs,
  stripGroupTitle,
  type GroupCapture,
  type HeldFrontLog,
} from './consoleBundle.js'
import { stampPageUrl } from './pageContext.js'
import {
  previewBody,
  redactHeaders,
  serializeArgs,
  type ConsoleLevel,
  type UpError,
  type UpEvent,
  type UpNetwork,
} from '../protocol/index.js'

type EventSink = (event: UpEvent) => void

let pageInstrumentInstalled = false
let bridgeEventSink: EventSink | null = null

/** Active relay client registers here; console hooks stay on the page for Eruda's Console panel. */
export function setBridgeEventSink(sink: EventSink | null): void {
  bridgeEventSink = sink
}

function relayEvent(event: UpEvent): void {
  bridgeEventSink?.(event)
}

/**
 * Patch page console / network after `eruda.init()` so Eruda Console and relay share one stream.
 * Relay: `console.group` children are buffered and sent as one `consoleBundle` on `groupEnd`.
 */
export function ensurePageInstrument(): void {
  if (pageInstrumentInstalled || typeof window === 'undefined') return
  pageInstrumentInstalled = true

  const emit = (event: UpEvent) => {
    flushExpiredFrontLogs()
    relayEvent(stampPageUrl(event))
  }

  const groupStack: GroupCapture[] = []
  const heldFrontLogs: HeldFrontLog[] = []

  function flushExpiredFrontLogs(): void {
    for (const line of pruneHeldFrontLogs(heldFrontLogs)) {
      relayEvent({
        type: 'console',
        level: line.level,
        args: line.args,
        ts: line.ts,
      })
    }
  }

  function relayConsoleLine(level: ConsoleLevel, args: unknown[], ts: number): void {
    const serialized = serializeArgs(args)
    if (groupStack.length > 0) {
      groupStack[groupStack.length - 1]!.lines.push({ level, args: serialized, ts })
      return
    }
    if (noteHeldFrontLog(heldFrontLogs, level, serialized, ts)) return
    emit({
      type: 'console',
      level,
      args: serialized,
      ts,
    })
  }

  let consoleGroupDepth = 0

  const levels: ConsoleLevel[] = ['log', 'info', 'warn', 'error', 'debug']
  for (const level of levels) {
    const orig = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      relayConsoleLine(level, args, Date.now())
      return orig(...args)
    }
  }

  const patchGroup = (collapsed: boolean, orig: (...a: unknown[]) => void) => {
    return (...args: unknown[]) => {
      const serialized = serializeArgs(args)
      const title = stripGroupTitle(serialized)
      groupStack.push({
        collapsed,
        titleArgs: serialized,
        title,
        lines: [],
        startTs: Date.now(),
        depth: consoleGroupDepth,
      })
      consoleGroupDepth += 1
      return orig(...args)
    }
  }
  console.group = patchGroup(false, console.group.bind(console))
  console.groupCollapsed = patchGroup(true, console.groupCollapsed.bind(console))

  const origGroupEnd = console.groupEnd.bind(console)
  console.groupEnd = () => {
    consoleGroupDepth = Math.max(0, consoleGroupDepth - 1)
    const frame = groupStack.pop()
    if (frame) {
      const endTs = Date.now()
      emit(finalizeConsoleBundle(frame, endTs, heldFrontLogs))
    }
    return origGroupEnd()
  }

  window.addEventListener('error', ev => {
    const payload: UpError = {
      type: 'error',
      message: ev.message,
      stack: ev.error?.stack,
      ts: Date.now(),
    }
    emit(payload)
  })

  window.addEventListener('unhandledrejection', ev => {
    const reason = ev.reason
    const message = reason instanceof Error ? reason.message : String(reason)
    const stack = reason instanceof Error ? reason.stack : undefined
    emit({ type: 'error', message, stack, ts: Date.now() })
  })

  const origFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now()
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET')
    const reqHeaders: Record<string, string> = {}
    if (init?.headers) {
      const h = new Headers(init.headers)
      h.forEach((v, k) => {
        reqHeaders[k] = v
      })
    }
    emit({
      type: 'network',
      phase: 'request',
      url,
      method,
      requestHeaders: redactHeaders(reqHeaders),
      ts: Date.now(),
    })
    try {
      const res = await origFetch(input, init)
      const clone = res.clone()
      let responsePreview: string | undefined
      try {
        const text = await clone.text()
        responsePreview = previewBody(text)
      } catch {
        responsePreview = '[unreadable]'
      }
      const net: UpNetwork = {
        type: 'network',
        phase: 'response',
        url,
        method,
        status: res.status,
        durationMs: Math.round(performance.now() - started),
        responsePreview,
        ts: Date.now(),
      }
      emit(net)
      return res
    } catch (err) {
      emit({
        type: 'network',
        phase: 'error',
        url,
        method,
        durationMs: Math.round(performance.now() - started),
        ts: Date.now(),
      })
      throw err
    }
  }

  const XHR = XMLHttpRequest
  const origOpen = XHR.prototype.open
  const origSend = XHR.prototype.send
  const origSetHeader = XHR.prototype.setRequestHeader

  XHR.prototype.open = function (method: string, url: string | URL, ...rest: unknown[]) {
    ;(this as XMLHttpRequest & { __erudaAi?: { method: string; url: string; headers: Record<string, string>; start: number } }).__erudaAi = {
      method,
      url: String(url),
      headers: {},
      start: 0,
    }
    return origOpen.apply(this, [method, url, ...rest] as never)
  }

  XHR.prototype.setRequestHeader = function (name: string, value: string) {
    const meta = (this as XMLHttpRequest & { __erudaAi?: { headers: Record<string, string> } }).__erudaAi
    if (meta) meta.headers[name] = value
    return origSetHeader.apply(this, [name, value] as never)
  }

  XHR.prototype.send = function (...args: unknown[]) {
    const meta = (this as XMLHttpRequest & { __erudaAi?: { method: string; url: string; headers: Record<string, string>; start: number } }).__erudaAi
    if (meta) {
      meta.start = performance.now()
      emit({
        type: 'network',
        phase: 'request',
        url: meta.url,
        method: meta.method,
        requestHeaders: redactHeaders(meta.headers),
        ts: Date.now(),
      })
      this.addEventListener('loadend', () => {
        const phase = this.status === 0 ? 'error' : 'response'
        emit({
          type: 'network',
          phase,
          url: meta.url,
          method: meta.method,
          status: this.status || undefined,
          durationMs: Math.round(performance.now() - meta.start),
          responsePreview: typeof this.responseText === 'string' ? previewBody(this.responseText) : undefined,
          ts: Date.now(),
        })
      })
    }
    return origSend.apply(this, args as never)
  }
}

/** @deprecated use ensurePageInstrument + setBridgeEventSink */
export function installInstrument(handlers: { onEvent: EventSink }): void {
  ensurePageInstrument()
  setBridgeEventSink(handlers.onEvent)
}