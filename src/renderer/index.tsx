import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { align, references, splits, type Axis } from '../telemetry/compare'
import type { Catalog, Run, Summary, Viewer } from '../telemetry/model'
import { Charts, format } from './Charts'
import { CourseMap } from './Map'
import './style.css'

declare global { interface Window { viewer: Viewer } }

function label(r: Summary) {
  return new Date(r.saved).toLocaleString() + ' · ' + r.duration.toFixed(3) + ' s · ' + r.file
}

function Dashboard({ run, reference }: { run: Run, reference?: Run }) {
  const [axis, setAxis] = useState<Axis>(reference ? 'distance' : 'time')
  const [cursor, move] = useState(0)
  const rows = useMemo(() => align(run, reference, axis), [run, reference, axis])
  const index = Math.min(cursor, rows.length - 1)
  const point = rows[index]
  const [sections, other] = useMemo(() => [splits(run), reference ? splits(reference) : []], [run, reference])
  const warnings = [...run.warnings, ...(reference?.warnings.map(s => 'Reference · ' + s) ?? [])]
  return <>
    <div className="summary">
      <div><small>Selected run</small><strong>{format(run.duration, 3)} s</strong></div>
      <div><small>Reference</small><strong className="ref">{reference ? format(reference.duration, 3) + ' s' : '—'}</strong></div>
      <div><small>Finish gap</small><strong className="neutral">{reference ? format(run.duration - reference.duration, 3, true) + ' s' : '—'}</strong></div>
      <div className="identity"><h2>{run.track === 'michigan18_complete' ? 'Michigan 18' : run.track} {run.release && ' · v' + run.release}</h2>
        <small>{run.car} · {run.direction ?? 'Unknown direction'} · {run.length ? format(run.length, 3) + ' m' : 'Native timing'}</small>
      </div>
    </div>
    {warnings.length > 0 && <div className="notice">{warnings.join('  ·  ')}</div>}
    <main>
      <article>
        <div className="line toolbar">
          <h2>Telemetry</h2>
          {!reference && <div className="switch">{(['time', 'distance'] as const).map(value =>
            <button key={value} aria-pressed={axis === value}
              disabled={value === 'distance' && run.samples.every(s => s.distance == null)}
              onClick={() => { move(0); setAxis(value) }}>{value === 'time' ? 'Elapsed' : 'Distance'}</button>)}</div>}
          <output>{format(point?.at, 2)} {axis === 'distance' ? 'm' : 's'}</output>
        </div>
        <input type="range" aria-label="Chart cursor" min={0} max={rows.length - 1} value={index}
          onChange={e => move(Number(e.target.value))}/>
        <Charts rows={rows} index={index} move={move} axis={axis} comparing={!!reference}/>
      </article>
      <aside>
        <article>
          <div className="line"><h2>Course map</h2><small>{format(point?.a?.distance)} m</small></div>
          <CourseMap run={run} reference={reference} a={point?.a} b={point?.b}/>
          <div className="line times"><small>Elapsed</small><b>{format(point?.a?.time, 3)} s</b>
            {reference && <b className="ref">{format(point?.b?.time, 3)} s</b>}</div>
        </article>
        <article><h2>Mini-sectors</h2>
          {sections.length ? <table><thead><tr><th>Section</th><th>Run (s)</th>{reference && <th>Ref (s)</th>}</tr></thead>
            <tbody>{sections.map((s,i) => <tr key={i}><td>{s.name}</td><td>{format(s.seconds, 3)}</td>
              {reference && <td>{format(other[i]?.seconds, 3)}</td>}</tr>)}</tbody></table>
            : <p>No matching section definitions for this run.</p>}
          {sections.length > 0 && <small>— Crossing unavailable</small>}
        </article>
        <article><h2>Recording</h2><p>{run.file}</p>
          <small>{run.timing} · {run.source}<br/>Course {run.version ?? 'unknown'} · Layout {run.layout ?? 'unknown'}
          {run.layout === '' && 'default'}{run.session && ' · Session ' + run.session}{run.lap != null && ' · Lap ' + run.lap}</small>
        </article>
      </aside>
    </main>
  </>
}

function App() {
  const [catalog, setCatalog] = useState<Catalog>({ folder: '', runs: [], notices: [] })
  const [run, setRun] = useState<Run>()
  const [reference, setReference] = useState<Run>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const options = run ? references(run, catalog.runs) : []

  async function load(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() }
    catch { setError('The recording could not be read. Refresh the folder or choose another one.') }
    finally { setBusy(false) }
  }

  async function select(list: Catalog, id?: string) {
    setRun(undefined)
    setReference(undefined)
    if (!id) return
    const current = await window.viewer.read(id)
    setRun(current)
    const fastest = references(current, list.runs)[0]
    if (fastest) setReference(await window.viewer.read(fastest.id))
  }

  function refresh(pick = false) {
    return load(async () => {
      const next = await (pick ? window.viewer.chooseFolder() : window.viewer.discover())
      if (next) {
        setCatalog(next)
        await select(next, next.runs[0]?.id)
      }
    })
  }

  useEffect(() => { void refresh() }, [])
  return <>
    <header>
      <div className="mark" aria-hidden="true"><i/><i/><i/></div>
      <div><small>UBCO MOTORSPORTS</small><h1>AC Telemetry Viewer</h1></div>
      <div className="actions"><button disabled={busy} onClick={() => refresh(true)}>Choose folder</button>
        <button className="primary" disabled={busy} onClick={() => refresh()}>Refresh</button></div>
    </header>
    <div className="folder">{catalog.folder || 'Local recordings'} · {catalog.runs.length} complete</div>
    {error && <p role="alert" className="notice">{error}</p>}
    {catalog.notices.length > 0 && <details open={!catalog.runs.length}>
      <summary>Recording notices ({catalog.notices.length})</summary>
      {catalog.notices.map((s,i) => <p key={i}>{s}</p>)}</details>}
    {catalog.runs.length > 0 && <div className="selectors">
      <label>Selected run<select disabled={busy} value={run?.id ?? ''} onChange={e => load(() => select(catalog, e.target.value))}>
        {!run && <option value="">Select a recording</option>}
        {catalog.runs.map(r => <option key={r.id} value={r.id}>{label(r)}</option>)}
      </select></label>
      <label>Reference<select disabled={busy || !options.length} value={reference?.id ?? ''}
        onChange={e => { const id = e.target.value; void load(async () => setReference(id ? await window.viewer.read(id) : undefined)) }}>
        <option value="">{options.length ? 'Single run · elapsed time' : 'No earlier compatible recording'}</option>
        {options.map((r,i) => <option key={r.id} value={r.id}>{i === 0 && 'Fastest · '}{label(r)}</option>)}
      </select></label>
    </div>}
    {busy ? <article role="status">Checking recordings…</article> : run ?
      <Dashboard key={run.id + reference?.id} run={run} reference={reference}/> :
      <article className="empty"><h2>No complete recordings available</h2>
        <p>Choose the folder containing your saved CSV and matching JSON. After the Recorder confirms a save, click Refresh.</p>
        <button onClick={() => refresh(true)}>Choose recordings folder</button>
      </article>}
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
