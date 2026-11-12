import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_RELAY_HOST_HISTORY,
  RELAY_HOST_HISTORY_KEY,
  addRelayHostHistory,
  clearRelayHostHistory,
  loadRelayHostHistory,
  loadLastRelayHostPort,
  removeRelayHostHistory,
} from './relayHistory.js'

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage
  clearRelayHostHistory()
})

describe('relayHostHistory', () => {
  it('dedupes and caps at max', () => {
    for (let i = 0; i < MAX_RELAY_HOST_HISTORY + 5; i++) {
      addRelayHostHistory(`10.0.0.${i}:9240`)
    }
    assert.equal(loadRelayHostHistory().length, MAX_RELAY_HOST_HISTORY)
    addRelayHostHistory('10.0.0.1:9240')
    assert.equal(loadRelayHostHistory()[0]?.hostPort, '10.0.0.1:9240')
  })

  it('removes one and clears all', () => {
    addRelayHostHistory('192.168.1.1:9240')
    addRelayHostHistory('192.168.1.2:9240')
    removeRelayHostHistory('192.168.1.1:9240')
    assert.deepEqual(loadRelayHostHistory().map(e => e.hostPort), ['192.168.1.2:9240'])
    clearRelayHostHistory()
    assert.equal(store.has(RELAY_HOST_HISTORY_KEY), false)
  })

  it('persists last host', () => {
    addRelayHostHistory('172.16.0.8:9240')
    assert.equal(loadLastRelayHostPort(), '172.16.0.8:9240')
  })
})
