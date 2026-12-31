import { it, expect, describe } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Library } from '../src/main/library'
import { buildStints, lapRows, stintTrends, stintsCompatible } from '../src/telemetry/stints'

type Catalog = Awaited<ReturnType<Library['discover']>>
let cached: Promise<Catalog> | undefined
async function catalog() {
  cached ??= (async () => {
    const local = await mkdtemp(join(tmpdir(), 'viewer-stints-'))
    try {
      const data = await new Library(local).discover(resolve('tests/fixtures/stints'))
      // Model production laps explicitly. Unmodified synthetic fixtures are covered separately.
      return { ...data, runs: data.runs.map(r => ({ ...r, synthetic: false })) }
    } finally {
      await rm(local, { recursive: true, force: true })
    }
  })()
  return cached
}

describe('lap history and stints', () => {
  it('groups completed runs by session, orders them by timestamp and keeps incomplete attempts separate', async () => {
    const data = await catalog()
    expect(data.runs).toHaveLength(7)
    expect(data.incomplete).toEqual([
      { file: 'incomplete.csv', reason: 'Unsupported, incomplete or mismatched export.', saved: expect.any(Number) }
    ])
    expect(data.notices.join()).toContain('incomplete.csv')
    const stints = buildStints(data.runs)
    expect(stints.map((s) => s.session)).toEqual(['session-logger', 'session-c', 'session-b', 'session-a'])
    const a = stints.find((s) => s.session === 'session-a')!
    expect(lapRows(a).map((r) => [r.lap, r.file, r.duration, r.status])).toEqual([
      [1, 'stint-a-1.csv', 12, 'Complete'],
      [2, 'stint-a-2.csv', 11.5, 'Complete'],
      [3, 'stint-a-3.csv', 11.8, 'Complete']
    ])
    expect(lapRows(a).every((row) => data.runs.some((run) => run.id === row.id))).toBe(true)
    expect(a.comparable).toBe(true)
    // Runs without session metadata fall back to a shared track/car group.
    const anonymous = buildStints(data.runs.map((r) => ({ ...r, session: null })))
    expect(anonymous.length).toBe(3)
    expect(anonymous.find((s) => s.runs.length === 5)?.runs).toHaveLength(5)
  })

  it('compares only compatible stints using the #2 compatibility fields', async () => {
    const stints = buildStints((await catalog()).runs)
    const a = stints.find((s) => s.session === 'session-a')!
    const b = stints.find((s) => s.session === 'session-b')!
    const c = stints.find((s) => s.session === 'session-c')!
    const logger = stints.find((s) => s.session === 'session-logger')!
    expect(stintsCompatible(a, b)).toBe(true)
    expect(stintsCompatible(b, a)).toBe(true)
    expect(stintsCompatible(a, c)).toBe(false)
    expect(stintsCompatible(a, logger)).toBe(false)
    for (const change of [{ layout: 'other' }, { version: '2' }, { direction: 'reverse' }, { car: 'other' }, { timing: 'other' }, { length: 99 }]) {
      const changed = { ...b, runs: b.runs.map((r) => ({ ...r, ...change })), ...change }
      expect(stintsCompatible(a, changed)).toBe(false)
    }
    const unverified = { ...b, comparable: false }
    expect(stintsCompatible(a, unverified)).toBe(false)
  })

  it('shows lap-time trends and marks missing optional channels as unavailable', async () => {
    const stints = buildStints((await catalog()).runs)
    const a = stints.find((s) => s.session === 'session-a')!
    const logger = stints.find((s) => s.session === 'session-logger')!
    const trends = stintTrends(a)
    expect(trends.map((t) => [t.metric, t.unit])).toEqual([
      ['lap_time', 's'], ['tire_temp', '°C'], ['brake_temp', '°C'], ['suspension_load', 'N']
    ])
    expect(trends[0]).toMatchObject({ available: true, summary: 'Recorded lap or run time' })
    expect(trends[0].points.map((p) => [p.label, p.value])).toEqual([['Lap 1', 12], ['Lap 2', 11.5], ['Lap 3', 11.8]])
    for (const trend of trends.slice(1)) {
      expect(trend.available).toBe(false)
      expect(trend.summary).toBe('Mean of logged samples in the lap')
      expect(trend.points.map((p) => p.value)).toEqual([null, null, null])
    }
    const logged = stintTrends(logger)
    expect(logged.slice(1).map((t) => [t.metric, t.available, t.unit, t.points[0].value])).toEqual([
      ['tire_temp', true, '°C', 80],
      ['brake_temp', true, '°C', 400],
      ['suspension_load', true, 'N', 2500]
    ])
  })
})
