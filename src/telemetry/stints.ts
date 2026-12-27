import type { Reading, Summary } from './model'

// A stint groups saved laps or runs by Recorder session metadata, ordered by save time.
export interface Stint {
  id: string
  session: string | null
  track: string
  layout: string | null
  version: string | null
  car: string
  direction: string | null
  timing: string
  length: Reading
  release: string | null
  comparable: boolean
  runs: Summary[]
}

function sameCompatibilityFields(a: Summary, b: Summary) {
  return a.track === b.track && a.layout === b.layout && a.car === b.car && a.version === b.version &&
    a.direction === b.direction && a.timing === b.timing &&
    (a.length === null || b.length === null ? a.length === b.length : Math.abs(a.length - b.length) < 0.001)
}

function sessionKey(run: Summary) {
  return run.session ?? 'unknown:' + JSON.stringify([run.track, run.layout, run.version, run.car, run.direction])
}

function order(a: Summary, b: Summary) {
  return a.saved - b.saved || (a.runNumber ?? a.lap ?? 0) - (b.runNumber ?? b.lap ?? 0)
}

export function buildStints(runs: Summary[]): Stint[] {
  const groups = new Map<string, Summary[]>()
  for (const run of runs) {
    const key = sessionKey(run)
    groups.set(key, [...(groups.get(key) ?? []), run])
  }
  const list: Stint[] = []
  for (const [id, items] of groups) {
    const ordered = [...items].sort(order)
    const first = ordered[0]
    list.push({
      id, session: first.session, track: first.track, layout: first.layout, version: first.version,
      car: first.car, direction: first.direction, timing: first.timing, length: first.length,
      release: first.release,
      comparable: ordered.every((run) => run.comparable && sameCompatibilityFields(first, run)),
      runs: ordered
    })
  }
  return list.sort((a, b) => (b.runs.at(-1)?.saved ?? 0) - (a.runs.at(-1)?.saved ?? 0))
}

// Reuses the #2 compatibility fields for whole stints. Unverified stints never compare.
export function stintsCompatible(a: Stint, b: Stint) {
  if (!a.comparable || !b.comparable || !a.runs.length || !b.runs.length) return false
  return sameCompatibilityFields(a.runs[0], b.runs[0])
}

export interface LapRow {
  id: string
  file: string
  saved: number
  duration: number
  lap: Reading
  runNumber: Reading
  status: 'Complete'
}

export function lapRows(stint: Stint): LapRow[] {
  return [...stint.runs].sort(order).map((run) => ({
    id: run.id, file: run.file, saved: run.saved, duration: run.duration,
    lap: run.lap, runNumber: run.runNumber, status: 'Complete'
  }))
}

export type TrendMetric = 'lap_time' | 'tire_temp' | 'brake_temp' | 'suspension_load'

export interface TrendPoint {
  id: string
  label: string
  saved: number
  value: Reading
}

export interface Trend {
  metric: TrendMetric
  label: string
  unit: string
  summary: string
  points: TrendPoint[]
  available: boolean
}

const trendDefinitions: {
  metric: TrendMetric
  label: string
  unit: string
  summary: string
  read: (run: Summary) => Reading
}[] = [
  { metric: 'lap_time', label: 'Lap time', unit: 's', summary: 'Recorded lap or run time', read: (r) => r.duration },
  { metric: 'tire_temp', label: 'Tire temperature', unit: '°C', summary: 'Mean of logged samples in the lap',
    read: (r) => r.metrics?.tireTemp ?? null },
  { metric: 'brake_temp', label: 'Brake temperature', unit: '°C', summary: 'Mean of logged samples in the lap',
    read: (r) => r.metrics?.brakeTemp ?? null },
  { metric: 'suspension_load', label: 'Suspension load', unit: 'N', summary: 'Mean of logged samples in the lap',
    read: (r) => r.metrics?.suspensionLoad ?? null }
]

function pointLabel(run: Summary) {
  if (run.lap !== null) return 'Lap ' + run.lap
  if (run.runNumber !== null) return 'Run ' + run.runNumber
  return run.file
}

export function stintTrends(stint: Stint): Trend[] {
  return trendDefinitions.map((def) => {
    const points = [...stint.runs].sort(order).map((run) => ({
      id: run.id, label: pointLabel(run), saved: run.saved, value: def.read(run)
    }))
    return {
      metric: def.metric, label: def.label, unit: def.unit, summary: def.summary, points,
      available: points.some((p) => p.value !== null)
    }
  })
}
