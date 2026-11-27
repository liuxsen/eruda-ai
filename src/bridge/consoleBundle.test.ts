import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { finalizeConsoleBundle, noteHeldFrontLog, type GroupCapture } from './consoleBundle.js'

describe('finalizeConsoleBundle', () => {
  it('builds native-http bundle with input/output and held FrontLog', () => {
    const queue: Parameters<typeof finalizeConsoleBundle>[2] = []
    noteHeldFrontLog(
      queue,
      'debug',
      ['[FrontLog]', '/v1/front/log/print', { entry: { a: 1 } }],
      40,
    )
    const frame: GroupCapture = {
      collapsed: true,
      titleArgs: ['%c[Native-HTTP]%c /v1/front/log/print', 'a', 'b'],
      title: '[Native-HTTP] /v1/front/log/print',
      depth: 0,
      startTs: 100,
      lines: [
        { level: 'log', args: ['input', { params: {}, body: 'x' }], ts: 110 },
        { level: 'log', args: ['output', { code: 0, success: true }], ts: 120 },
      ],
    }
    const bundle = finalizeConsoleBundle(frame, 130, queue)
    assert.equal(bundle.type, 'consoleBundle')
    assert.equal(bundle.bundleKind, 'native-http')
    assert.equal(bundle.path, '/v1/front/log/print')
    assert.equal(bundle.related?.length, 1)
    assert.deepEqual(bundle.input, { params: {}, body: 'x' })
    assert.equal(queue.length, 0)
  })
})