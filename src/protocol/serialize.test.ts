import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { redactHeaders, serializeArgs } from './serialize.js'

describe('serialize', () => {
  it('redacts sensitive headers', () => {
    const out = redactHeaders({ Cookie: 'a', Accept: 'json' })
    assert.equal(out.Cookie, '[redacted]')
    assert.equal(out.Accept, 'json')
  })

  it('serializes args', () => {
    const out = serializeArgs([{ x: 1 }, 'ok'])
    assert.deepEqual(out[0], { x: 1 })
    assert.equal(out[1], 'ok')
  })
})
