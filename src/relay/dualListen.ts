import type { Server as HttpServer, IncomingMessage } from 'node:http'
import type { Server as HttpsServer } from 'node:https'
import type { Duplex } from 'node:stream'
import { createServer as createNetServer, type AddressInfo, type Server as NetServer } from 'node:net'
import { WebSocketServer } from 'ws'
import { isTlsClientHello } from './tlsPeek.js'

export function attachUpgradeToHttpServers(
  servers: Array<HttpServer | HttpsServer>,
  onUpgrade: (req: IncomingMessage, socket: Duplex, head: Buffer) => void,
): void {
  for (const server of servers) {
    server.on('upgrade', onUpgrade)
  }
}

export function createSharedWebSocketServer(): WebSocketServer {
  return new WebSocketServer({ noServer: true })
}

/** One TCP port: TLS ClientHello → HTTPS, otherwise HTTP. */
export function listenHttpAndHttps(
  httpServer: HttpServer,
  httpsServer: HttpsServer,
  port: number,
  host: string,
  onListening: (addr: AddressInfo | string | null) => void,
): NetServer {
  const mux = createNetServer(socket => {
    socket.once('error', () => socket.destroy())
    socket.once('data', first => {
      socket.pause()
      socket.unshift(first)
      const target = isTlsClientHello(first) ? httpsServer : httpServer
      target.emit('connection', socket)
      process.nextTick(() => socket.resume())
    })
  })
  mux.listen(port, host, () => onListening(mux.address()))
  return mux
}
