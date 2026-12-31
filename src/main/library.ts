import { randomUUID } from 'node:crypto'
import { readFile, readdir, realpath, mkdir, writeFile, rename, unlink } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { inspect, scopedRead } from './files'
import { parseRun, sectionsFor } from '../telemetry/parse'
import type { Catalog, Run } from '../telemetry/model'

function settingsHome(local: string) {
  return join(local, 'UBCO Motorsports', 'Michigan Telemetry')
}

async function settings(path: string) {
  const raw = await readFile(path, 'utf8')
  const data = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid settings')
  return data
}

export async function recorderFolder(local?: string) {
  if (!local) throw Error('Windows local app data is unavailable.')
  let invalid = false
  for (const name of ['direct-settings.json', 'settings.json']) {
    try {
      const data = await settings(join(settingsHome(local), name))
      if ((name === 'direct-settings.json' || data.schema_version === 1) &&
          typeof data.recordings_dir === 'string' && isAbsolute(data.recordings_dir)) return data.recordings_dir
      invalid = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') invalid = true
    }
  }
  throw Error(invalid ? 'Recorder settings do not specify a valid recordings folder.' : 'Recorder settings are missing.')
}

async function saveFolder(local: string, folder: string) {
  const home = settingsHome(local)
  await mkdir(home, { recursive: true })
  const path = join(home, 'direct-settings.json')
  const data = await settings(path).catch(async error => {
    if (error.code !== 'ENOENT') throw error
    const legacy = await settings(join(home, 'settings.json')).catch(() => ({}))
    return typeof legacy.game === 'string' ? { game: legacy.game } : {}
  })
  const tmp = path + '.' + randomUUID()
  try {
    await writeFile(tmp, JSON.stringify({ ...data, recordings_dir: folder }), { flag: 'wx' })
    await rename(tmp, path)
  } finally {
    await unlink(tmp).catch(() => {})
  }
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
  private transientFolder?: string
  private files = new Map<string, Pair>()
  private scans: Promise<unknown> = Promise.resolve()

  constructor(private readonly local?: string) {}

  async discover(folder?: string): Promise<Catalog> {
    // Serialize scans so an activation cannot replace the IDs of a newer catalog.
    const scan = this.scans.then(() => this.scan(folder))
    this.scans = scan.catch(() => {})
    return scan
  }

  private async scan(folder?: string): Promise<Catalog> {
    this.files.clear()
    const catalog: Catalog = { folder: '', runs: [], incomplete: [], notices: [] }
    try {
      let path: string
      try { path = folder ?? this.transientFolder ?? await recorderFolder(this.local) }
      catch (error) {
        catalog.notices.push((error as Error).message + ' Choose a folder to continue.')
        return catalog
      }

      catalog.folder = path
      const root = await realpath(path)
      const names = await readdir(root)
      catalog.folder = root
      if (folder) {
        if (!this.local) this.transientFolder = root
        else {
          try { await saveFolder(this.local, root) }
          catch { catalog.notices.push('Could not save the folder choice. Check direct-settings.json and folder access.') }
        }
      }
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
      catalog.notices.push('Cannot open the recordings folder ' + catalog.folder + '. Choose a readable folder.')
      return catalog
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
