import { startRelay } from './relay/server.js'
import { startMcp } from './mcp/server.js'

const argv = process.argv.slice(2)

async function main(): Promise<void> {
  const cmd = argv[0]
  const sub = argv[1]

  if (cmd === 'relay' && sub === 'start') {
    const port = Number(getArg('--port') ?? '9240')
    const host = getArg('--host') ?? '0.0.0.0'
    const token = getArg('--token') ?? process.env.ERUDA_AI_RELAY_TOKEN ?? 'dev'
    const logDir = getArg('--log-dir') ?? process.env.ERUDA_AI_LOG_DIR
    const logRetentionDays = getArg('--log-retention-days')
      ? Number(getArg('--log-retention-days'))
      : process.env.ERUDA_AI_LOG_RETENTION_DAYS
        ? Number(process.env.ERUDA_AI_LOG_RETENTION_DAYS)
        : undefined
    const tls = !hasFlag('--no-tls')
    const tlsCert = getArg('--tls-cert')
    const tlsKey = getArg('--tls-key')
    startRelay({ host, port, token, logDir, logRetentionDays, tls, tlsCert, tlsKey })
    return
  }

  if (cmd === 'mcp') {
    await startMcp()
    return
  }

  console.log(`eruda-ai — mobile debug bridge

Usage:
  eruda-ai relay start [--port 9240] [--host 0.0.0.0] [--token <secret>]
                        [--log-dir <path>] [--log-retention-days <n>]
                        [--tls-cert <pem>] [--tls-key <pem>] [--no-tls]
  eruda-ai mcp

Environment (mcp):
  ERUDA_AI_RELAY_URL  default http://127.0.0.1:9240
  ERUDA_AI_RELAY_TOKEN  default dev (must match relay)

Environment (relay log cache):
  ERUDA_AI_LOG_DIR  default ~/.eruda-ai/logs
  ERUDA_AI_LOG_RETENTION_DAYS  default 7 (prune older day dirs on start)
  ERUDA_AI_LOG_DISABLE  set 1 to turn off file logging

TLS (HTTPS H5 / wss):
  default  same port as HTTP; auto self-signed cert in ~/.eruda-ai/tls
  --tls-cert / --tls-key  use mkcert (or other) PEM files
  --no-tls  HTTP + ws only
`)
  process.exit(cmd ? 1 : 0)
}

function getArg(flag: string): string | undefined {
  const i = argv.indexOf(flag)
  if (i === -1) return undefined
  return argv[i + 1]
}

function hasFlag(flag: string): boolean {
  return argv.includes(flag)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
