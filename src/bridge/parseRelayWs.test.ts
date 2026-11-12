import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { formatRelayWsUrl, parseRelayWsUrl } from './parseRelayWs.js'

describe('parseRelayWsUrl', () => {
  it('parses full ws url', () => {
    const parsed = parseRelayWsUrl('ws://127.0.0.1:9240/ws?sessionId=demo&token=dev')
    assert.deepEqual(parsed, {
      relayUrl: 'ws://127.0.0.1:9240/ws',
      sessionId: 'demo',
      token: 'dev',
    })
  })

  it('parses wss url', () => {
    const parsed = parseRelayWsUrl('wss://192.168.1.2:9240/ws?sessionId=demo&token=dev')
    assert.deepEqual(parsed, {
      relayUrl: 'wss://192.168.1.2:9240/ws',
      sessionId: 'demo',
      token: 'dev',
    })
  })

  it('round-trips with formatRelayWsUrl', () => {
    const cfg = {
      relayUrl: 'ws://127.0.0.1:9240/ws',
      sessionId: 'demo',
      token: 'dev',
    }
    const url = formatRelayWsUrl(cfg)
    assert.deepEqual(parseRelayWsUrl(url), cfg)
  })
})
