import { computeMath } from './math'
import type { InputName, Reading, Run, Sample } from './model'

const legacyColumns = ['LapTime [s]', 'LapDistance [m]', 'Speed [km/h]', 'ThrottlePercentage [%]', 'BrakePercentage [%]', 'X [m]', 'Z [m]']
const pilotColumns = ['elapsed_s', 'distance_m', 'speed_kmh', 'throttle_pct', 'brake_pct', 'x_m', 'z_m']
const loggerFields = ['time', 'speed', 'throttle', 'brake', 'distance', 'x', 'z',
  'tire_temp', 'brake_temp', 'suspension_load'] as const
const loggerUnits: Record<(typeof loggerFields)[number], string> = {
  time: 's', speed: 'km/h', throttle: '%', brake: '%', distance: 'm', x: 'm', z: 'm',
  tire_temp: '°C', brake_temp: '°C', suspension_load: 'N'
}
const extraFields = [['tire_temp', 'tireTemp'], ['brake_temp', 'brakeTemp'], ['suspension_load', 'suspensionLoad']] as const

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RangeError(message)
}
function number(value: unknown): Reading {
  if (typeof value === 'string' && value.trim()) value = Number(value)
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

// Recorder exports use one record per line. Preserve empty cells as missing.
function fields(line: string): string[] {
  if (!line.includes('"')) return line.split(',')
  const cells: string[] = []
  let quoted = false, value = ''
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"' && quoted && line[i + 1] === '"') { value += '"'; i++ }
    else if (ch === '"') quoted = !quoted
    else if (ch === ',' && !quoted) { cells.push(value); value = '' }
    else value += ch
  }
  check(!quoted, 'Invalid CSV quoting.')
  cells.push(value)
  return cells
}

function vendorHeader(lines: string[], meta: Record<string, unknown>, length: Reading, duration: number) {
  check(lines.length >= 10 && length !== null, 'Incomplete Telemetry Tool export.')
  const [header, keys, values, names, info] = lines.slice(0, 5).map(fields)
  const field = (key: string) => values[keys.indexOf(key)]?.trim()
  const track = field('track')?.toLowerCase()
  const csvLength = number(info[names.indexOf('Tracklen [m]')])
  const trackId = text(meta.track_id)?.toLowerCase()
  const layout = text(meta.layout_id)?.toLowerCase() ?? ''
  check(text(meta.vendor_run_id) && header.at(-1) === meta.vendor_run_id && field('event')?.toLowerCase() === 'practice' &&
    field('event') === meta.event && field('car') === meta.car &&
    field('date') === meta.recorded_at_vendor && number(field('laptime [s]')) === duration &&
    csvLength !== null && Math.abs(csvLength - length) < 0.1 &&
    ((!layout && track === trackId) || track === trackId + '_' + layout),
    'CSV and Recorder metadata disagree.')
}

function samplesFrom(lines: string[], pilot: boolean, duration: number, length: Reading, warnings: Set<string>) {
  const start = pilot ? 0 : 7
  const header = fields(lines[start])
  const keys = pilot ? pilotColumns : legacyColumns
  const indexes = keys.map(key => header.indexOf(key))
  check(indexes[0] >= 0 && (pilot || indexes[1] >= 0), 'Missing timing or distance column.')
  check(keys.every(key => header.indexOf(key) === header.lastIndexOf(key)), 'Duplicate channel.')
  const samples: Sample[] = []
  let interrupted = false
  for (let i = start + 1; i < lines.length; i++) {
    const row = fields(lines[i])
    check(row.length === header.length, 'Malformed or truncated CSV row.')
    const [time, distance, speed, throttle, brake, x, z] = indexes.map(j => number(row[j]))
    if (time === null) { interrupted = true; warnings.add('Missing elapsed time'); continue }
    const prev = samples.at(-1)
    check(time >= 0 && time <= duration + 0.01 && (!prev || time >= prev.time), 'Clock reset or invalid elapsed time.')
    const sample: Sample = { time, distance, speed, throttle, brake, x, z }
    if (speed !== null && speed < 0) sample.speed = null
    for (const k of ['throttle', 'brake'] as const) {
      const value = sample[k]
      if (value !== null && (value < 0 || value > 100)) sample[k] = null
    }
    if (distance !== null && (distance < 0 || (length !== null && distance > length + 0.5)))
      sample.distance = null
    if (prev) {
      const delta = prev.distance === null || sample.distance === null ? null : sample.distance - prev.distance
      if (delta !== null && delta < -0.5) warnings.add('Distance reversed or reset')
      if (interrupted || time - prev.time > 0.5 || (delta !== null && (delta < -0.5 || delta > 20))) {
        sample.breakBefore = true
        warnings.add('Sample gaps')
      }
    }
    interrupted = false
    samples.push(sample)
    check(samples.length <= 250000, 'Recording exceeds the sample limit.')
  }
  const first = samples[0], last = samples.at(-1)
  check(last && first.time < last.time && first.time <= 2 && Math.abs(last.time - duration) <= 0.01,
    'Missing start or finish time.')
  for (const key of ['speed', 'throttle', 'brake', 'distance', 'x', 'z'] as const) {
    if (samples.some(s => s[key] === null)) warnings.add('Missing ' + key + ' samples')
  }
  return samples
}

// Real logger exports map their CSV columns to the same canonical inputs as simulator runs.
function loggerSamples(lines: string[], meta: Record<string, unknown>, duration: number, length: Reading, warnings: Set<string>) {
  check(lines.length >= 2, 'Incomplete logger export.')
  const header = fields(lines[0])
  const map = meta.channel_map as Record<string, unknown> | undefined
  const units = meta.channel_units as Record<string, unknown> | undefined
  const factors = meta.channel_scale as Record<string, unknown> | undefined
  check(map && typeof map === 'object' && !Array.isArray(map), 'Missing logger channel map.')
  check(units && typeof units === 'object' && !Array.isArray(units), 'Missing logger channel units.')
  const columns: Partial<Record<(typeof loggerFields)[number], number>> = {}
  const scale: Partial<Record<(typeof loggerFields)[number], number>> = {}
  for (const key of loggerFields) {
    if (map[key] === undefined) continue
    const name = map[key]
    check(typeof name === 'string' && header.includes(name), 'Missing logger column.')
    check(header.indexOf(name as string) === header.lastIndexOf(name as string), 'Duplicate channel.')
    check(units[key] === loggerUnits[key], 'Unsupported unit for ' + key + '.')
    const factor = factors?.[key]
    check(factor === undefined || (typeof factor === 'number' && Number.isFinite(factor) && factor !== 0), 'Invalid channel scale.')
    columns[key] = header.indexOf(name as string)
    scale[key] = (factor as number | undefined) ?? 1
  }
  check(columns.time !== undefined, 'Missing logger time channel.')
  const samples: Sample[] = []
  let interrupted = false
  for (let i = 1; i < lines.length; i++) {
    const row = fields(lines[i])
    check(row.length === header.length, 'Malformed or truncated CSV row.')
    const value = (key: (typeof loggerFields)[number]): Reading => {
      const column = columns[key]
      if (column === undefined) return null
      const raw = number(row[column])
      return raw === null ? null : raw * scale[key]!
    }
    const time = value('time')
    if (time === null) { interrupted = true; warnings.add('Missing elapsed time'); continue }
    const prev = samples.at(-1)
    check(time >= 0 && time <= duration + 0.01 && (!prev || time >= prev.time), 'Clock reset or invalid elapsed time.')
    const sample: Sample = {
      time, distance: value('distance'), speed: value('speed'), throttle: value('throttle'),
      brake: value('brake'), x: value('x'), z: value('z')
    }
    for (const [field, name] of extraFields) {
      if (columns[field] === undefined) continue
      sample.extra = { ...sample.extra, [name]: value(field) }
    }
    if (sample.speed !== null && sample.speed < 0) sample.speed = null
    for (const k of ['throttle', 'brake'] as const) {
      const v = sample[k]
      if (v !== null && (v < 0 || v > 100)) sample[k] = null
    }
    if (sample.distance !== null && (sample.distance < 0 || (length !== null && sample.distance > length + 0.5)))
      sample.distance = null
    if (prev) {
      const delta = prev.distance === null || sample.distance === null ? null : sample.distance - prev.distance
      if (delta !== null && delta < -0.5) warnings.add('Distance reversed or reset')
      if (interrupted || time - prev.time > 0.5 || (delta !== null && (delta < -0.5 || delta > 20))) {
        sample.breakBefore = true
        warnings.add('Sample gaps')
      }
    }
    interrupted = false
    samples.push(sample)
    check(samples.length <= 250000, 'Recording exceeds the sample limit.')
  }
  const first = samples[0], last = samples.at(-1)
  check(last && first.time < last.time && first.time <= 2 && Math.abs(last.time - duration) <= 0.01,
    'Missing start or finish time.')
  for (const key of ['speed', 'throttle', 'brake', 'distance', 'x', 'z'] as const) {
    if (samples.some(s => s[key] === null)) warnings.add('Missing ' + key + ' samples')
  }
  return samples
}

function coverage(samples: Sample[], length: number) {
  const start = samples[0].distance, end = samples.at(-1)!.distance
  if (start === null || end === null || start > Math.min(20, length / 8) || Math.abs(end - length) > 1) return false
  // Like the Recorder, require a first arrival in each eighth in order.
  let next = 0
  for (const { distance } of samples) {
    if (distance === null) continue
    const section = Math.min(7, Math.floor(distance * 8 / length))
    if (section > next) return false
    if (section === next) next++
  }
  return next === 8
}

export function parseRun(id: string, file: string, modified: number, json: string, csv: string): Run {
  const m = JSON.parse(json)
  const standalone = m?.format === 'ac-standalone'
  const logger = m?.format === 'ac-logger'
  const pilot = standalone || logger
  check(m?.schema_version === 1 && (pilot || m.format === undefined) && m.csv === file &&
    (!pilot || m.completed === true) && m.completed !== false, 'Unsupported, incomplete or mismatched export.')
  const duration = number(m.lap_time_s)
  const track = text(m.track_id), car = text(m.car)
  const length = number(m.course_length_m)
  check(track && car && duration !== null && duration > 0 &&
    (m.course_length_m == null || (length !== null && length > 0)), 'Invalid recording metadata.')
  const layout = m.layout_id === '' ? '' : text(m.layout_id)
  const version = Number.isInteger(m.course_version) ? String(m.course_version) : text(m.course_version)
  const direction = ['forward', 'reverse'].includes(m.direction) ? String(m.direction) : null
  const release = text(m.track_release_version)
  const lines = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/)
  if (!pilot) vendorHeader(lines, m, length, duration)
  const warnings = new Set<string>()
  const samples = logger
    ? loggerSamples(lines, m, duration, length, warnings)
    : samplesFrom(lines, standalone, duration, length, warnings)
  // Retain only the columns used by the charts, after validating the export.
  const recording: Run['recording'] = {
    format: logger ? 'logger' : standalone ? 'standalone' : 'legacy',
    synthetic: m.synthetic === true || m.course_source === 'synthetic',
    inputs: {}
  }
  const header = fields(lines[pilot ? 0 : 7])
  const names: InputName[] = ['time', 'distance', 'speed', 'throttle', 'brake']
  names.forEach((name, i) => {
    const column = logger ? m.channel_map[name] : (standalone ? pilotColumns : legacyColumns)[i]
    if (header.includes(column)) {
      recording.inputs[name] = { column, scale: logger ? m.channel_scale?.[name] ?? 1 : 1 }
    }
  })
  const math = computeMath(samples)
  samples.forEach((sample, i) => { sample.math = math[i] })
  const hasDistance = samples.some(s => s.distance !== null)
  if (length !== null && hasDistance) check(coverage(samples, length), 'Incomplete start-to-finish coverage.')
  if (!pilot) check(hasDistance, 'Missing distance data.')
  if (track === 'michigan18_complete' && (layout === '' || layout === null) && length !== null) {
    const expected = version === '1' ? 1137.918 : version === '2' ? 1124.772 : null
    check(expected === null || Math.abs(length - expected) < 0.001, 'Wrong Michigan distance scale.')
    check(!(release === '0.1' && version === '2' || release === '0.2' && version === '1'), 'Inconsistent course release.')
  }
  const timing = pilot ? text(m.timing_basis) : 'Telemetry Tool lap clock'
  const source = pilot ? text(m.course_source) : 'Recorder / Telemetry Tool'
  const missing = Object.entries({ layout, 'course version': version, direction, 'distance scale': length,
    'timing basis': timing, 'course source': source, distance: hasDistance || null })
    .filter(([, value]) => value === null).map(([key]) => key)
  if (missing.length) warnings.add('Single run only. Unverified ' + missing.join(', ') + '.')
  const saved = Date.parse(text(m.saved_at_utc) ?? '')
  if (!Number.isFinite(saved)) warnings.add('Using file modification time')
  const boundaries = m.lap_boundaries_s ?? []
  check(Array.isArray(boundaries) && boundaries.every((v, i) =>
    Number.isFinite(v) && v >= 0 && v <= duration && (!i || v > boundaries[i - 1])), 'Invalid lap boundaries.')
  const average = (name: 'tireTemp' | 'brakeTemp' | 'suspensionLoad'): Reading => {
    const values = samples.map(s => s.extra?.[name]).filter((v): v is number => v !== null && v !== undefined)
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  }
  return { id, file, saved: Number.isFinite(saved) ? saved : modified, track, layout, version, direction,
    car, duration, length, release, timing: timing ?? 'Unknown timing', source: source ?? 'Unknown source',
    session: text(m.session_id), lap: number(m.lap_number), runNumber: number(m.run_number),
    metrics: { tireTemp: average('tireTemp'), brakeTemp: average('brakeTemp'), suspensionLoad: average('suspensionLoad') },
    boundaries, recording, samples, sections: [], warnings: [...warnings], comparable: !missing.length }
}

export function sectionsFor(run: Run, data: unknown): Run['sections'] {
  if (!run.comparable || !data || typeof data !== 'object') return []
  const m = data as Record<string, unknown>
  if (m.track_id !== run.track || m.layout_id !== run.layout || m.direction !== run.direction ||
      String(m.course_version) !== run.version || m.reported_length_m !== run.length ||
      !Array.isArray(m.sections) || m.sections.length > 500) return []
  const sections: Run['sections'] = []
  let previous = 0
  for (const part of m.sections) {
    const name = text(part?.name), end = number(part?.end_m)
    if (!name || part.start_m !== previous || end === null || end <= previous) return []
    sections.push({ name, start: previous, end })
    previous = end
  }
  return previous === run.length ? sections : []
}
