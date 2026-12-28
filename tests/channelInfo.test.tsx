import { readFileSync } from 'node:fs'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { expect, it } from 'vitest'
import { parseRun } from '../src/telemetry/parse'
import { mathChannels } from '../src/telemetry/math'
import { ChannelInfo } from '../src/renderer/components/telemetry/ChannelInfo'
import { channels } from '../src/renderer/components/telemetry/channels'

function run(name: string, overrides = {}) {
  const path = 'tests/fixtures/' + name
  const meta = JSON.parse(readFileSync(path + '.json', 'utf8'))
  return parseRun(name, meta.csv, 0, JSON.stringify({ ...meta, ...overrides }), readFileSync(path + '.csv', 'utf8'))
}

function details(id: string, active: ReturnType<typeof run>, reference?: ReturnType<typeof run>) {
  const channel = channels.find((c) => c.id === id)!
  return render(<ChannelInfo channel={channel} run={active} reference={reference} />)
}

it('distinguishes direct AC speed from pedal conversions and synthetic data', () => {
  const direct = run('sim-math', { synthetic: false, course_source: 'AC native' })
  expect(details('speed', direct)).toContain('directly in km/h')
  expect(details('throttle', direct)).toContain('gas_raw × 100')
  expect(details('brake', direct)).toContain('brake_raw × 100')
  const fixture = details('brake', run('sim-math'))
  expect(fixture).toContain('Synthetic data')
  expect(fixture).not.toContain('brake_raw')
})

it('shows each logger column and scale, and identifies missing inputs', () => {
  const logger = run('real-logger', {
    synthetic: false, channel_map: { time: 'Time_s', speed: 'GPS_Speed_kmh' }, channel_scale: { speed: 0.5 }
  })
  const speed = details('speed', run('sim-math'), logger)
  expect(speed).toContain('speed_kmh')
  expect(speed).toContain('GPS_Speed_kmh')
  expect(speed).toContain('× 0.5')
  expect(details('brake', logger)).toContain('missing from this recording')
})

it('uses the same formula metadata as the calculations and explains the time gap sign', () => {
  const active = run('sim-math')
  for (const metric of mathChannels) expect(details(metric.id, active)).toContain(metric.formula)
  const gap = details('gap', active, run('real-logger'))
  expect(gap).toContain('selected time − reference time')
  expect(gap).toContain('arrived later')
})
