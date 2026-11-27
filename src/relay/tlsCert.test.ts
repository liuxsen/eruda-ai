import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { certCoversIps, certIssuedByMkcert, collectLanIpv4 } from './tlsCert.js'

describe('collectLanIpv4', () => {
  it('always includes loopback', () => {
    assert.ok(collectLanIpv4().includes('127.0.0.1'))
  })
})

describe('certCoversIps', () => {
  it('returns false for garbage pem', () => {
    assert.equal(certCoversIps('not-a-cert', ['127.0.0.1']), false)
  })
})

describe('certIssuedByMkcert', () => {
  it('returns false for garbage pem', () => {
    assert.equal(certIssuedByMkcert('not-a-cert'), false)
  })
})
