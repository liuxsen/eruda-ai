import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MAX_SELECTOR_LENGTH,
  normalizeMatchIndex,
  normalizeSelector,
} from './inspectSelector.js'

describe('normalizeSelector', () => {
  it('trims and accepts', () => {
    assert.equal(normalizeSelector('  .btn  '), '.btn')
  })

  it('rejects empty', () => {
    assert.throws(() => normalizeSelector('  '), /selector required/)
  })

  it('rejects too long', () => {
    assert.throws(() => normalizeSelector('x'.repeat(MAX_SELECTOR_LENGTH + 1)), /exceeds/)
  })
})

describe('normalizeMatchIndex', () => {
  it('accepts in range', () => {
    assert.equal(normalizeMatchIndex(1, 3), 1)
  })

  it('rejects out of range', () => {
    assert.throws(() => normalizeMatchIndex(3, 2), /out of range/)
  })
})
