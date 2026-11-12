import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { EventLogCache, formatLocalDay, mergeEventsByTs } from './eventLogCache.js'
import type { UpConsole } from '../protocol/index.js'

describe('EventLogCache', () => {
  let dir: string

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('appends and reads events by session', () => {
    dir = mkdtempSync(join(tmpdir(), 'eruda-log-'))
    const cache = new EventLogCache({ logDir: dir, retentionDays: 7 })
    const ts = Date.now()
    const e: UpConsole = { type: 'console', level: 'info', args: ['hi'], ts }
    cache.append('demo', e)
    const events = cache.queryEvents('demo')
    assert.equal(events.length, 1)
    assert.deepEqual(events[0], e)
    assert.equal(formatLocalDay(ts), formatLocalDay(Date.now()))
  })

  it('prunes day directories outside retention', () => {
    dir = mkdtempSync(join(tmpdir(), 'eruda-log-'))
    const cache = new EventLogCache({ logDir: dir, retentionDays: 1 })
    const oldDay = join(dir, '2000-01-01')
    mkdirSync(oldDay, { recursive: true })
    writeFileSync(join(oldDay, 'a.jsonl'), '\n')
    cache.pruneExpired()
    assert.equal(existsSync(oldDay), false)
  })

  it('mergeEventsByTs dedupes identical events', () => {
    const e: UpConsole = { type: 'console', level: 'log', args: [1], ts: 1 }
    const merged = mergeEventsByTs([e], [e])
    assert.equal(merged.length, 1)
  })
})
