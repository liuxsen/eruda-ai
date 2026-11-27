import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { BRIDGE_MAX_RECONNECT_ATTEMPTS } from './client.js'

describe('BRIDGE_MAX_RECONNECT_ATTEMPTS', () => {
  it('caps auto-reconnect at 3 retries', () => {
    assert.equal(BRIDGE_MAX_RECONNECT_ATTEMPTS, 3)
  })
})