import { createHash } from 'node:crypto'
import { it, expect, describe } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseRun } from '../src/telemetry/parse'
import { align, references, trace } from '../src/telemetry/compare'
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

const shown = channels.filter((c) => !c.math && !c.metric && !c.comparisonOnly)

function checkPilot(name: string) {
  const run = pilot(name)
  const rows = savedRows(name)
  const aligned = align(run, undefined, 'time')
  expect(aligned).toHaveLength(rows.length)
  expect(shown.map((c) => [c.label, c.unit])).toEqual([
    ['Speed', 'km/h'], ['Throttle', '%'], ['Brake', '%']
  ])
  const keys = ['speed_kmh', 'throttle_pct', 'brake_pct']
  rows.forEach((row, i) => {
    expect(aligned[i].at).toBe(Number(row.elapsed_s))
    shown.forEach((channel, j) => {
      const raw = row[keys[j]] === '' ? null : Number(row[keys[j]])
      const value = channel.read(aligned[i], 'a')
      if (raw === null) {
        expect(value).toBeNull()
        return
      }
      expect(value).toBe(raw)
      expect(Number(valueText(channel, value))).toBeCloseTo(raw, channel.digits - 1)
    })
  })
  return run
}

describe('pilot single-run view', () => {
  it('matches elapsed time and every displayed channel for the Michigan pilot export', () => {
    const run = checkPilot('recorder-michigan18')
    expect(references(run, [run])).toEqual([])
    expect(align(run, undefined, 'time')[0]).toMatchObject({ at: 0, b: null, gap: null })
    expect(trace(run, 'distance').length).toBe(run.samples.length)
    expect(run.sections).toEqual([])
  })

  it('matches elapsed time and every displayed channel for the circuit pilot export', () => {
    const run = checkPilot('recorder-imola')
    const michigan = pilot('recorder-michigan18')
    expect(references(run, [michigan])).toEqual([])
    expect(trace(run, 'distance')).toEqual([])
    expect(align(run, undefined, 'time').at(-1)).toMatchObject({ at: 128, b: null, gap: null })
  })

  it('flags a missing channel and rejects an unreadable pilot file', () => {
    const csv = read('examples/pilot/recorder-imola.csv')
    const json = read('examples/pilot/recorder-imola.json')
    const missing = csv.replace('speed_kmh', 'removed_speed')
    expect(() => parseRun('imola', 'recorder-imola.csv', 0, json, missing)).toThrow(/csv_sha256/)
    const updated = JSON.stringify({ ...JSON.parse(json), csv_sha256: createHash('sha256').update(missing).digest('hex') })
    const degraded = parseRun('imola', 'recorder-imola.csv', 0, updated, missing)
    expect(degraded.warnings.join()).toContain('Missing speed samples')
    const row = align(degraded, undefined, 'time')[0]
    const speed = channels.find((c) => c.id === 'speed')!
    const throttle = channels.find((c) => c.id === 'throttle')!
    expect(valueText(speed, speed.read(row, 'a'))).toBe('—')
    expect(valueText(throttle, throttle.read(row, 'a'))).toBe('100.0')
    expect(valueText(channels.find((c) => c.id === 'gap')!, channels.find((c) => c.id === 'gap')!.read(row, 'a'))).toBe('—')
    expect(() => parseRun('imola', 'recorder-imola.csv', 0, json, csv.split('\n').slice(0, 5).join('\n'))).toThrow()
    expect(() => parseRun('imola', 'recorder-imola.csv', 0, json.slice(0, 20), csv)).toThrow()
  })
})
