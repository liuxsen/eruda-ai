import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import type { UpEvent } from '../protocol/index.js'
import { extractNativeHttpCalls, isFailedNativeHttpCall } from '../relay/nativeHttp.js'
import { ensureRelayRunning } from './ensureRelay.js'
import { resolveRelayRequestUrl } from './relayUrl.js'

const relayUrl = process.env.ERUDA_AI_RELAY_URL ?? 'http://127.0.0.1:3080'
const relayToken = process.env.ERUDA_AI_RELAY_TOKEN ?? 'dev'

async function relayFetch(path: string, init?: RequestInit): Promise<unknown> {
  const url = resolveRelayRequestUrl(relayUrl, path)
  url.searchParams.set('token', relayToken)
  const headers = new Headers(init?.headers)
  headers.set('x-eruda-ai-token', relayToken)
  const res = await fetch(url, { ...init, headers })
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { error: text, status: res.status }
  }
}

export async function startMcp(): Promise<void> {
  await ensureRelayRunning(relayUrl, relayToken)

  const server = new Server(
    { name: 'eruda-ai', version: '0.1.0' },
    { capabilities: { tools: {} } },
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'list_sessions',
        description: 'List mobile debug sessions on the relay. See GET /api/ai/capabilities on relay.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'get_events',
        description:
          'Get console/error/meta events for a session. Supports q (whitespace tokens), before (older history). Full matrix: GET /api/ai/capabilities on relay.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            since: { type: 'number' },
            before: { type: 'number', description: 'Return events older than this timestamp' },
            limit: { type: 'number' },
            types: { type: 'string', description: 'comma-separated event types' },
            q: { type: 'string', description: 'Search tokens (all must match)' },
          },
          required: ['sessionId'],
        },
      },
      {
        name: 'get_network',
        description:
          'Get Native-HTTP API calls parsed from console input/output pairs (not raw XHR). failedOnly filters non-zero business codes.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            failedOnly: { type: 'boolean' },
          },
          required: ['sessionId'],
        },
      },
      {
        name: 'get_session_summary',
        description: 'Short summary for AI triage',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string' } },
          required: ['sessionId'],
        },
      },
      {
        name: 'inspect_selector',
        description:
          'Inspect DOM node by CSS selector: rect, layout computed styles, ancestors, children, elementsFromPoint stack (no arbitrary eval)',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            selector: { type: 'string' },
            index: {
              type: 'number',
              description: 'When multiple matches, which node (default 0)',
            },
            timeoutMs: { type: 'number' },
          },
          required: ['sessionId', 'selector'],
        },
      },
      {
        name: 'execute_script',
        description: 'Run JS in the connected mobile page (eval)',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            source: { type: 'string' },
            timeoutMs: { type: 'number' },
          },
          required: ['sessionId', 'source'],
        },
      },
      {
        name: 'run_command',
        description: 'reload or navigate on the device',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            kind: { type: 'string', enum: ['reload', 'navigate'] },
            url: { type: 'string' },
            timeoutMs: { type: 'number' },
          },
          required: ['sessionId', 'kind'],
        },
      },
      {
        name: 'query_app_logs',
        description:
          'Query eruda-server Winston logs (relay process, not device console). See GET /api/ai/capabilities.',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number' },
            level: { type: 'string', description: 'e.g. info, warn, error' },
            q: { type: 'string', description: 'Substring filter' },
          },
        },
      },
      {
        name: 'clear_session_events',
        description:
          'Clear in-memory session events and JSONL for a session. Confirm with user first. See GET /api/ai/capabilities.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
          },
          required: ['sessionId'],
        },
      },
    ],
  }))

  server.setRequestHandler(CallToolRequestSchema, async request => {
    const { name, arguments: args } = request.params
    const a = (args ?? {}) as Record<string, unknown>

    try {
      if (name === 'list_sessions') {
        const data = await relayFetch('/api/sessions')
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      const sessionId = String(a.sessionId ?? '')

      if (name === 'get_events') {
        const q = new URLSearchParams()
        if (a.since != null) q.set('since', String(a.since))
        if (a.before != null) q.set('before', String(a.before))
        if (a.limit != null) q.set('limit', String(a.limit))
        if (a.types) q.set('types', String(a.types))
        if (a.q) q.set('q', String(a.q))
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/events?${q}`)
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'query_app_logs') {
        const q = new URLSearchParams()
        if (a.limit != null) q.set('limit', String(a.limit))
        if (a.level) q.set('level', String(a.level))
        if (a.q) q.set('q', String(a.q))
        const suffix = q.toString() ? `?${q}` : ''
        const data = await relayFetch(`/api/app-logs${suffix}`)
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'clear_session_events') {
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/events`, {
          method: 'DELETE',
        })
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'get_network') {
        const q = a.failedOnly ? '?failedOnly=true' : ''
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/network${q}`)
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'get_session_summary') {
        const events = (await relayFetch(
          `/api/sessions/${encodeURIComponent(sessionId)}/events?limit=500`,
        )) as { events?: Array<{ type: string; level?: string; status?: number; phase?: string; message?: string }> }
        const list = events.events ?? []
        const errors = list.filter(e => e.type === 'error' || e.level === 'error')
        const nativeCalls = extractNativeHttpCalls(list as UpEvent[])
        const netFail = nativeCalls.filter(isFailedNativeHttpCall)
        const summary = {
          sessionId,
          errorCount: errors.length,
          networkFailureCount: netFail.length,
          lastError: errors.at(-1) ?? null,
        }
        return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] }
      }

      if (name === 'inspect_selector') {
        const body = {
          kind: 'inspect',
          selector: String(a.selector ?? ''),
          index: a.index != null ? Number(a.index) : 0,
          timeoutMs: a.timeoutMs ?? 5000,
        }
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/commands`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'execute_script') {
        const body = {
          kind: 'eval',
          source: String(a.source),
          timeoutMs: a.timeoutMs ?? 5000,
        }
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/commands`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      if (name === 'run_command') {
        const body: Record<string, unknown> = {
          kind: String(a.kind),
          timeoutMs: a.timeoutMs ?? 5000,
        }
        if (a.url) body.url = a.url
        const data = await relayFetch(`/api/sessions/${encodeURIComponent(sessionId)}/commands`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      }

      return { content: [{ type: 'text', text: `unknown tool: ${name}` }], isError: true }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { content: [{ type: 'text', text: msg }], isError: true }
    }
  })

  const transport = new StdioServerTransport()
  await server.connect(transport)
}
