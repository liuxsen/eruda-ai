export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug'

export type ConsoleGroupPhase = 'start' | 'end'

/** Mirrors DevTools `console.group` / `groupCollapsed` / `groupEnd` nesting. */
export interface ConsoleGroupMeta {
  phase: ConsoleGroupPhase
  depth: number
  collapsed?: boolean
}

export type NetworkPhase = 'request' | 'response' | 'error'

export type CommandKind = 'eval' | 'reload' | 'navigate' | 'inspect'

export interface UpConsole {
  type: 'console'
  level: ConsoleLevel
  args: unknown[]
  ts: number
  stack?: string
  group?: ConsoleGroupMeta
  /** `location.href` when the line was logged */
  pageUrl?: string
}

export interface ConsoleBundleLine {
  level: ConsoleLevel
  args: unknown[]
  ts: number
}

/** Emitted once per `console.groupEnd` — authoritative bundle from the client. */
export interface UpConsoleBundle {
  type: 'consoleBundle'
  title: string
  titleArgs: unknown[]
  collapsed: boolean
  depth: number
  lines: ConsoleBundleLine[]
  related?: ConsoleBundleLine[]
  bundleKind?: 'native-http' | 'generic'
  path?: string
  input?: unknown
  output?: unknown
  ts: number
  endTs: number
  pageUrl?: string
}

export interface UpNetwork {
  type: 'network'
  phase: NetworkPhase
  url: string
  method: string
  status?: number
  durationMs?: number
  requestHeaders?: Record<string, string>
  responsePreview?: string
  ts: number
  pageUrl?: string
}

export interface UpError {
  type: 'error'
  message: string
  stack?: string
  ts: number
  pageUrl?: string
}

export interface UpMeta {
  type: 'meta'
  pageUrl: string
  userAgent: string
  sessionId: string
  clientVersion: string
  ts: number
}

export interface UpCommandResult {
  type: 'commandResult'
  commandId: string
  ok: boolean
  result?: unknown
  error?: { message: string; stack?: string }
  durationMs: number
  ts: number
}

export type UpEvent = UpConsole | UpConsoleBundle | UpNetwork | UpError | UpMeta | UpCommandResult

export interface DownCommandBase {
  commandId: string
  kind: CommandKind
}

export interface DownEval extends DownCommandBase {
  kind: 'eval'
  source: string
}

export interface DownReload extends DownCommandBase {
  kind: 'reload'
}

export interface DownNavigate extends DownCommandBase {
  kind: 'navigate'
  url: string
}

export interface DownInspect extends DownCommandBase {
  kind: 'inspect'
  selector: string
  index?: number
}

export type DownCommand = DownEval | DownReload | DownNavigate | DownInspect

export interface WsEnvelopeUp {
  dir: 'up'
  sessionId: string
  events?: UpEvent[]
  event?: UpEvent
}

export interface WsEnvelopeDown {
  dir: 'down'
  command: DownCommand
}

export type WsEnvelope = WsEnvelopeUp | WsEnvelopeDown

export const MAX_SCRIPT_BYTES = 32 * 1024
export const DEFAULT_COMMAND_TIMEOUT_MS = 5_000
export const MAX_EVENTS_PER_SESSION = 5_000
