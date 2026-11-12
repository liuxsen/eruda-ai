import eruda from 'eruda'
import { registerMcpPanel, resolveMcpBridgeConfig, setMcpPanelDefaults } from './mcpPanel.js'

export interface ErudaAiInitOptions {
  bridge?: {
    relayUrl?: string
    sessionId?: string
    token?: string
    clientVersion?: string
  }
  /** Passed to eruda when no eruda-specific options needed */
  tool?: string[]
  autoScale?: boolean
  defaults?: Record<string, unknown>
}

/** Original eruda.init — must not call via patched export (would recurse). */
const erudaInit = eruda.init.bind(eruda)

type ErudaInitArg = Parameters<typeof erudaInit>[0]

export function initErudaAi(options?: ErudaAiInitOptions | string): void {
  if (typeof options === 'string') {
    ;(erudaInit as (arg?: ErudaInitArg | string) => void)(options)
    return
  }

  const { bridge, ...erudaOpts } = options ?? {}

  erudaInit({
    ...erudaOpts,
    tool: erudaOpts.tool,
  } as Parameters<typeof eruda.init>[0])

  setMcpPanelDefaults(resolveMcpBridgeConfig(bridge))
  registerMcpPanel(eruda)
}

export default Object.assign(eruda, { init: initErudaAi })
