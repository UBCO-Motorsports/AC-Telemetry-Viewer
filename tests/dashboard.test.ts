import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { align } from '../src/telemetry/compare'
import { parseRun, sectionsFor } from '../src/telemetry/parse'
import { activeSection, nearest, shiftRange, dragRange } from '../src/renderer/utils/range'
import { geometry, fit, scale, focusBox } from '../src/renderer/components/map/geometry'
import { channels, valueText } from '../src/renderer/components/telemetry/channels'

const read = (file: string) => readFileSync('examples/' + file, 'utf8')
const parse = (name: string) => parseRun(name, name + '.csv', 0, read(name + '.json'), read(name + '.csv'))
const run = parse('michigan')
const rows = align(run, parse('reference'), 'distance')

it('uses one nearest distance for both cars and every channel', () => {
  const row = rows[nearest(rows, 506)]
  expect(row.at).toBe(506.1474)
  expect(row.a?.distance).toBe(row.b?.distance)
  expect(channels.filter((c) => !c.math && !c.metric).map((c) => valueText(c, c.read(row, 'a')))).toEqual(['+1.000', '52.3', '48.6', '0.0'])
  expect(nearest(rows, -2)).toBe(0)
  expect(nearest(rows, 2000)).toBe(rows.length - 1)
})

it('limits both overview handles and preserves width when moving the window', () => {
  expect(shiftRange([30, 70], 'left', 60, [0, 100])).toEqual([69, 70])
  expect(shiftRange([30, 70], 'right', -50, [0, 100])).toEqual([30, 31])
  expect(shiftRange([30, 70], 'pan', 100, [0, 100])).toEqual([60, 100])
  expect(shiftRange([30, 70], 'pan', -100, [10, 100])).toEqual([10, 50])
})

it('snaps drag endpoints to actual samples in either direction and ignores clicks', () => {
  const a = rows[nearest(rows, 492)].at
  const b = rows[nearest(rows, 522)].at
  expect(dragRange(a, b, 21)).toEqual([a, b])
  expect(dragRange(b, a, -21)).toEqual([a, b])
  expect(dragRange(a, b, 2)).toBeUndefined()
  expect(dragRange(a, a, 42)).toBeUndefined()
})

it('keeps a narrow selection stable when either handle starts moving', () => {
  expect(shiftRange([60, 65], 'left', 0, [0, 1200])).toEqual([60, 65])
  expect(shiftRange([60, 65], 'right', 1, [0, 1200])).toEqual([60, 66])
})

it('moves to the next sector at a shared boundary and includes the finish', () => {
  const sections = sectionsFor(run, JSON.parse(read('michigan18.json')))
  expect(activeSection(sections, null)).toBe(-1)
  expect(activeSection(sections, sections[0].end)).toBe(1)
  expect(activeSection(sections, run.length)).toBe(2)
  expect(activeSection([], 123)).toBe(-1)
})

it('preserves aspect ratio, zoom anchor and focused extent', () => {
  const box = fit(geometry(run).full!, 1.5)
  const zoom = scale(box, 0.5, 0.25, 0.75)
  expect(zoom.w / zoom.h).toBeCloseTo(1.5)
  expect(zoom.x + 0.25 * zoom.w).toBeCloseTo(box.x + 0.25 * box.w)
  expect(zoom.y + 0.75 * zoom.h).toBeCloseTo(box.y + 0.75 * box.h)
  expect(focusBox(rows, [450, 550])!.h).toBeLessThan(box.h)
})

it('never substitutes an AI position or joins broken traces', () => {
  const missing = { ...run, samples: run.samples.map((s) => ({ ...s, x: null })) }
  expect(geometry(missing).route).toBeTruthy()
  expect(geometry(missing).main).toBe('')
  expect(focusBox(align(missing, undefined, 'time'), [0, 82])).toBeNull()
  const broken = { ...run, samples: run.samples.map((s, i) => ({ ...s, breakBefore: i === 30 })) }
  expect(geometry(broken).main.match(/M/g)).toHaveLength(2)
})

it('keeps the circuit on its own clock with no reference or course', () => {
  const circuit = parse('circuit')
  const row = align(circuit, undefined, 'time').at(-1)!
  expect(row.at).toBe(65)
  expect(geometry(circuit).full).toBeNull()
  for (const c of channels) expect(valueText(c, c.read(row, 'b'))).toBe('—')
})
