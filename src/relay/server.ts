import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import type { DownCommand, UpEvent } from '../protocol/index.js'

/** @deprecated legacy local relay uplink envelope */
type LegacyUpEnvelope = {
  dir: 'up'
  sessionId: string
  events?: UpEvent[]
  event?: UpEvent
}
import {
  attachUpgradeToHttpServers,
  createSharedWebSocketServer,
  listenHttpAndHttps,
} from './dualListen.js'
import { EventLogCache, resolveEventLogCacheOptions } from './eventLogCache.js'
import { extractNativeHttpCalls } from './nativeHttp.js'
import { SessionStore } from './sessionStore.js'
import { loadRelayTlsOptions } from './tlsCert.js'

export interface RelayOptions {
  host: string
  port: number
  token: string
  logDir?: string
  logRetentionDays?: number
  tls?: boolean
  tlsCert?: string
  tlsKey?: string
}

function readJson<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T)
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

export function startRelay(options: RelayOptions): void {
  const logOpts = resolveEventLogCacheOptions({
    logDir: options.logDir,
    retentionDays: options.logRetentionDays,
  })
  const eventLog = logOpts ? new EventLogCache(logOpts) : undefined
  eventLog?.pruneExpired()
  const store = new SessionStore(eventLog)
  const __dirname = dirname(fileURLToPath(import.meta.url))
  const dashboardPath = join(__dirname, 'relay', 'dashboard.html')
  let dashboardHtml = ''
  try {
    dashboardHtml = readFileSync(dashboardPath, 'utf8')
  } catch {
    dashboardHtml = '<html><body>dashboard.html missing — run npm run build</body></html>'
  }

  const onRequest = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`)

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(dashboardHtml)
      return
    }

    if (url.pathname === '/health') {
      sendJson(res, 200, { ok: true })
      return
    }

    if (!authorizeApi(req, url, options.token)) {
      sendJson(res, 401, { error: 'unauthorized' })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/sessions') {
      sendJson(res, 200, {
        sessions: store.list().map(s => ({
          sessionId: s.sessionId,
          connected: s.connected,
          lastSeen: s.lastSeen,
          eventCount: s.events.length,
        })),
      })
      return
    }

    const eventsMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/events$/)
    if (req.method === 'GET' && eventsMatch) {
      const sessionId = decodeURIComponent(eventsMatch[1]!)
      const since = url.searchParams.has('since') ? Number(url.searchParams.get('since')) : undefined
      const limit = Number(url.searchParams.get('limit') ?? 200)
      const types = url.searchParams.get('types')?.split(',').filter(Boolean)
      sendJson(res, 200, { events: store.queryEvents(sessionId, since, limit, types) })
      return
    }

    const netMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/network$/)
    if (req.method === 'GET' && netMatch) {
      const sessionId = decodeURIComponent(netMatch[1]!)
      const failedOnly = url.searchParams.get('failedOnly') === 'true'
      const events = store.queryEvents(sessionId, undefined, 500, ['console', 'network'])
      const calls = extractNativeHttpCalls(events, { failedOnly })
      sendJson(res, 200, { calls })
      return
    }

    const cmdMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/commands$/)
    if (req.method === 'POST' && cmdMatch) {
      const sessionId = decodeURIComponent(cmdMatch[1]!)
      try {
        const body = await readJson<{
          kind: string
          source?: string
          url?: string
          selector?: string
          index?: number
          timeoutMs?: number
        }>(req)
        const command = buildCommand(body)
        const result = await store.sendCommand(sessionId, command, body.timeoutMs)
        sendJson(res, 200, result)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        const status = msg.includes('not connected') ? 503 : msg.includes('timeout') ? 504 : 400
        sendJson(res, status, { error: msg })
      }
      return
    }

    sendJson(res, 404, { error: 'not found' })
  }

  const server = createServer((req, res) => {
    void onRequest(req, res)
  })
  const tls = loadRelayTlsOptions({
    enabled: options.tls !== false,
    cert: options.tlsCert,
    key: options.tlsKey,
  })
  const httpsServer = tls
    ? createHttpsServer(tls, (req, res) => {
        void onRequest(req, res)
      })
    : null

  const wss = createSharedWebSocketServer()

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/ws', `http://${req.headers.host}`)
    const sessionId = url.searchParams.get('sessionId')
    const token = url.searchParams.get('token')
    if (!sessionId || token !== options.token) {
      ws.close(4001, 'unauthorized')
      return
    }
    store.setConnected(sessionId, true, ws)
    ws.on('message', data => {
      try {
        const msg = JSON.parse(String(data)) as LegacyUpEnvelope
        if (msg.dir !== 'up' || msg.sessionId !== sessionId) return
        const events = msg.events ?? (msg.event ? [msg.event] : [])
        store.appendEvents(sessionId, events as UpEvent[])
      } catch {
        // ignore
      }
    })
    ws.on('close', () => store.setConnected(sessionId, false))
  })

  const onUpgrade = (req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/ws', `http://${req.headers.host}`)
    if (url.pathname !== '/ws') {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, client => {
      wss.emit('connection', client, req)
    })
  }

  attachUpgradeToHttpServers(httpsServer ? [server, httpsServer] : [server], onUpgrade)

  const onListening = () => {
    console.log(`eruda-ai relay http://127.0.0.1:${options.port} (ws path /ws)`)
    if (httpsServer) {
      console.log(`eruda-ai relay https://<lan-ip>:${options.port} (wss path /ws)`)
    }
    console.log(`token: ${options.token}`)
    if (eventLog) {
      console.log(`event log: ${eventLog.logDir} (retention ${logOpts!.retentionDays}d)`)
    }
  }

  if (httpsServer) {
    listenHttpAndHttps(server, httpsServer, options.port, options.host, onListening)
  } else {
    server.listen(options.port, options.host, onListening)
  }
}

function authorizeApi(req: IncomingMessage, url: URL, token: string): boolean {
  const header = req.headers['x-eruda-ai-token'] ?? url.searchParams.get('token')
  return header === token
}

function buildCommand(body: {
  kind: string
  source?: string
  url?: string
  selector?: string
  index?: number
}): DownCommand {
  const commandId = randomUUID()
  if (body.kind === 'eval') {
    return { commandId, kind: 'eval', source: body.source ?? '' }
  }
  if (body.kind === 'inspect') {
    return {
      commandId,
      kind: 'inspect',
      selector: body.selector ?? '',
      index: body.index ?? 0,
    }
  }
  if (body.kind === 'reload') {
    return { commandId, kind: 'reload' }
  }
  if (body.kind === 'navigate') {
    return { commandId, kind: 'navigate', url: body.url ?? '/' }
  }
  throw new Error('unknown command kind')
}
