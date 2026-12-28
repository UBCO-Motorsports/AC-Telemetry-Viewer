import { randomUUID } from 'node:crypto'
import { readFile, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { inspect, scopedRead } from './files'
import { parseRun, sectionsFor } from '../telemetry/parse'
import type { Catalog, Run } from '../telemetry/model'

export async function recorderFolder(local?: string) {
  if (!local) throw Error('Windows local app data is unavailable.')
  const path = join(local, 'UBCO Motorsports', 'Michigan Telemetry', 'settings.json')
  const raw = await readFile(path, 'utf8').catch(() => {
    throw Error('Recorder settings are missing or unreadable.')
  })
  let settings
  try { settings = JSON.parse(raw.replace(/^\uFEFF/, '')) } catch { /* invalid settings */ }
  const folder = settings?.recordings_dir
  if (settings?.schema_version !== 1 || typeof folder !== 'string' || !isAbsolute(folder))
    throw Error('Recorder settings do not specify a valid recordings folder.')
  return folder
}

interface Pair {
  root: string
  csv: string
  json: string
  csvStamp: string
  jsonStamp: string
  saved: number
}

async function snapshot(root: string, csv: string): Promise<Pair> {
  const json = csv.slice(0, -4) + '.json'
  const [data, meta] = await Promise.all([inspect(root, csv), inspect(root, json)])
  return { root, csv, json, csvStamp: data.stamp, jsonStamp: meta.stamp, saved: Number(meta.stat.mtimeMs) }
}

async function load(pair: Pair, id: string): Promise<Run> {
  const { root, csv, json, csvStamp, jsonStamp, saved } = pair
  const [meta, data] = await Promise.all([
    scopedRead(root, json, jsonStamp), scopedRead(root, csv, csvStamp)
  ])
  const after = await snapshot(root, csv)
  if (after.csvStamp !== csvStamp || after.jsonStamp !== jsonStamp) throw Error('Recording changed')
  return parseRun(id, csv, saved, meta, data)
}

export class Library {
  private chosen?: string
  private files = new Map<string, Pair>()
  private scanning = false

  constructor(private readonly local?: string) {}

  async discover(folder?: string): Promise<Catalog> {
    if (this.scanning) throw Error('Refresh in progress')
    this.scanning = true
    this.files.clear()
    const catalog: Catalog = { folder: '', runs: [], incomplete: [], notices: [] }
    try {
      let path: string
      try { path = folder ?? this.chosen ?? await recorderFolder(this.local) }
      catch (error) {
        catalog.notices.push((error as Error).message + ' Choose a folder to continue.')
        return catalog
      }

      const root = await realpath(path)
      const names = await readdir(root)
      catalog.folder = root
      if (folder) this.chosen = root
      const pairs: Pair[] = []
      for (const name of names) {
        if (!/\.csv$/i.test(name)) continue
        try { pairs.push(await snapshot(root, name)) }
        catch {
          catalog.notices.push(name + ' — missing companion, unreadable or oversized file.')
          catalog.incomplete.push({ file: name, reason: 'Missing companion JSON or unreadable file.', saved: null })
        }
      }
      if (pairs.length) await wait(350)
      for (const pair of pairs) {
        try {
          const id = randomUUID()
          const { samples, sections, recording, ...summary } = await load(pair, id)
          this.files.set(id, pair)
          catalog.runs.push(summary)
        } catch (error) {
          const reason = error instanceof RangeError ? error.message : 'Unreadable, changing or corrupt pair.'
          catalog.notices.push(pair.csv + ' — ' + reason)
          catalog.incomplete.push({ file: pair.csv, reason, saved: pair.saved })
        }
      }
      catalog.runs.sort((a, b) => b.saved - a.saved)
      return catalog
    } catch {
      catalog.notices.push('Cannot open the recordings folder. Choose a readable folder.')
      return catalog
    } finally {
      this.scanning = false
    }
  }

  async read(id: string) {
    const pair = this.files.get(id)
    if (!pair) throw Error('Unknown recording. Refresh the list.')
    let run: Run
    try { run = await load(pair, id) }
    catch { throw Error('Recording changed or became unreadable. Refresh the list.') }

    const name = 'michigan18.json'
    try {
      const { stamp } = await inspect(pair.root, name)
      run.sections = sectionsFor(run, JSON.parse(await scopedRead(pair.root, name, stamp)))
      if (!run.sections.length) run.warnings.push('Section definitions do not match this course.')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        run.warnings.push('Section definitions are unreadable.')
    }
    return run
  }
}
