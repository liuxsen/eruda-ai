import {
  previewBody,
  redactHeaders,
  serializeArgs,
  type ConsoleLevel,
  type UpError,
  type UpEvent,
  type UpNetwork,
} from '../protocol/index.js'

export interface InstrumentHandlers {
  onEvent: (event: UpEvent) => void
}

let installed = false
let eventSink: InstrumentHandlers['onEvent'] | null = null

export function installInstrument(handlers: InstrumentHandlers): void {
  eventSink = handlers.onEvent
  if (installed || typeof window === 'undefined') return
  installed = true

  const emit = (event: UpEvent) => {
    eventSink?.(event)
  }

  const levels: ConsoleLevel[] = ['log', 'info', 'warn', 'error', 'debug']
  for (const level of levels) {
    const orig = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      emit({
        type: 'console',
        level,
        args: serializeArgs(args),
        ts: Date.now(),
      })
      orig(...args)
    }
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
