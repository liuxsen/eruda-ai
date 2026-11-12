#!/usr/bin/env node
/**
 * Parse eruda-ai get_events JSON → structured API calls from console logs.
 * Usage: node parse-console-api.mjs < events.json
 *        node parse-console-api.mjs --file events.json
 */
import { readFileSync } from 'node:fs'

function readInput(file) {
  const raw = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8')
  const parsed = JSON.parse(raw)
  if (Array.isArray(parsed)) return parsed
  if (Array.isArray(parsed.events)) return parsed.events
  throw new Error('Expected { events: [] } or an array')
}

function firstString(args) {
  for (const a of args) {
    if (typeof a === 'string' && a.length < 200) return a
  }
  return ''
}

function firstObject(args) {
  for (const a of args) {
    if (a && typeof a === 'object' && !Array.isArray(a)) return a
  }
  return null
}

function allObjects(args) {
  return args.filter(a => a && typeof a === 'object' && !Array.isArray(a))
}

function redactSensitive(obj, depth = 0) {
  if (depth > 6 || obj === null || typeof obj !== 'object') return obj
  if (Array.isArray(obj)) return obj.slice(0, 40).map(v => redactSensitive(v, depth + 1))
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.toLowerCase()
    if (['session', 'token', 'password', 'authorization', 'cookie'].some(x => lk.includes(x))) {
      out[k] = typeof v === 'string' ? `[redacted:${v.length}]` : '[redacted]'
    } else {
      out[k] = redactSensitive(v, depth + 1)
    }
  }
  return out
}

function extractNativePath(args) {
  const s = args.find(a => typeof a === 'string' && a.includes('[Native-HTTP]'))
  if (!s) return null
  return s
    .replace(/^[^]*\[Native-HTTP\]\s*/i, '')
    .replace(/%c/g, '')
    .trim()
}

function isNativeInput(obj) {
  return obj && obj.params !== undefined && obj.body !== undefined
}

function parseEvents(events) {
  const calls = []
  const legacyPending = []
  let nativePath = null
  let nativeInput = null

  for (const ev of events) {
    if (ev.type !== 'console') continue
    const args = ev.args ?? []
    const label = firstString(args)
    const ts = ev.ts

    const nativeFromGroup = extractNativePath(args)
    if (nativeFromGroup) {
      nativePath = nativeFromGroup
      continue
    }

    const objs = allObjects(args)

    for (const obj of objs) {
      if (isNativeInput(obj)) {
        nativeInput = redactSensitive({ params: obj.params, body: obj.body, wire: obj.wire })
        continue
      }
    }

    const outputObj =
      objs.find(o => o.code !== undefined || o.statusCode !== undefined) ??
      (label.includes('output') ? firstObject(args) : null)

    if (outputObj && (nativeInput || nativePath)) {
      calls.push({
        ts,
        source: 'indonesia-ssr',
        path: nativePath ?? '(native-http)',
        request: nativeInput,
        response: redactSensitive(outputObj),
        businessCode: outputObj.code ?? outputObj.statusCode,
      })
      nativeInput = null
      nativePath = null
      continue
    }

    if (label === 'request config:') {
      const cfg = firstObject(args.slice(1)) ?? firstObject(args)
      if (cfg?.url) {
        legacyPending.push({
          ts,
          url: String(cfg.url),
          request: redactSensitive(cfg.data ?? cfg),
        })
      }
      continue
    }

    if (label === 'decrypted data:') {
      const res = firstObject(args.slice(1)) ?? firstObject(args)
      const pending = legacyPending.pop()
      calls.push({
        ts,
        source: 'app-h5',
        path: pending?.url ?? '?',
        request: pending?.request ?? null,
        response: redactSensitive(res),
        businessCode: res?.code,
      })
      continue
    }

    if (label === 'origin data:') {
      const res = firstObject(args.slice(1)) ?? firstObject(args)
      if (res && res.code !== 0 && res.code !== undefined) {
        const pending = legacyPending.at(-1)
        calls.push({
          ts,
          source: 'app-h5',
          path: pending?.url ?? '?',
          request: pending?.request ?? null,
          response: redactSensitive(res),
          businessCode: res.code,
          note: 'no decrypt (business error or whitelist)',
        })
      }
    }
  }

  return calls
}

function formatMarkdown(calls) {
  if (!calls.length) {
    return '_No API console pairs found. Trigger requests on device and retry get_events._\n'
  }
  let md = `# Parsed API (${calls.length})\n\n`
  md += '| ts | source | path | code |\n| --- | --- | --- | --- |\n'
  for (const c of calls) {
    md += `| ${c.ts} | ${c.source} | ${c.path} | ${c.businessCode ?? '—'} |\n`
  }
  for (const c of calls) {
    md += `\n## ${c.path}\n\n### Request\n\`\`\`json\n${JSON.stringify(c.request, null, 2)}\n\`\`\`\n\n`
    md += `### Response\n\`\`\`json\n${JSON.stringify(c.response, null, 2)}\n\`\`\`\n`
    if (c.note) md += `\n_${c.note}_\n`
  }
  return md
}

const fileIdx = process.argv.indexOf('--file')
const file = fileIdx >= 0 ? process.argv[fileIdx + 1] : null

const events = parseEvents(readInput(file))
const calls = events
const out = {
  count: calls.length,
  calls,
  markdown: formatMarkdown(calls),
}
console.log(JSON.stringify(out, null, 2))
