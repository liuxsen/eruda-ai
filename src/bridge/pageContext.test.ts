import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { stampPageUrl } from './pageContext.js'

describe('stampPageUrl', () => {
  it('adds pageUrl to console events', () => {
    const global = globalThis as typeof globalThis & { window?: { location: { href: string } } }
  const prev = global.window
  global.window = { location: { href: 'https://h5.test/audit/login' } }
  try {
    const stamped = stampPageUrl({
      type: 'console',
      level: 'log',
      args: ['hi'],
      ts: 1,
    })
    assert.equal(stamped.type, 'console')
    if (stamped.type !== 'console') return
    assert.equal(stamped.pageUrl, 'https://h5.test/audit/login')
  } finally {
    global.window = prev
  }
  })
})