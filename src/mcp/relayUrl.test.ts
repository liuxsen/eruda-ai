import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveRelayRequestUrl } from './relayUrl.js'

describe('resolveRelayRequestUrl', () => {
  it('keeps subpath when route is absolute', () => {
    const url = resolveRelayRequestUrl(
      'https://test.example.com/eruda-mcp',
      '/api/sessions',
    )
    assert.equal(url.href, 'https://test.example.com/eruda-mcp/api/sessions')
  })

  it('works for origin-root relay (port only)', () => {
    const url = resolveRelayRequestUrl('http://127.0.0.1:3080', '/api/sessions')
    assert.equal(url.href, 'http://127.0.0.1:3080/api/sessions')
  })

  it('preserves query on route', () => {
    const url = resolveRelayRequestUrl(
      'https://test.example.com/eruda-mcp/',
      '/api/sessions/x/events?limit=10',
    )
    assert.equal(url.pathname, '/eruda-mcp/api/sessions/x/events')
    assert.equal(url.search, '?limit=10')
  })

  it('joins health under subpath', () => {
    const url = resolveRelayRequestUrl(
      'https://indonesia-app-pc.test.weicai.com.cn/eruda-mcp',
      '/health',
    )
    assert.equal(url.href, 'https://indonesia-app-pc.test.weicai.com.cn/eruda-mcp/health')
  })
})