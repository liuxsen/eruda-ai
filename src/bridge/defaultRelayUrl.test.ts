import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveDefaultRelayWsUrl } from './defaultRelayUrl.js'

describe('resolveDefaultRelayWsUrl', () => {
  it('uses explicit hostname', () => {
    assert.equal(resolveDefaultRelayWsUrl('192.168.1.8'), 'ws://192.168.1.8:9240/ws')
  })

  it('falls back to loopback when hostname empty', () => {
    assert.equal(resolveDefaultRelayWsUrl(''), 'ws://127.0.0.1:9240/ws')
  })

  it('uses wss on https pages', () => {
    assert.equal(
      resolveDefaultRelayWsUrl('192.168.1.8', 'https:'),
      'wss://192.168.1.8:9240/ws',
    )
  })

  it('rejects public page hostnames', () => {
    assert.equal(resolveDefaultRelayWsUrl('indonesia-app-pc.test.weicai.com.cn'), null)
  })
})
