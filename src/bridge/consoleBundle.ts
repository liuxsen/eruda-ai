import type {
  ConsoleBundleLine,
  ConsoleLevel,
  UpConsoleBundle,
} from '../protocol/index.js'

export type GroupCapture = {
  collapsed: boolean
  titleArgs: unknown[]
  title: string
  lines: ConsoleBundleLine[]
  startTs: number
  depth: number
}

const FRONT_LOG_HOLD_MS = 15_000

export type HeldFrontLog = ConsoleBundleLine & { path: string; holdUntil: number }

export function consoleStyleLabel(firstArg: unknown): string {
  if (typeof firstArg !== 'string') return ''
  return firstArg.replace(/%c/g, '').trim()
}

export function stripGroupTitle(args: unknown[]): string {
  if (args.length === 0) return ''
  const first = args[0]
  if (typeof first !== 'string') return ''
  if (!first.includes('%c')) return first.trim()

  let argIndex = 1
  let text = ''
  let last = 0
  for (const match of first.matchAll(/%c/g)) {
    const index = match.index ?? 0
    text += first.slice(last, index)
    argIndex += 1
    while (argIndex < args.length) {
      const part = args[argIndex]
      if (typeof part === 'string' && part.includes('color:')) {
        argIndex += 1
        continue
      }
      break
    }
    last = index + 2
  }
  text += first.slice(last)
  return text.trim()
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

export function extractNativeHttpPathFromTitle(title: string): string | null {
  if (!title.includes('[Native-HTTP]')) return null
  return title
    .replace(/^[^]*\[Native-HTTP\]\s*/i, '')
    .replace(/%c/g, '')
    .trim()
}

export function extractFrontLogPath(args: unknown[]): string | null {
  if (consoleStyleLabel(args[0]) !== '[FrontLog]') return null
  for (let index = 1; index < args.length; index++) {
    const value = args[index]
    if (typeof value === 'string' && value.startsWith('/')) return value
  }
  return null
}

export function pathsEquivalent(a: string, b: string): boolean {
  if (a === b) return true
  const norm = (path: string) => path.replace(/^\/api/, '').replace(/\/$/, '')
  const na = norm(a)
  const nb = norm(b)
  return na === nb || na.endsWith(nb) || nb.endsWith(na)
}

export function noteHeldFrontLog(
  queue: HeldFrontLog[],
  level: ConsoleLevel,
  args: unknown[],
  ts: number,
): boolean {
  const path = extractFrontLogPath(args)
  if (!path) return false
  queue.push({
    level,
    args,
    ts,
    path,
    holdUntil: ts + FRONT_LOG_HOLD_MS,
  })
  return true
}

export function pruneHeldFrontLogs(queue: HeldFrontLog[], now = Date.now()): ConsoleBundleLine[] {
  const expired: ConsoleBundleLine[] = []
  const keep: HeldFrontLog[] = []
  for (const item of queue) {
    if (item.holdUntil <= now) expired.push(item)
    else keep.push(item)
  }
  queue.length = 0
  queue.push(...keep)
  return expired
}

export function takeHeldFrontLogs(queue: HeldFrontLog[], path: string): ConsoleBundleLine[] {
  const related: ConsoleBundleLine[] = []
  const keep: HeldFrontLog[] = []
  for (const item of queue) {
    if (pathsEquivalent(item.path, path)) related.push(item)
    else keep.push(item)
  }
  queue.length = 0
  queue.push(...keep)
  related.sort((a, b) => a.ts - b.ts)
  return related
}

export function finalizeConsoleBundle(
  frame: GroupCapture,
  endTs: number,
  frontLogQueue: HeldFrontLog[],
): UpConsoleBundle {
  const bundle: UpConsoleBundle = {
    type: 'consoleBundle',
    title: frame.title,
    titleArgs: frame.titleArgs,
    collapsed: frame.collapsed,
    depth: frame.depth,
    lines: frame.lines,
    ts: frame.startTs,
    endTs,
  }

  const path = extractNativeHttpPathFromTitle(frame.title)
  if (path) {
    bundle.bundleKind = 'native-http'
    bundle.path = path
    bundle.related = takeHeldFrontLogs(frontLogQueue, path)
    let input: unknown
    let output: unknown
    for (const line of frame.lines) {
      const label = consoleStyleLabel(line.args[0]).toLowerCase()
      if (label === 'input') input = primaryConsolePayload(line.args)
      if (label === 'output') output = primaryConsolePayload(line.args)
    }
    bundle.input = input ?? null
    bundle.output = output ?? null
  }

  return bundle
}