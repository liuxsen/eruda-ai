import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveDefaultRelayWsUrl } from './defaultRelayUrl.js'

describe('resolveDefaultRelayWsUrl', () => {
  it('uses explicit hostname with team ws path', () => {
    assert.equal(
      resolveDefaultRelayWsUrl('app.test.com', 'https:'),
      'wss://app.test.com/eruda-mcp/ws',
    )
  })

  it('uses relay port override', () => {
    assert.equal(
      resolveDefaultRelayWsUrl('192.168.1.8', 'http:', { relayPort: 3080 }),
      'ws://192.168.1.8:3080/eruda-mcp/ws',
    )
  })

  it('uses relay port on localhost dev (not Nuxt :3000)', () => {
    const prev = globalThis.location
    Object.defineProperty(globalThis, 'location', {
      value: {
        protocol: 'http:',
        hostname: 'localhost',
        port: '3000',
        href: 'http://localhost:3000/ssr/',
      },
      configurable: true,
    })
    try {
      assert.equal(
        resolveDefaultRelayWsUrl(undefined, 'http:', { relayPort: 3080 }),
        'ws://localhost:3080/eruda-mcp/ws',
      )
    } finally {
      Object.defineProperty(globalThis, 'location', { value: prev, configurable: true })
    }
  })

  it('uses wss on https pages', () => {
    assert.equal(
      resolveDefaultRelayWsUrl('192.168.1.8', 'https:'),
      'wss://192.168.1.8/eruda-mcp/ws',
    )
  })
})