import type { UpConsole, UpConsoleBundle, UpEvent } from '../protocol/index.js'
import type { NativeHttpCall } from './nativeHttp.js'

function lineToConsole(line: { level: string; args: unknown[]; ts: number }): UpConsole {
  return { type: 'console', level: line.level as UpConsole['level'], args: line.args, ts: line.ts }
}

export function nativeHttpCallFromBundle(bundle: UpConsoleBundle, key: string): NativeHttpCall | null {
  if (bundle.bundleKind !== 'native-http' || !bundle.path) return null
  return {
    kind: 'native-http',
    key,
    path: bundle.path,
    ts: bundle.ts,
    outputTs: bundle.endTs,
    level: 'log',
    input: bundle.input ?? null,
    output: bundle.output ?? null,
    related: bundle.related?.map(line => lineToConsole(line)),
    pageUrl: bundle.pageUrl,
  }
}

export function sessionHasConsoleBundles(events: UpEvent[]): boolean {
  return events.some(event => event.type === 'consoleBundle')
}