export {
  BridgeClient,
  BRIDGE_MAX_RECONNECT_ATTEMPTS,
  connectBridge,
  disconnectBridge,
  getActiveBridge,
  type BridgeConfig,
  type BridgeConnectionState,
  type ConnectBridgeOptions,
} from './client.js'
export { loadMcpAutoLink, saveMcpAutoLink, toggleMcpAutoLink, MCP_AUTO_LINK_KEY } from './mcpLinkPrefs.js'
export {
  DEFAULT_TEAM_RELAY_BASE_PATH,
  parseRelayTarget,
  type ParseRelayTargetOptions,
  type ParsedRelayTarget,
} from './parseRelayTarget.js'
export { resolveDefaultRelayWsUrl } from './defaultRelayUrl.js'
export {
  coerceLoopbackDevRelayBase,
  normalizeRelayWsUrl,
  relayWsBasesMatch,
  resolveRelayWsUrl,
} from './relayWs.js'
export { executeCommand } from './commandExecutor.js'
export { ensurePageInstrument, setBridgeEventSink } from './instrument.js'
export {
  hostPortToRelayUrl,
  isRelayDevHost,
  normalizeRelayHostPort,
} from './relayHost.js'
export {
  MAX_RELAY_HOST_HISTORY,
  RELAY_HOST_HISTORY_KEY,
  LAST_RELAY_HOST_KEY,
  addRelayHostHistory,
  clearRelayHostHistory,
  loadLastRelayHostPort,
  loadLastRelayTarget,
  loadRelayHostHistory,
  removeRelayHostHistory,
  saveLastRelayHostPort,
  saveLastRelayTarget,
  type RelayHostEntry,
} from './relayHistory.js'
export {
  createSessionId,
  getOrCreatePersistedSessionId,
  SESSION_ID_STORAGE_KEY,
} from './persistedSessionId.js'
