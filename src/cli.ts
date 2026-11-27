import { startMcp } from './mcp/server.js'

const argv = process.argv.slice(2)

async function main(): Promise<void> {
  const cmd = argv[0]
  const sub = argv[1]

  if (cmd === 'relay') {
    process.stderr.write(`eruda-ai no longer ships a relay — use @eruda-mcp/eruda-server instead.

  npx @eruda-mcp/eruda-server start --port 3080
  npx @eruda-mcp/eruda-server mcp

Local MCP auto-start: ERUDA_AI_RELAY_SPAWN=server (default) spawns eruda-server when ERUDA_AI_RELAY_URL is down.
`)
    process.exit(1)
  }

  if (cmd === 'mcp') {
    await startMcp()
    return
  }

  console.log(`eruda-ai — mobile debug bridge (H5 → eruda-server → Cursor MCP)

Usage:
  eruda-ai mcp

Environment (mcp):
  ERUDA_AI_RELAY_URL  default http://127.0.0.1:3080
  ERUDA_AI_RELAY_TOKEN  default dev (eruda-server team token when applicable)
  ERUDA_AI_RELAY_SPAWN  server | off (default server)
                        server = auto-start eruda-server; off = remote relay already running
  ERUDA_AI_RELAY_SERVER_CLI  optional path to eruda-server dist/cli.js

Relay process (run separately or let mcp spawn it):
  npx @eruda-mcp/eruda-server start --port 3080
`)
  process.exit(cmd ? 1 : 0)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})