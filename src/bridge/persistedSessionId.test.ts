import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSessionId, getOrCreatePersistedSessionId, SESSION_ID_STORAGE_KEY } from './persistedSessionId.js'

describe('createSessionId', () => {
  it('uses h5- prefix', () => {
    assert.match(createSessionId(), /^h5-[a-z0-9]+$/i)
  })
})

describe('getOrCreatePersistedSessionId', () => {
  it('returns explicit and would persist in browser', () => {
    assert.equal(getOrCreatePersistedSessionId('h5-deadbeef01'), 'h5-deadbeef01')
  })

  it('storage key is stable', () => {
    assert.equal(SESSION_ID_STORAGE_KEY, 'eruda-ai.sessionId')
  })
})
