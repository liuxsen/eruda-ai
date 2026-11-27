import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { relaySpawnMode } from './ensureRelay.js'

describe('relaySpawnMode', () => {
  it('defaults to server', () => {
    const prev = process.env.ERUDA_AI_RELAY_SPAWN
    delete process.env.ERUDA_AI_RELAY_SPAWN
    assert.equal(relaySpawnMode(), 'server')
    if (prev === undefined) delete process.env.ERUDA_AI_RELAY_SPAWN
    else process.env.ERUDA_AI_RELAY_SPAWN = prev
  })

  it('maps eruda-server alias to server', () => {
    const prev = process.env.ERUDA_AI_RELAY_SPAWN
    process.env.ERUDA_AI_RELAY_SPAWN = 'eruda-server'
    assert.equal(relaySpawnMode(), 'server')
    if (prev === undefined) delete process.env.ERUDA_AI_RELAY_SPAWN
    else process.env.ERUDA_AI_RELAY_SPAWN = prev
  })

  it('honors off', () => {
    const prev = process.env.ERUDA_AI_RELAY_SPAWN
    process.env.ERUDA_AI_RELAY_SPAWN = 'off'
    assert.equal(relaySpawnMode(), 'off')
    if (prev === undefined) delete process.env.ERUDA_AI_RELAY_SPAWN
    else process.env.ERUDA_AI_RELAY_SPAWN = prev
  })
})