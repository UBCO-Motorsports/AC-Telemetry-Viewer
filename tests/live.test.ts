import { it, expect, describe } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LIVE_STALE_MS, liveFile, readLive } from '../src/telemetry/live'

async function setup() {
  const local = await mkdtemp(join(tmpdir(), 'viewer-live-'))
  const dir = join(local, 'UBCO Motorsports', 'Michigan Telemetry')
  await mkdir(dir, { recursive: true })
  const path = join(dir, 'direct-live.json')
  return { local, path, cleanup: () => rm(local, { recursive: true, force: true }) }
}

const sample = { speed: 88.5, gas: 0.42, brake: 0.13, utc_ns: 0 }
function snapshot(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    schema_version: 1, state: 'recording', utc_ns: Date.parse('2026-12-27T12:00:00Z') * 1e6,
    session_id: 'session-a', sample: { ...sample, utc_ns: Date.parse('2026-12-27T12:00:00Z') * 1e6 },
    ...overrides
  })
}
const NOW = Date.parse('2026-12-27T12:00:00Z')

describe('live telemetry reader', () => {
  it('reports disconnected for a missing local folder or snapshot', async () => {
    expect((await readLive(undefined)).state).toBe('disconnected')
    const ctx = await setup()
    try {
      expect(liveFile(ctx.local)).toBe(ctx.path)
      const reading = await readLive(ctx.local, NOW)
      expect(reading).toMatchObject({ state: 'disconnected', speed: null, throttle: null, brake: null })
    } finally {
      await ctx.cleanup()
    }
  })

  it('reads speed, throttle and brake without changing the snapshot', async () => {
    const ctx = await setup()
    try {
      const raw = snapshot()
      await writeFile(ctx.path, raw)
      const before = await stat(ctx.path)
      const reading = await readLive(ctx.local, NOW + 100)
      expect(reading).toMatchObject({
        state: 'live', recorderState: 'recording', session: 'session-a', speed: 88.5, throttle: 42, brake: 13, age: 100
      })
      expect(reading.timestamp).toBe(NOW)
      expect(await readFile(ctx.path, 'utf8')).toBe(raw)
      const after = await stat(ctx.path)
      expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs])
      const ready = await readLive(ctx.local, NOW)
      await writeFile(ctx.path, snapshot({ state: 'ready', session_id: null }))
      expect(await readLive(ctx.local, NOW)).toMatchObject({ state: 'live', recorderState: 'ready', session: null, speed: 88.5 })
      expect(ready.state).toBe('live')
    } finally {
      await ctx.cleanup()
    }
  })

  it('waits for a valid sample and rejects bad snapshot data', async () => {
    const ctx = await setup()
    try {
      await writeFile(ctx.path, snapshot({ state: 'waiting', sample: null, session_id: null }))
      expect(await readLive(ctx.local, NOW)).toMatchObject({ state: 'waiting', speed: null })
      await writeFile(ctx.path, snapshot({ sample: null }))
      expect((await readLive(ctx.local, NOW)).state).toBe('waiting')
      for (const bad of [{ ...sample, gas: 2 }, { ...sample, brake: -1 }, { ...sample, speed: -3 }, { speed: 10 }]) {
        await writeFile(ctx.path, snapshot({ sample: bad }))
        expect((await readLive(ctx.local, NOW)).state).toBe('waiting')
      }
      for (const raw of ['{', 'null', '[]', JSON.stringify({ schema_version: 2, state: 'recording', utc_ns: NOW * 1e6 }),
        JSON.stringify({ schema_version: 1, state: 'odd', utc_ns: NOW * 1e6 })]) {
        await writeFile(ctx.path, raw)
        expect((await readLive(ctx.local, NOW)).state).toBe('stale')
      }
      await writeFile(ctx.path, snapshot({ state: 'disconnected', sample: null }))
      expect((await readLive(ctx.local, NOW)).state).toBe('disconnected')
    } finally {
      await ctx.cleanup()
    }
  })

  it('marks stale captures and reconnects when a fresh session resumes', async () => {
    const ctx = await setup()
    try {
      await writeFile(ctx.path, snapshot())
      expect((await readLive(ctx.local, NOW + LIVE_STALE_MS + 1)).state).toBe('stale')
      await writeFile(ctx.path, snapshot({ utc_ns: NOW * 1e6 }))
      const stale = await readLive(ctx.local, NOW + 5000)
      expect(stale).toMatchObject({ state: 'stale', speed: null, throttle: null, brake: null, age: 5000 })
      await writeFile(ctx.path, snapshot({ state: 'stopped', sample: null }))
      expect((await readLive(ctx.local, NOW)).state).toBe('stale')
      await writeFile(ctx.path, snapshot({ session_id: 'session-b', sample: { ...sample, speed: 120, gas: 0.5, brake: 0, utc_ns: NOW * 1e6 } }))
      expect(await readLive(ctx.local, NOW + 200)).toMatchObject({
        state: 'live', session: 'session-b', speed: 120, throttle: 50, brake: 0
      })
    } finally {
      await ctx.cleanup()
    }
  })
})

it('rejects coerced numbers, future clocks and stale samples and reads optional lap and health data', async () => {
  const ctx = await setup()
  async function check(extra: Record<string, unknown>) {
    await writeFile(ctx.path, snapshot(extra))
    return readLive(ctx.local, NOW)
  }
  try {
    for (const key of ['gas', 'brake', 'speed']) {
      for (const value of [null, '', false, '0']) {
        expect((await check({ sample: { ...sample, utc_ns: NOW * 1e6, [key]: value } })).state).toBe('waiting')
      }
    }
    for (const t of [(NOW + 60) * 1e6, (NOW - 1100) * 1e6, null, '', String(NOW * 1e6)]) {
      expect((await check({ utc_ns: t })).state).toBe('stale')
      expect((await check({ sample: { ...sample, utc_ns: t } })).state).toBe('stale')
    }
    expect(await check({ utc_ns: (NOW + 10) * 1e6, last_lap_s: 65, best_lap_s: 63, live_delta_s: -.25,
      health: 'Dropped samples' })).toMatchObject({ state: 'live', lastLap: 65, bestLap: 63, delta: -.25, health: 'Dropped samples' })
    expect((await check({ state: 'disconnected', health: 'Check gate profile' })).health).toBe('Check gate profile')
  } finally {
    await ctx.cleanup()
  }
})
