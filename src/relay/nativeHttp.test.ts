import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { UpConsole, UpEvent } from '../protocol/index.js'
import { extractNativeHttpCalls, isFailedNativeHttpCall } from './nativeHttp.js'

function consoleLine(label: string, payload: unknown, ts: number): UpConsole {
  return { type: 'console', level: 'log', args: [label, payload], ts }
}

describe('extractNativeHttpCalls', () => {
  it('pairs input/output console lines into native-http calls', () => {
    const events: UpEvent[] = [
      {
        type: 'console',
        level: 'log',
        args: ['%c[Native-HTTP] /user/info', 'color: gray'],
        ts: 100,
      },
      consoleLine('input', { params: { a: 1 }, body: 'enc' }, 110),
      consoleLine('output', { code: 0, success: true, data: {} }, 120),
    ]
    const calls = extractNativeHttpCalls(events)
    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.path, '/user/info')
    assert.equal(calls[0]?.kind, 'native-http')
  })

  it('pairs multiple calls with group headers and interleaved noise', () => {
    const noise = (ts: number): UpConsole => ({
      type: 'console',
      level: 'log',
      args: ['[BTF-Bridge]', { x: 1 }],
      ts,
    })
    const events: UpEvent[] = [
      {
        type: 'console',
        level: 'log',
        args: ['%c[Native-HTTP]%c /v1/guide/config', 'a', 'b'],
        ts: 10,
      },
      consoleLine('input', { params: { a: 1 }, body: 'b1', wire: 'w1' }, 11),
      noise(12),
      noise(13),
      consoleLine('output', { code: 0, success: true }, 14),
      {
        type: 'console',
        level: 'log',
        args: ['%c[Native-HTTP]%c /v1/contract/link', 'a', 'b'],
        ts: 20,
      },
      consoleLine('input', { params: { b: 2 }, body: 'b2', wire: 'w2' }, 21),
      consoleLine('output', { code: 0, success: true }, 22),
    ]
    const calls = extractNativeHttpCalls(events)
    assert.equal(calls.length, 2)
    assert.equal(calls[0]?.path, '/v1/guide/config')
    assert.equal(calls[1]?.path, '/v1/contract/link')
  })

  it('filters failedOnly by business code', () => {
    const events: UpEvent[] = [
      consoleLine('input', { params: {}, body: 'x' }, 1),
      consoleLine('output', { code: 5001, success: false }, 2),
      consoleLine('input', { params: {}, body: 'y' }, 3),
      consoleLine('output', { code: 0, success: true }, 4),
    ]
    const all = extractNativeHttpCalls(events)
    assert.equal(all.length, 2)
    const failed = extractNativeHttpCalls(events, { failedOnly: true })
    assert.equal(failed.length, 1)
    assert.equal(isFailedNativeHttpCall(failed[0]!), true)
  })
})