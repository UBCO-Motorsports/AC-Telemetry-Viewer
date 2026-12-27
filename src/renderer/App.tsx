import { Activity, useEffect, useState } from 'react'
import { references } from '../telemetry/compare'
import type { Catalog, Run, Viewer } from '../telemetry/model'
import { TitleBar, Toolbar, type View } from './components/layout/Toolbar'
import { Dashboard } from './components/layout/Dashboard'
import { Button, EmptyState, StatusMessage } from './components/ui'
import { LiveView } from './components/live/LiveView'
import { HistoryView } from './components/history/HistoryView'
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
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<View>('runs')

  async function load(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch {
      setError('The recording could not be read. Refresh the folder or choose another one.')
    } finally {
      setBusy(false)
    }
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

  useEffect(() => {
    void refresh()
    return window.viewer.onActivate(() => {
      void refresh()
    })
  }, [])
  const group = catalog.runs.filter((r) => run && trackKey(run) === trackKey(r))
  const numbered = catalog.runs.filter(
    (r) => run && r.track === run.track && r.layout === run.layout && r.version === run.version
  )
  const ids = new Map(numbered.map((r, i) => [r.id, String(numbered.length - i).padStart(2, '0')]))
  const number = (id: string) => ids.get(id) ?? '—'
  const selected = run ? number(run.id) : ''
  const ref = reference && number(reference.id)
  return (
    <>
      <TitleBar />
      <Toolbar
        {...{ catalog, run, reference, group, number, busy, refresh, panel, setPanel }}
        choose={(id) => load(() => select(catalog, id))}
        compare={(id) => load(async () => setReference(id ? await window.viewer.read(id) : undefined))}
      />
      {error && <StatusMessage error>{error}</StatusMessage>}
      {panel === 'live' && <LiveView />}
      <Activity mode={panel === 'history' ? 'visible' : 'hidden'}>
        <HistoryView
          catalog={catalog}
          busy={busy}
          onOpen={(id) => {
            setPanel('runs')
            void load(() => select(catalog, id))
          }}
        />
      </Activity>
      <Activity mode={panel === 'runs' ? 'visible' : 'hidden'}>
        {busy ? (
          <StatusMessage>Checking recordings…</StatusMessage>
        ) : run ? (
          <Dashboard key={run.id + reference?.id} {...{ run, reference, selected, compared: ref }} />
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
