import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseRelayTarget } from './parseRelayTarget.js'

describe('parseRelayTarget', () => {
  it('parses host:port to ws URL', () => {
    const r = parseRelayTarget('192.168.1.2:3080', { pageProtocol: 'http:' })!
    assert.equal(r.relayUrl, 'ws://192.168.1.2:3080/eruda-mcp/ws')
  })

  it('keeps wss with team path', () => {
    const r = parseRelayTarget('wss://test.example.com/eruda-mcp/ws', { pageProtocol: 'https:' })!
    assert.equal(r.relayUrl, 'wss://test.example.com/eruda-mcp/ws')
  })

  it('maps http URL to wss ws path', () => {
    const r = parseRelayTarget('https://10.0.0.8:3080/eruda-mcp', { pageProtocol: 'https:' })!
    assert.equal(r.relayUrl, 'wss://10.0.0.8:3080/eruda-mcp/ws')
  })

  it('accepts ws URL', () => {
    const r = parseRelayTarget('ws://relay.internal/eruda-mcp/ws', { pageProtocol: 'http:' })!
    assert.equal(r!.relayUrl, 'ws://relay.internal/eruda-mcp/ws')
  })
})