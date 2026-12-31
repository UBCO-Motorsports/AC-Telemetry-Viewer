import { it, expect, describe } from 'vitest'
import { readFileSync } from 'node:fs'
import { mkdtemp, mkdir, writeFile, rm, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseRun, sectionsFor } from '../src/telemetry/parse'
import { align, atPoint, references, splits, trace } from '../src/telemetry/compare'
import { Library, recorderFolder } from '../src/main/library'

const example = (file: string) => readFileSync('examples/' + file, 'utf8')
const parse = (name: string) => parseRun(name, name + '.csv', 0, example(name + '.json'), example(name + '.csv'))
const run = parse('michigan'), ref = parse('reference'), circuit = parse('circuit')

function vendor(length = 1137.918, metadata: object = {}, change = (s: string) => s) {
  const json = JSON.stringify({
    schema_version: 1, csv: 'run.csv', track_id: 'michigan18_complete',
    car: 'ev', event: 'Practice', vendor_run_id: '123', lap_time_s: 80,
    recorded_at_vendor: 'date', course_length_m: length, ...metadata
  })
  const csv = [
    'player,v8,driver,0,123', 'Game,track,car,event,date,laptime [s]',
    'AC,michigan18_complete ,ev,Practice,date,80', 'Tracklen [m]', String(length),
    'Setup', 'default', 'LapTime [s],LapDistance [m],Speed [km/h],ThrottlePercentage [%],BrakePercentage [%],X [m],Z [m]',
    ...Array.from({ length: 401 }, (_, i) => [i / 5, length * i / 400, 60, 40, 0, i, -i].join(','))
  ].join('\r\n')
  return parseRun('test', 'run.csv', 10, json, change(csv))
}

describe('Recorder formats', () => {
  it('reads legacy samples and never fills unknown comparison fields', () => {
    const old = vendor()
    expect(old.samples.at(-1)).toMatchObject({time: 80, distance: 1137.918, x: 400, z: -400})
    expect(old.comparable).toBe(false)
    expect(old.warnings.join()).toContain('layout, course version, direction')
    expect(vendor(1124.772, { layout_id: '', course_version: '2' }).direction).toBeNull()
  })

  it('keeps both Michigan profiles distinct and rejects inconsistent pairs', () => {
    const first = vendor(1137.918, { layout_id: '', course_version: '1', direction: 'forward' })
    const second = vendor(1124.772, { layout_id: '', course_version: '2', direction: 'forward' })
    expect(first.comparable && second.comparable).toBe(true)
    expect(references({ ...second, saved: 20 }, [first])).toEqual([])
    expect(() => vendor(1137.918, { layout_id: '', course_version: '2' })).toThrow(/scale/)
    for (const bad of [{car:'wrong'}, {csv:'other.csv'}, {track_id:'other'}, {vendor_run_id:'999'}, {schema_version:2}])
      expect(() => vendor(1137.918, bad)).toThrow()
    expect(() => vendor(undefined, {}, s => s.split('\r\n').slice(0, 300).join('\n'))).toThrow(/finish/)
    expect(() => vendor(undefined, {}, s => s.replace('80,1137.918,','80,700,'))).toThrow(/coverage/)
    expect(() => vendor(undefined, {}, s => s.replace('\n40,','\n0,'))).toThrow(/reset/)
  })

  it.each(['michigan', 'circuit'])('matches every elapsed sample and channel of %s', name => {
    const r = parse(name)
    expect(r.boundaries).toEqual([0, r.duration])
    const rows = example(name + '.csv').trim().split('\n').slice(1)
    expect(r.samples.map(s => [s.time, s.speed, s.throttle, s.brake]))
      .toEqual(rows.map(row => row.split(',').slice(0, 4).map(Number)))
  })

  it('preserves missing channels and single circuit laps without a profile', () => {
    const r = parseRun('a', 'circuit.csv', 0, example('circuit.json'), example('circuit.csv').replace('speed_kmh', 'absent'))
    expect(r.samples[0].speed).toBeNull()
    expect(r.warnings.join()).toContain('Missing speed')
    expect(align(circuit, undefined, 'time').at(-1)).toMatchObject({at: 65, b: null, gap: null})
  })
})

describe('comparison', () => {
  it('selects only faster-priority earlier compatible runs', () => {
    const fast = { ...ref, synthetic: false, duration: 72, saved: ref.saved - 1 }
    const others = [{track:'b'}, {layout:'b'}, {car:'b'}, {version:'3'}, {length:1137.918},
      {direction:'reverse'}, {saved:run.saved + 1}, {comparable:false}, {timing:'other'}]
    const real = { ...ref, synthetic: false }
    expect(references(run, [real, ...others.map(change => ({...real, ...change})), fast])).toEqual([fast, real])
    expect(references(circuit, [ref])).toEqual([])
  })

  it('locates the synthetic slowdown at 40–50% and preserves finish gap sign', () => {
    const rows = align(run, ref, 'distance')
    expect(rows[160].gap).toBe(0)
    expect(rows[180].gap).toBeCloseTo(1)
    expect(rows[200].gap).toBeCloseTo(2)
    expect(rows.at(-1)?.gap).toBe(run.duration - ref.duration)
    expect(align(ref, run, 'distance').at(-1)?.gap).toBe(-2)
  })

  it('interpolates only within intact intervals and honours first arrivals', () => {
    const line = trace(ref, 'distance')
    const mid = (line[10].at + line[11].at) / 2
    expect(atPoint(line, mid)?.time).toBeCloseTo(2.1)
    expect(atPoint(line, -1)).toBeNull()
    const altered = structuredClone(ref)
    altered.samples[11].distance = altered.samples[10].distance
    const reset = trace(altered, 'distance')
    expect(atPoint(reset, line[10].at)?.time).toBe(2)
    expect(atPoint(reset, mid)).toBeNull()
    expect(align(run, altered, 'distance').find(p => p.at === line[11].at)?.gap).toBeNull()
  })

  it('flags missing samples, checks section identity and leaves absent crossings blank', () => {
    const r = parseRun('a','reference.csv',0,example('reference.json'),
      example('reference.csv').split('\n').filter((_,i) => i < 198 || i > 204).join('\n'))
    expect(r.warnings).toContain('Sample gaps')
    const data = {track_id:r.track, layout_id:'', course_version:'2', direction:'forward', reported_length_m:r.length,
      sections:[{name:'A', start_m:0, end_m:562.386}, {name:'B', start_m:562.386, end_m:r.length}]}
    for (const mismatch of [{course_version:'1'}, {direction:'reverse'}, {layout_id:'other'}, {reported_length_m:1137.918}])
      expect(sectionsFor(r, {...data, ...mismatch})).toHaveLength(0)
    r.sections = sectionsFor(r, data)
    expect(splits(r).map(s => s.seconds)).toEqual([null,null])
    expect(splits({...ref, sections:r.sections}).map(s => s.seconds)).toEqual([40,40])
  })
})

it('handles missing, invalid and unreadable settings, changing pairs, refresh and expired IDs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'recorder-'))
  try {
    const folder = join(dir, 'UBCO Motorsports', 'Michigan Telemetry')
    const path = join(folder, 'settings.json')
    const lib = new Library(dir)
    await expect(recorderFolder(dir)).rejects.toThrow(/missing/)
    await mkdir(folder, {recursive:true})
    for (const content of ['{', '{}', '{"schema_version":1,"recordings_dir":"relative"}']) {
      await writeFile(path, content)
      await expect(recorderFolder(dir)).rejects.toThrow(/valid/)
    }
    await writeFile(path, JSON.stringify({schema_version:1, recordings_dir:join(dir,'missing')}))
    expect((await lib.discover()).notices.join()).toContain('Cannot open')
    await writeFile(path, JSON.stringify({schema_version:1, recordings_dir:dir}))
    await writeFile(join(dir,'orphan.csv'),'a')
    for (const ext of ['csv','json']) await copyFile(resolve('examples/reference.'+ext),join(dir,'reference.'+ext))
    const catalog = await lib.discover()
    expect(catalog.runs).toHaveLength(1)
    expect(catalog.notices.join()).toContain('orphan')
    const id = catalog.runs[0].id
    expect((await lib.read(id)).duration).toBe(80)
    await expect(lib.read('../test')).rejects.toThrow()
    await writeFile(join(dir,'reference.csv'),'changed')
    await expect(lib.read(id)).rejects.toThrow(/changed/)
    expect((await lib.discover()).runs).toEqual([])
    await expect(lib.read(id)).rejects.toThrow(/Unknown/)
  } finally {
    await rm(dir,{recursive:true})
  }
})
