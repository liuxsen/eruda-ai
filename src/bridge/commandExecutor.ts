import { inspectSelector } from './inspectSelector.js'
import { MAX_SCRIPT_BYTES, type DownCommand, type UpCommandResult } from '../protocol/index.js'

export interface CommandOptions {
  allowNavigate?: boolean
  navigateAllowOrigins?: string[]
}

function canNavigate(url: string, allowOrigins?: string[]): boolean {
  if (!allowOrigins?.length) return true
  try {
    const origin = new URL(url, location.href).origin
    return allowOrigins.includes(origin)
  } catch {
    return false
  }
}

export async function executeCommand(
  command: DownCommand,
  options: CommandOptions = {},
): Promise<UpCommandResult> {
  const started = performance.now()
  const base = {
    type: 'commandResult' as const,
    commandId: command.commandId,
    ts: Date.now(),
    durationMs: 0,
  }

  try {
    if (command.kind === 'reload') {
      location.reload()
      return { ...base, ok: true, durationMs: Math.round(performance.now() - started) }
    }

    if (command.kind === 'navigate') {
      if (options.allowNavigate === false) {
        throw new Error('navigate disabled')
      }
      if (!canNavigate(command.url, options.navigateAllowOrigins)) {
        throw new Error('navigate blocked by allowOrigins')
      }
      location.href = command.url
      return { ...base, ok: true, durationMs: Math.round(performance.now() - started) }
    }

    if (command.kind === 'inspect') {
      const result = inspectSelector(command.selector, { index: command.index ?? 0 })
      return {
        ...base,
        ok: true,
        result,
        durationMs: Math.round(performance.now() - started),
      }
    }

    if (command.kind !== 'eval') {
      throw new Error(`unknown command kind: ${(command as DownCommand).kind}`)
    }

    const source = command.source
    const bytes = new TextEncoder().encode(source).byteLength
    if (bytes > MAX_SCRIPT_BYTES) {
      throw new Error(`script exceeds ${MAX_SCRIPT_BYTES} bytes`)
    }

    const fn = new Function(`"use strict"; return (async () => { ${source} })();`)
    const result = await fn()
    return {
      ...base,
      ok: true,
      result: result,
      durationMs: Math.round(performance.now() - started),
    }
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err))
    return {
      ...base,
      ok: false,
      error: { message: e.message, stack: e.stack },
      durationMs: Math.round(performance.now() - started),
    }
  }
}
