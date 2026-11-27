import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { normalizeRelayWsUrl, relayWsBasesMatch } from './relayWs.js'

describe('relayWsBasesMatch', () => {
  it('matches equivalent host paths', () => {
    assert.equal(
      relayWsBasesMatch('192.168.1.2:3080', 'ws://192.168.1.2:3080/eruda-mcp/ws'),
      true,
    )
  })

  it('rejects different hosts', () => {
    assert.equal(
      relayWsBasesMatch(
        normalizeRelayWsUrl('ws://10.0.0.1:3080/eruda-mcp/ws'),
        normalizeRelayWsUrl('ws://10.0.0.2:3080/eruda-mcp/ws'),
      ),
      false,
    )
  })
})