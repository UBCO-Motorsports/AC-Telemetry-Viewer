import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Library, recorderFolder } from '../src/main/library'
import { align, compatible, confirmComparison, references } from '../src/telemetry/compare'
import { parseRun, sectionsFor } from '../src/telemetry/parse'
import { buildStints, stintTrends, stintsCompatible } from '../src/telemetry/stints'
import type { Run } from '../src/telemetry/model'
import { Dashboard } from '../src/renderer/components/layout/Dashboard'
import { Toolbar } from '../src/renderer/components/layout/Toolbar'
import { HistoryView } from '../src/renderer/components/history/HistoryView'
import { channels } from '../src/renderer/components/telemetry/channels'
import { useChannelLayout } from '../src/renderer/components/telemetry/useChannelLayout'
import { trackKey } from '../src/renderer/utils/format'

const read = (name: string) => readFileSync(name, 'utf8')
const stem = 'examples/pilot/recorder-imola'
const raw = read(stem + '.csv')
const meta = JSON.parse(read(stem + '.json'))
const parse = (changes = {}, csv = raw) =>
  parseRun('lap', meta.csv, 0, JSON.stringify({ ...meta, ...changes }), csv)
const circuit = parse({ synthetic: false })
const ref = { ...circuit, id: 'ref', saved: circuit.saved - 1 }
const gated = parseRun('gate', 'recorder-michigan18.csv', 0,
  read('examples/pilot/recorder-michigan18.json'), read('examples/pilot/recorder-michigan18.csv'))

it('prefers direct settings, falls back to legacy, persists a choice without losing Recorder options and re-reads handoffs', async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'shared-folder-')))
  try {
    const home = join(dir, 'UBCO Motorsports', 'Michigan Telemetry')
    const direct = join(home, 'direct-settings.json')
    const chosen = join(dir, 'new folder')
    const prefs = { game: 'ac', hotkey: '123', overlay: 'off', recordings_dir: home }
    await mkdir(home, { recursive: true })
    await mkdir(chosen)
    await writeFile(join(home, 'settings.json'), JSON.stringify({ schema_version: 1, recordings_dir: dir }))
    expect(await recorderFolder(dir)).toBe(dir)
    await writeFile(direct, '{')
    expect(await recorderFolder(dir)).toBe(dir)
    await writeFile(direct, JSON.stringify(prefs))
    expect(await recorderFolder(dir)).toBe(home)
    const library = new Library(dir)
    expect((await library.discover(chosen)).folder).toBe(chosen)
    expect(JSON.parse(await readFile(direct, 'utf8'))).toEqual({ ...prefs, recordings_dir: chosen })
    expect((await new Library(dir).discover()).folder).toBe(chosen)
    await writeFile(direct, JSON.stringify(prefs))
    expect((await library.discover()).folder).toBe(home)
    await writeFile(direct, JSON.stringify({ recordings_dir: join(dir, 'absent') }))
    expect((await library.discover()).notices.join()).toMatch(/absent.*Choose/)
  } finally {
    await rm(dir, { recursive: true })
  }
})

it('checks sample count and the exact encoded CSV bytes and flags unverifiable old pairs', () => {
  expect(() => parse({ sample_count: 320 })).toThrow(/sample_count/)
  expect(() => parse({ csv_sha256: '0'.repeat(64) })).toThrow(/csv_sha256/)
  expect(() => parse({}, raw.replaceAll('\n', '\r\n'))).toThrow(/csv_sha256/)
  expect(() => parse({ sample_count: undefined })).toThrow(/sample_count/)
  expect(parse({ csv_sha256: undefined, sample_count: undefined }).warnings.join()).toContain('Unverified')
})

it('rejects mismatched profile tokens and releases for laps and stints and separates track numbers by release', () => {
  const a = { ...gated, synthetic: false }
  const [stint] = buildStints([a])
  for (const change of [{ profileToken: null }, { profileToken: 'different' }, { release: '0.3' }]) {
    const b = { ...a, ...change, saved: a.saved - 1 }
    expect(references(a, [b])).toEqual([])
    expect(stintsCompatible(stint, buildStints([b])[0])).toBe(false)
    expect(buildStints([a, b])[0].comparable).toBe(false)
  }
  expect(trackKey(a)).not.toBe(trackKey({ ...a, release: '0.3' }))
})

it('keeps synthetic data out of automatic references, sessions and trends and gates either side of comparison', () => {
  const fake = { ...ref, synthetic: true }
  expect(references(circuit, [fake])).toEqual([])
  expect(references(circuit, [fake], true)).toEqual([fake])
  expect(buildStints([fake])).toEqual([])
  const [stint] = buildStints([circuit, fake])
  expect(stint.runs).toEqual([circuit])
  expect(stintTrends(stint)[0].points).toHaveLength(1)
  const ask = vi.fn(() => false)
  expect(confirmComparison(circuit, fake, ask)).toBe(false)
  expect(confirmComparison(fake, circuit, ask)).toBe(false)
  expect(confirmComparison(circuit, ref, ask)).toBe(true)
  expect(ask).toHaveBeenCalledTimes(2)
  expect(confirmComparison(circuit, fake, () => true)).toBe(true)
})

function Charts({ run, reference }: { run: Run; reference?: Run }) {
  return <Dashboard layout={useChannelLayout()} run={run} reference={reference}
    selected="02" compared={reference ? '01' : undefined} />
}

it('overlays verified native laps only by elapsed time and reclaims the map column without positions', () => {
  expect(references(circuit, [ref])).toEqual([ref])
  expect(compatible(circuit, { ...ref, car: 'other' })).toBe(false)
  expect(compatible(circuit, parse({ course_source: 'unknown' }))).toBe(false)
  const rows = align(circuit, ref, 'time')
  expect(rows.every(r => r.gap === null)).toBe(true)
  for (const key of ['speed', 'throttle', 'brake'] as const)
    expect(rows[10].b?.[key]).toBe(ref.samples[10][key])
  const run = { ...circuit, samples: circuit.samples.map(s => ({ ...s, x: null, z: null })) }
  const html = render(<Charts run={run} reference={ref} />)
  expect(html).toContain('dashboard noMap')
  expect(html).not.toContain('Time gap')
  expect(html).toContain('Elapsed time (s)')
  expect(html).not.toContain('Driving lines')
  for (const name of ['Speed', 'Throttle', 'Brake']) expect(html).toContain('aria-label="' + name + '"')
})

it('renders synthetic badges and context in the selector, comparison header and history without a synthetic trend', () => {
  const context = { driver: 'Test driver', setup_id: 'S4', tires: 'Soft', pressures: '12 psi', weather: 'Dry', note: 'Warmup' }
  const run = parse({ context })
  expect(parse({ context: { driver: '   ' } }).context).toBeUndefined()
  const catalog = { folder: '', runs: [run, ref], notices: [], incomplete: [] }
  const toolbar = render(<Toolbar catalog={catalog} run={run} group={catalog.runs} reference={ref}
    number={() => '01'} busy={false} choose={vi.fn()} compare={vi.fn()} refresh={vi.fn()} panel="runs" setPanel={vi.fn()} />)
  expect(toolbar).toContain('class="synthetic"')
  expect(toolbar).toContain('Synthetic · Run')
  expect(toolbar).toContain('Elapsed time difference')
  const onlyFake = render(<Toolbar catalog={{ ...catalog, runs: [circuit, { ...ref, synthetic: true, id: 'example' }] }}
    run={circuit} group={[circuit]} number={() => '01'} busy={false} choose={vi.fn()} compare={vi.fn()}
    refresh={vi.fn()} panel="runs" setPanel={vi.fn()} />)
  expect(onlyFake).toContain('Show synthetic references')
  expect(onlyFake).not.toContain('value="example"')
  const history = render(<HistoryView catalog={catalog} busy={false} onOpen={vi.fn()} />)
  expect(history).toContain('Open synthetic run')
  for (const value of Object.values(context)) {
    expect(toolbar).toContain(value)
    expect(history).toContain(value)
  }
})

it('reads standalone and mapped dynamics channels in plots and lap means, including interpolated values', () => {
  const csv = 'elapsed_s,speed_kmh,throttle_pct,brake_pct,tire_temp,brake_temp,suspension_load\n' +
    '0,10,0,10,60,120,440\n0.4,20,50,0,62,130,450\n'
  const run = parse({ lap_time_s: .4, lap_boundaries_s: [0, .4], synthetic: false, sample_count: 2,
    csv_sha256: createHash('sha256').update(csv).digest('hex'),
    channel_units: { tire_temp: '°C', brake_temp: '°C', suspension_load: 'N' } }, csv)
  expect(run.metrics).toEqual({ tireTemp: 61, brakeTemp: 125, suspensionLoad: 445 })
  expect(stintTrends(buildStints([run])[0]).map(t => t.points[0].value)).toEqual([.4, 61, 125, 445])
  const rows = align(run, { ...run, samples: [{ ...run.samples[0], time: .2 }] }, 'time')
  expect(channels.filter(c => c.metric).map(c => c.read(rows[1], 'a'))).toEqual([61, 125, 445])
  const logger = parseRun('logger', 'logger-temps.csv', 0, read('tests/fixtures/stints/logger-temps.json'),
    read('tests/fixtures/stints/logger-temps.csv'))
  for (const r of [run, logger]) {
    const html = render(<Charts run={r} />)
    for (const c of channels.filter(c => c.metric)) expect(html).toContain('aria-label="' + c.label + '"')
  }
})

it('rejects reused logger indexes and matches section lengths within 0.001 m', () => {
  const m = JSON.parse(read('tests/fixtures/real-logger.json'))
  m.channel_map.brake = m.channel_map.throttle
  expect(() => parseRun('logger', m.csv, 0, JSON.stringify(m), read('tests/fixtures/real-logger.csv'))).toThrow(/reuse/)
  const sections = (d: number) => sectionsFor(gated, { track_id: gated.track, layout_id: gated.layout,
    course_version: gated.version, direction: gated.direction, reported_length_m: gated.length! + d,
    sections: [{ name: 'A', start_m: 0, end_m: gated.length! + d }] })
  expect(sections(.0009)[0].end).toBe(gated.length)
  expect(sections(.0011)).toEqual([])
})

it('uses at least 24px range targets, narrow marks and uncapped full-width history plots', () => {
  const css = read('src/renderer/components/telemetry/plots.css')
  const width = Number(css.match(/\[data-part=left\], \[data-part=right\] \{ width: (\d+)px/)?.[1])
  const inset = Number(css.match(/button:not\(\[data-part=pan\]\)::after \{[^}]*inset: 0 (\d+)px/)?.[1])
  expect(width).toBeGreaterThanOrEqual(24)
  expect(width - inset * 2).toBe(2)
  const trend = read('src/renderer/components/history/history.css').match(/\.trendPlot \{[^}]+}/)?.[0]
  expect(trend).toContain('width: 100%')
  expect(trend).not.toContain('max-height')
})
