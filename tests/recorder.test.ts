import { it, expect, describe } from 'vitest'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm, copyFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseRun } from '../src/telemetry/parse'
import { align, references, trace } from '../src/telemetry/compare'
import { Library } from '../src/main/library'
import { channels, valueText } from '../src/renderer/components/telemetry/channels'

const read = (path: string) => readFileSync(path, 'utf8')
const pilot = (name: string) =>
  parseRun(name, name + '.csv', 0, read('examples/pilot/' + name + '.json'), read('examples/pilot/' + name + '.csv'))

function savedRows(name: string) {
  const lines = read('examples/pilot/' + name + '.csv').trim().split(/\r?\n/)
  const header = lines[0].split(',')
  return lines.slice(1).map((line) => {
    const cells = line.split(',')
    return Object.fromEntries(header.map((key, i) => [key, cells[i]]))
  })
}

describe('standalone Recorder support', () => {
  it('loads the Michigan 18 course 1 export with its identity, boundaries and channels', () => {
    const run = pilot('recorder-michigan18')
    expect(run).toMatchObject({
      track: 'michigan18_complete', layout: '', version: '1', release: '0.1', direction: 'forward',
      car: 'example_ev', duration: 64, length: 1137.918, timing: 'interpolated gates / monotonic clock',
      source: 'installed course_profile.json', session: '22222222222222222222222222222222',
      lap: null, runNumber: 1, boundaries: [0, 64], comparable: true
    })
    expect(run.samples).toHaveLength(161)
    expect(run.warnings).toEqual([])
    const rows = savedRows('recorder-michigan18')
    for (const i of [0, 80, 160]) {
      const row = rows[i], s = run.samples[i]
      expect([s.time, s.speed, s.throttle, s.brake, s.distance, s.x, s.z])
        .toEqual([row.elapsed_s, row.speed_kmh, row.throttle_pct, row.brake_pct, row.distance_m, row.x_m, row.z_m].map(Number))
    }
    expect(references(run, [run])).toEqual([])
  })

  it('loads the native circuit export for elapsed-time single-run review', () => {
    const run = pilot('recorder-imola')
    expect(run).toMatchObject({
      track: 'imola', layout: '', version: null, direction: null, car: 'example_ev', duration: 128,
      length: null, timing: 'AC iLastTime', source: 'AC native', session: '11111111111111111111111111111111',
      lap: 1, runNumber: 1, boundaries: [0, 128], comparable: false
    })
    expect(run.warnings.join()).toContain('course version')
    expect(run.warnings.join()).toContain('direction')
    expect(run.warnings.join()).toContain('distance scale')
    expect(run.samples).toHaveLength(321)
    expect(run.samples.every((s) => s.distance === null)).toBe(true)
    expect(trace(run, 'distance')).toEqual([])
    const rows = savedRows('recorder-imola')
    const aligned = align(run, undefined, 'time')
    expect(aligned).toHaveLength(rows.length)
    for (const i of [0, 160, 320]) {
      const row = rows[i], sample = aligned[i].a!
      expect([sample.time, sample.speed, sample.throttle, sample.brake])
        .toEqual([row.elapsed_s, row.speed_kmh, row.throttle_pct, row.brake_pct].map(Number))
    }
    const row = aligned[0]
    expect(channels.filter((c) => !c.math).map((c) => valueText(c, c.read(row, 'a'))))
      .toEqual(['—', '123.7', '100.0', '0.0'])
  })

  it('discovers both Recorder pilot exports as complete standalone pairs', async () => {
    const local = await mkdtemp(join(tmpdir(), 'viewer-pilot-'))
    try {
      const lib = new Library(local)
      const catalog = await lib.discover(resolve('examples/pilot'))
      expect(catalog.runs.map((r) => r.file).sort()).toEqual(['recorder-imola.csv', 'recorder-michigan18.csv'])
      expect(catalog.incomplete).toEqual([])
      expect(catalog.notices).toEqual([])
      const imola = catalog.runs.find((r) => r.file === 'recorder-imola.csv')!
      expect(imola.id).toMatch(/^[0-9a-f-]{36}$/)
      const loaded = await lib.read(imola.id)
      expect(loaded.file).toBe('recorder-imola.csv')
      expect(references(catalog.runs[0], catalog.runs)).toEqual([])
    } finally {
      await rm(local, { recursive: true, force: true })
    }
  })

  it('skips a pair that changes while the folder is being discovered', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'viewer-changing-'))
    try {
      for (const ext of ['csv', 'json'])
        await copyFile(resolve('examples/pilot/recorder-michigan18.' + ext), join(dir, 'recorder-michigan18.' + ext))
      const scan = new Library(await mkdtemp(join(tmpdir(), 'viewer-local-'))).discover(dir)
      await new Promise((r) => setTimeout(r, 60))
      await writeFile(join(dir, 'recorder-michigan18.csv'), read('examples/pilot/recorder-michigan18.csv') + '\n')
      const catalog = await scan
      expect(catalog.runs).toEqual([])
      expect(catalog.notices.join()).toContain('recorder-michigan18.csv')
      expect(catalog.incomplete.map((a) => a.file)).toContain('recorder-michigan18.csv')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
