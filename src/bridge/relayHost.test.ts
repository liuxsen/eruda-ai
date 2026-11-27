import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  hostPortToRelayUrl,
  isRelayDevHost,
  normalizeRelayHostPort,
} from './relayHost.js'

describe('normalizeRelayHostPort', () => {
  it('accepts host:port', () => {
    assert.equal(normalizeRelayHostPort('192.168.1.2:9240'), '192.168.1.2:9240')
  })

  it('defaults port', () => {
    assert.equal(normalizeRelayHostPort('10.0.0.5'), '10.0.0.5:3080')
  })

  it('parses ws url', () => {
    assert.equal(normalizeRelayHostPort('ws://127.0.0.1:9240/ws'), '127.0.0.1:9240')
  })

  it('rejects invalid', () => {
    assert.equal(normalizeRelayHostPort('bad port'), null)
    assert.equal(normalizeRelayHostPort(''), null)
  })
})

describe('isRelayDevHost', () => {
  it('accepts loopback and private IPv4', () => {
    assert.equal(isRelayDevHost('127.0.0.1'), true)
    assert.equal(isRelayDevHost('10.205.96.234'), true)
    assert.equal(isRelayDevHost('192.168.0.2'), true)
  })

  it('rejects public dns names', () => {
    assert.equal(isRelayDevHost('indonesia-app-pc.test.weicai.com.cn'), false)
  })
})

describe('hostPortToRelayUrl', () => {
  it('builds ws relay path', () => {
    assert.equal(
      hostPortToRelayUrl('192.168.1.2:3080', 'http:'),
      'ws://192.168.1.2:3080/eruda-mcp/ws',
    )
  })

  it('builds wss for https pages', () => {
    assert.equal(
      hostPortToRelayUrl('192.168.1.2:3080', 'https:'),
      'wss://192.168.1.2:3080/eruda-mcp/ws',
    )
  })

  it('parses wss url into host:port', () => {
    assert.equal(normalizeRelayHostPort('wss://10.0.0.8:9240/ws'), '10.0.0.8:9240')
  })
})
