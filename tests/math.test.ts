import { it, expect, describe } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseRun } from '../src/telemetry/parse'
import { align } from '../src/telemetry/compare'
import { computeMath, mathChannels, G } from '../src/telemetry/math'
import { channels, valueText } from '../src/renderer/components/telemetry/channels'

const read = (path: string) => readFileSync(path, 'utf8')
const parseFixture = (name: string) =>
  parseRun(name, name + '.csv', 0, read('tests/fixtures/' + name + '.json'), read('tests/fixtures/' + name + '.csv'))
const expectAccel = (100 / 3.6 / 10) / G

describe('math channels', () => {
  it('uses documented units and a known acceleration answer', () => {
    // 0 to 100 km/h in 10 s is 100 / 3.6 / 10 m/s², or about 0.2833 g.
    expect(expectAccel).toBeCloseTo(0.28325, 5)
    const rows = computeMath([
      { time: 0, speed: 0, throttle: 100, brake: 0 },
      { time: 10, speed: 100, throttle: 100, brake: 0 }
    ])
    expect(rows[0].longitudinal_g).toBeCloseTo(expectAccel, 6)
    expect(rows[0].kinetic_energy).toBe(0)
    expect(rows[1].longitudinal_g).toBeNull() // No next sample.
    expect(rows[1].kinetic_energy).toBeCloseTo(0.385802, 6)
    expect(rows[0].throttle_brake_overlap).toBe(0)
    expect(rows.map((r) => Object.keys(r)).flat()).toEqual(mathChannels.map((c) => c.id).concat(mathChannels.map((c) => c.id)))
  })

  it('returns unavailable values for missing inputs and across a time gap', () => {
    const rows = computeMath([
      { time: 0, speed: 10, throttle: 50, brake: 20 },
      { time: 0.1, speed: 12, throttle: null, brake: 20 },
      { time: 0.2, speed: null, throttle: 50, brake: null },
      { time: 0.3, speed: 14, throttle: 50, brake: 20 },
      { time: 1, speed: 24, throttle: 100, brake: 0, breakBefore: true },
      { time: 1.1, speed: 26, throttle: 100, brake: 0 }
    ])
    expect(rows[0].longitudinal_g).toBeCloseTo((2 / 3.6 / 0.1) / G, 6)
    expect(rows[0].throttle_brake_overlap).toBe(20)
    expect(rows[1].throttle_brake_overlap).toBeNull()
    expect(rows[1].longitudinal_g).toBeNull() // Next speed is missing.
    expect(rows[2].longitudinal_g).toBeNull() // Current speed is missing.
    expect(rows[2].kinetic_energy).toBeNull()
    expect(rows[2].throttle_brake_overlap).toBeNull()
    expect(rows[3].longitudinal_g).toBeNull() // Next sample starts after a gap.
    expect(rows[4].longitudinal_g).toBeCloseTo((2 / 3.6 / 0.1) / G, 6)
    expect(rows[5].longitudinal_g).toBeNull() // No next sample.
  })

  it('keeps sim and real logger runs on the same inputs and formula results', () => {
    const sim = parseFixture('sim-math')
    const real = parseFixture('real-logger')
    expect(real.track).toBe(sim.track)
    expect(real.duration).toBe(sim.duration)
    expect(real.samples.map((s) => [s.time, s.speed, s.throttle, s.brake]))
      .toEqual(sim.samples.map((s) => [s.time, s.speed, s.throttle, s.brake]))
    expect(real.samples.map((s) => s.math)).toEqual(sim.samples.map((s) => s.math))
    expect(sim.samples[0].math?.longitudinal_g).toBeCloseTo(expectAccel, 6)
    expect(sim.samples[49].math?.longitudinal_g).toBeNull() // Next speed is missing.
    expect(sim.samples[50].math?.kinetic_energy).toBeNull()
    expect(sim.samples[60].math?.throttle_brake_overlap).toBeNull()
    expect(sim.samples[100].math?.kinetic_energy).toBeCloseTo(0.385802, 6)
    expect(sim.samples[100].math?.longitudinal_g).toBeNull()
    expect(sim.warnings.join()).toContain('Missing speed samples')
    expect(real.samples[0].distance).toBeNull()
    expect(real.source).toBe('real logger fixture')
    expect(real.timing).toBe('logger clock')
  })

  it('maps scaled logger columns and rejects missing or unsupported mappings', () => {
    const json = JSON.parse(read('tests/fixtures/real-logger.json'))
    const csv = read('tests/fixtures/real-logger.csv').replace('Throttle_pct', 'Throttle_frac')
    const scaled = parseRun('r', 'real-logger.csv', 0,
      JSON.stringify({ ...json, channel_map: { ...json.channel_map, throttle: 'Throttle_frac' },
        channel_units: { ...json.channel_units, throttle: '%' }, channel_scale: { throttle: 0.01 } }),
      csv)
    expect(scaled.samples[0].throttle).toBe(1)
    expect(scaled.samples[60].throttle).toBe(1)
    for (const bad of [
      { channel_units: { ...json.channel_units, speed: 'm/s' } },
      { channel_map: { ...json.channel_map, speed: 'Missing' } },
      { channel_map: { speed: 'GPS_Speed_kmh' } },
      { channel_scale: { throttle: 0 } }
    ]) {
      expect(() => parseRun('r', 'real-logger.csv', 0, JSON.stringify({ ...json, ...bad }), csv)).toThrow()
    }
  })

  it('shows math channels in the Viewer channel list only when requested', () => {
    const sim = parseFixture('sim-math')
    const rows = align(sim, undefined, 'time')
    const row = rows[0]
    const derived = channels.filter((c) => c.math)
    expect(derived.map((c) => c.id)).toEqual(['longitudinal_g', 'throttle_brake_overlap', 'kinetic_energy'])
    expect(derived.map((c) => valueText(c, c.read(row, 'a')))).toEqual(['0.283', '0.0', '0.000'])
    expect(derived.some((c) => valueText(c, c.read(rows[50], 'a')) === '—')).toBe(true)
  })
})
