import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isTlsClientHello } from './tlsPeek.js'

describe('isTlsClientHello', () => {
  it('detects TLS handshake byte', () => {
    assert.equal(isTlsClientHello(Buffer.from([0x16, 0x03, 0x01])), true)
  })

  it('treats HTTP as non-TLS', () => {
    assert.equal(isTlsClientHello(Buffer.from('GET / HTTP/1.1\r\n')), false)
  })
})
