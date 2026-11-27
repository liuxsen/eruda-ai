import type { UpConsole, UpEvent } from '../protocol/index.js'
import { nativeHttpCallFromBundle, sessionHasConsoleBundles } from './consoleBundle.js'

export interface NativeHttpCall {
  kind: 'native-http'
  key: string
  path: string
  ts: number
  outputTs: number
  level: string
  input: unknown
  output: unknown
  related?: UpConsole[]
  /** Group header only — input/output not paired on relay */
  partial?: boolean
}

export function consoleStyleLabel(firstArg: unknown): string {
  if (typeof firstArg !== 'string') return ''
  return firstArg.replace(/%c/g, '').trim()
}

function skipStyleArgs(args: unknown[]): unknown[] {
  const out: unknown[] = []
  let index = 0
  if (typeof args[0] === 'string' && args[0].includes('%c')) {
    index = 1
    while (index < args.length) {
      const part = args[index]
      if (typeof part !== 'string' || !part.includes('color:')) break
      index += 1
    }
  } else if (typeof args[0] === 'string') {
    index = 1
  }
  for (; index < args.length; index++) out.push(args[index]!)
  return out
}

export function primaryConsolePayload(args: unknown[]): unknown {
  const rest = skipStyleArgs(args)
  for (const value of rest) {
    if (value !== null && typeof value === 'object') return value
  }
  for (const value of rest) {
    if (typeof value === 'string' && value.length > 0) return value
  }
  return undefined
}

export function extractNativeHttpPath(args: unknown[]): string | null {
  for (const arg of args) {
    if (typeof arg !== 'string' || !arg.includes('[Native-HTTP]')) continue
    return arg
      .replace(/^[^]*\[Native-HTTP\]\s*/i, '')
      .replace(/%c/g, '')
      .trim()
  }
  return null
}

function isNativeHttpInput(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.params === undefined) return false
  return record.body !== undefined || record.wire !== undefined
}

function isNativeHttpOutput(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return record.code !== undefined || record.success !== undefined || record.btfResponseID !== undefined
}

function inferNativePath(events: UpEvent[], ts: number): string {
  let best: { url: string; dt: number } | null = null
  for (const event of events) {
    if (event.type !== 'network' || event.phase !== 'request') continue
    const dt = ts - event.ts
    if (dt < 0 || dt > 8000) continue
    if (!best || dt < best.dt) best = { url: event.url, dt }
  }
  if (!best) return '(native-http)'
  return best.url.replace(/^\/api/, '') || best.url
}

function isInputLine(event: UpEvent): event is UpConsole {
  return event.type === 'console' && consoleStyleLabel(event.args[0]).toLowerCase() === 'input'
}

function findPairedOutput(events: UpEvent[], fromIndex: number, inputTs: number): number {
  const maxScan = 80
  const maxGapMs = 15_000
  for (let index = fromIndex; index < events.length && index < fromIndex + maxScan; index++) {
    const event = events[index]!
    if (event.ts - inputTs > maxGapMs) break
    if (event.type !== 'console') continue
    const label = consoleStyleLabel(event.args[0]).toLowerCase()
    if (label === 'input') break
    if (label !== 'output') continue
    const payload = primaryConsolePayload(event.args)
    if (isNativeHttpOutput(payload) || payload !== undefined) return index
  }
  return -1
}

export function isFailedNativeHttpCall(call: NativeHttpCall): boolean {
  const output = call.output
  if (!output || typeof output !== 'object' || Array.isArray(output)) return false
  const record = output as Record<string, unknown>
  const code = record.code ?? record.statusCode
  if (typeof code === 'number' && code !== 0) return true
  if (record.success === false) return true
  return false
}

export function extractNativeHttpCalls(
  events: UpEvent[],
  opts?: { failedOnly?: boolean },
): NativeHttpCall[] {
  if (sessionHasConsoleBundles(events)) {
    const calls: NativeHttpCall[] = []
    for (let index = 0; index < events.length; index++) {
      const event = events[index]!
      if (event.type !== 'consoleBundle' || event.bundleKind !== 'native-http') continue
      const call = nativeHttpCallFromBundle(event, `native-http-bundle-${index}`)
      if (!call) continue
      if (opts?.failedOnly && !isFailedNativeHttpCall(call)) continue
      calls.push(call)
    }
    return calls
  }

  const calls: NativeHttpCall[] = []
  const consumed = new Set<number>()
  const pendingPaths: string[] = []

  for (let index = 0; index < events.length; index++) {
    const event = events[index]!
    if (consumed.has(index)) continue

    if (event.type === 'console') {
      const path = extractNativeHttpPath(event.args)
      if (path) pendingPaths.push(path)

      if (isInputLine(event)) {
        const input = primaryConsolePayload(event.args)
        if (input !== undefined && isNativeHttpInput(input)) {
          const outputIndex = findPairedOutput(events, index + 1, event.ts)
          if (outputIndex >= 0) {
            const outputEvent = events[outputIndex]!
            if (outputEvent.type !== 'console') continue
            const output = primaryConsolePayload(outputEvent.args)
            const pathLabel = pendingPaths.shift() ?? inferNativePath(events, event.ts)
            const call: NativeHttpCall = {
              kind: 'native-http',
              key: `native-http-${index}-${outputIndex}`,
              path: pathLabel,
              ts: event.ts,
              outputTs: outputEvent.ts,
              level: event.level,
              input,
              output: output ?? null,
            }
            consumed.add(index)
            consumed.add(outputIndex)
            if (!opts?.failedOnly || isFailedNativeHttpCall(call)) {
              calls.push(call)
            }
            continue
          }
        }
      }
    }
  }

  return calls
}

/** `[Native-HTTP] path` console.group lines when input/output never paired */
export function extractNativeHttpPathMarkers(
  events: UpEvent[],
  paired: NativeHttpCall[],
): NativeHttpCall[] {
  const markers: NativeHttpCall[] = []
  for (let index = 0; index < events.length; index++) {
    const event = events[index]!
    if (event.type !== 'console') continue
    const path = extractNativeHttpPath(event.args)
    if (!path) continue
    const label = consoleStyleLabel(event.args[0]).toLowerCase()
    if (label === 'input' || label === 'output') continue
    if (paired.some(c => c.path === path && Math.abs(c.ts - event.ts) < 8000)) continue
    markers.push({
      kind: 'native-http',
      key: `native-http-marker-${index}`,
      path,
      ts: event.ts,
      outputTs: event.ts,
      level: event.level,
      input: null,
      output: null,
      partial: true,
    })
  }
  return markers
}

export function extractAllNativeHttpViews(
  events: UpEvent[],
  opts?: { failedOnly?: boolean },
): NativeHttpCall[] {
  const paired = extractNativeHttpCalls(events, opts)
  const markers = extractNativeHttpPathMarkers(events, paired)
  return [...paired, ...markers].sort((a, b) => a.ts - b.ts)
}