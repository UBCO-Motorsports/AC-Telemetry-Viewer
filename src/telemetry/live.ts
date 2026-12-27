import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { LiveReading, LiveState } from './model'

export const LIVE_STALE_MS = 1000
export const LIVE_MAX_BYTES = 16 * 1024
const recorderStates = ['disconnected', 'waiting', 'ready', 'recording', 'stopped']

export function liveFile(local?: string) {
  if (!local) return null
  return join(local, 'UBCO Motorsports', 'Michigan Telemetry', 'direct-live.json')
}

function empty(state: LiveState, recorderState: string | null = null, age: number | null = null): LiveReading {
  return { state, recorderState, age, timestamp: null, session: null, speed: null, throttle: null, brake: null }
}

// Reads the Recorder's read-only snapshot. It never writes, locks for write or changes capture state.
export async function readLive(local: string | undefined, now = Date.now()): Promise<LiveReading> {
  const path = liveFile(local)
  if (!path) return empty('disconnected')
  let raw: string
  try {
    const data = await readFile(path)
    if (data.length > LIVE_MAX_BYTES) return empty('stale')
    raw = data.toString('utf8')
  } catch {
    return empty('disconnected')
  }
  let snapshot: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty('stale')
    snapshot = parsed as Record<string, unknown>
  } catch {
    return empty('stale')
  }
  const recorderState = typeof snapshot.state === 'string' && recorderStates.includes(snapshot.state) ? snapshot.state : null
  const utc = Number(snapshot.utc_ns)
  if (snapshot.schema_version !== 1 || !recorderState || !Number.isFinite(utc)) return empty('stale', recorderState)
  const timestamp = utc / 1e6
  const age = Math.max(0, now - timestamp)
  if (age > LIVE_STALE_MS || recorderState === 'stopped') return { ...empty('stale', recorderState, age), timestamp }
  if (recorderState === 'disconnected') return empty('disconnected', recorderState, age)
  if (recorderState === 'waiting') return empty('waiting', recorderState, age)
  const sample = snapshot.sample as Record<string, unknown> | null
  if (!sample || typeof sample !== 'object') return empty('waiting', recorderState, age)
  const speed = Number(sample.speed), gas = Number(sample.gas), brake = Number(sample.brake)
  if (!Number.isFinite(speed) || speed < 0 || !Number.isFinite(gas) || gas < 0 || gas > 1 ||
      !Number.isFinite(brake) || brake < 0 || brake > 1) return empty('waiting', recorderState, age)
  const session = typeof snapshot.session_id === 'string' && snapshot.session_id.trim() ? snapshot.session_id.trim() : null
  const sampleUtc = Number(sample.utc_ns)
  return {
    state: 'live',
    recorderState,
    age,
    timestamp: Number.isFinite(sampleUtc) ? sampleUtc / 1e6 : timestamp,
    session,
    speed,
    throttle: gas * 100,
    brake: brake * 100
  }
}
