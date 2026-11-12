const MAX_ARG_LEN = 8_192
const MAX_PREVIEW = 2_048

const SENSITIVE_HEADERS = new Set(['cookie', 'authorization', 'set-cookie'])

export function serializeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[MaxDepth]'
  if (value === undefined) return undefined
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    return value.length > MAX_ARG_LEN ? `${value.slice(0, MAX_ARG_LEN)}…` : value
  }
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack }
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map(item => serializeValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    let n = 0
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (n++ > 30) {
        out['…'] = 'truncated'
        break
      }
      out[k] = serializeValue(v, depth + 1)
    }
    return out
  }
  return String(value)
}

export function serializeArgs(args: unknown[]): unknown[] {
  return args.map(a => serializeValue(a))
}

export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers)) {
    if (SENSITIVE_HEADERS.has(k.toLowerCase())) {
      out[k] = '[redacted]'
    } else {
      out[k] = v
    }
  }
  return out
}

export function previewBody(text: string): string {
  if (text.length <= MAX_PREVIEW) return text
  return `${text.slice(0, MAX_PREVIEW)}…`
}
