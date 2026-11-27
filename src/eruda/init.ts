import eruda, { type InitDefaults } from 'eruda'
import { ensurePageInstrument } from '../bridge/instrument.js'
import {
  autoConnectMcp,
  registerMcpPanel,
  setMcpPanelDefaults,
  shouldAutoConnectMcp,
} from './mcpPanel.js'

export interface ErudaAiInitOptions {
  bridge?: {
    relayUrl?: string
    sessionId?: string
    token?: string
    clientVersion?: string
    /** Dev relay port when `relayUrl` omitted (default 3080 on page :3000). */
    relayPort?: number
    /** Relay HTTP base path (default `/eruda-mcp`). */
    relayBasePath?: string
    /** Auto-connect HTTP bridge on init (default true; also respects MCP panel local switch). */
    autoConnect?: boolean
  }
  /** Passed to eruda when no eruda-specific options needed */
  tool?: string[]
  autoScale?: boolean
  /** Eruda panel height; {@link ERUDA_AI_DEFAULT_DISPLAY_SIZE} → `75vh` (overrides Eruda `%` inline height). */
  defaults?: InitDefaults
}

/** Default Eruda devtools panel height (maps to `75vh`). */
export const ERUDA_AI_DEFAULT_DISPLAY_SIZE = 75

/** Original eruda.init — must not call via patched export (would recurse). */
const erudaInit = eruda.init.bind(eruda)

type ErudaInitArg = Parameters<typeof erudaInit>[0]

export type ErudaAi = Omit<import('eruda').Eruda, 'init'> & {
  init: typeof initErudaAi
}

export function initErudaAi(options?: ErudaAiInitOptions | string): void {
  if (typeof options === 'string') {
    ;(erudaInit as (arg?: ErudaInitArg | string) => void)(options)
    return
  }

  const { bridge, ...erudaOpts } = options ?? {}
  const displaySize =
    erudaOpts.defaults?.displaySize ?? ERUDA_AI_DEFAULT_DISPLAY_SIZE

  erudaInit({
    ...erudaOpts,
    tool: erudaOpts.tool,
    defaults: {
      ...erudaOpts.defaults,
      displaySize,
    },
  } as Parameters<typeof eruda.init>[0])

  eruda.util.evalCss(`
    .eruda-container .dev-tools,
    .eruda-container ._dev-tools {
      height: ${displaySize}vh !important;
      max-height: ${displaySize}vh;
    }
  `)

  // Same console stream Eruda Console shows → relay WebSocket when MCP is connected.
  ensurePageInstrument()

  if (bridge) {
    setMcpPanelDefaults({ ...bridge })
  }
  if (bridge?.autoConnect !== false && shouldAutoConnectMcp()) {
    autoConnectMcp()
  }
  registerMcpPanel(eruda)
}

const erudaAi: ErudaAi = Object.assign(eruda, { init: initErudaAi })
export default erudaAi
