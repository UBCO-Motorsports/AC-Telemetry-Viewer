import { Activity, useEffect, useRef, useState } from 'react'
import { useChannelLayout } from './components/telemetry/useChannelLayout'
import type { Catalog, Run, Viewer } from '../telemetry/model'
import { TitleBar, Toolbar, type View } from './components/layout/Toolbar'
import { Dashboard } from './components/layout/Dashboard'
import { Button, EmptyState, StatusMessage } from './components/ui'
import { LiveView } from './components/live/LiveView'
import { HistoryView } from './components/history/HistoryView'
import { confirmComparison } from '../telemetry/compare'
import { trackKey } from './utils/format'

declare global {
  interface Window {
    viewer: Viewer
  }
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog>({ folder: '', runs: [], incomplete: [], notices: [] })
  const [run, setRun] = useState<Run>()
  const [reference, setReference] = useState<Run>()
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<{ message: string; retry: () => void }>()
  const request = useRef(0)
  const layout = useChannelLayout()
  const [panel, setPanel] = useState<View>('runs')

  async function load(action: (current: () => boolean) => Promise<void>, message: string) {
    const id = ++request.current
    const current = () => id === request.current
    setBusy(true)
    setFailure(undefined)
    try {
      await action(current)
    } catch {
      if (current()) setFailure({ message, retry: () => void load(action, message) })
    } finally {
      if (current()) setBusy(false)
    }
  }

  function select(id: string, compare = false, refreshed?: Catalog) {
    setPanel('runs')
    return load(async current => {
      let next: Run | undefined
      try {
        next = id ? await window.viewer.read(id) : undefined
      } catch (error) {
        // A scan invalidates the old file IDs. Keep the new catalog available for another selection.
        if (current() && refreshed) {
          setCatalog(refreshed)
          setRun(undefined)
          setReference(undefined)
        }
        throw error
      }
      if (!current()) return
      if (refreshed) setCatalog(refreshed)
      if (compare) {
        if (!next || (run && confirmComparison(run, next, message => window.confirm(message)))) setReference(next)
      } else {
        setRun(next)
        setReference(undefined)
      }
    }, 'Could not read this recording. Retry or refresh the folder.')
  }

  function refresh(pick = false) {
    setPanel('runs')
    return load(async current => {
      const next = await (pick ? window.viewer.chooseFolder() : window.viewer.discover())
      if (!next || !current()) return
      const latest = next.runs.find(r => !r.synthetic)
      await select(latest?.id ?? '', false, next)
    }, 'Could not scan the recordings folder. Retry or choose another folder.')
  }

  useEffect(() => {
    void refresh()
    return window.viewer.onActivate(() => { void refresh() })
  }, [])
  const group = catalog.runs.filter(r => run && trackKey(run) === trackKey(r))
  const ids = new Map(group.map((r, i) => [r.id, String(group.length - i).padStart(2, '0')]))
  const number = (id: string) => ids.get(id) ?? '—'
  const selected = run ? number(run.id) : ''
  const ref = reference && number(reference.id)
  return (
    <>
      <TitleBar />
      <Toolbar
        {...{ catalog, run, reference, group, number, busy, refresh, panel, setPanel }}
        choose={(id) => select(id)}
        compare={(id) => select(id, true)}
      />
      <span role="status" className="viewStatus">
        {panel === 'runs' ? 'Run comparison' : panel === 'history' ? 'Lap history' : 'Live telemetry'}
      </span>
      {failure && <StatusMessage error>{failure.message} <Button onClick={failure.retry}>Retry</Button></StatusMessage>}
      {panel === 'live' && <LiveView />}
      <Activity mode={panel === 'history' ? 'visible' : 'hidden'}>
        <HistoryView
          catalog={catalog}
          busy={busy}
          onOpen={id => void select(id)}
        />
      </Activity>
      <Activity mode={panel === 'runs' ? 'visible' : 'hidden'}>
        {busy ? (
          <StatusMessage>Checking recordings…</StatusMessage>
        ) : run ? (
          <Dashboard key={run.id + reference?.id} {...{ run, reference, selected, compared: ref, layout }} />
        ) : failure ? null : catalog.runs.length ? (
          <EmptyState>
            <h2>Choose a run</h2>
            <StatusMessage>Synthetic runs are excluded from automatic selection.</StatusMessage>
            {catalog.runs.map(r => <Button key={r.id} onClick={() => select(r.id)}>Synthetic · {r.file}</Button>)}
          </EmptyState>
        ) : (
          <EmptyState>
            <h2>No complete recordings available</h2>
            {catalog.notices.slice(0, 2).map((note, i) => (
              <StatusMessage key={i}>{note}</StatusMessage>
            ))}
            <StatusMessage>
              Choose the folder with your CSV and matching JSON. Refresh after the Recorder finishes saving.
            </StatusMessage>
            <Button onClick={() => refresh(true)}>Choose recordings folder</Button>
          </EmptyState>
        )}
      </Activity>
    </>
  )
}
