import { useRef } from 'react'
import { references } from '../../../telemetry/compare'
import type { Catalog, Run, Summary } from '../../../telemetry/model'
import { format, trackKey, trackName } from '../../utils/format'
import { Button, ColourIndicator, Divider, Dropdown, IconButton, PanelHeader, StatusMessage } from '../ui'

export function TitleBar() {
  return (
    <header className="titleBar">
      <svg aria-hidden="true" viewBox="0 0 72 22">
        <path fill="var(--runSelected)" d="M0 1h6l18 20h-6zm13 0h6l18 20h-6zm13 0h6l18 20h-6z" />
        <path fill="currentColor" d="M40 1h32l-5 6H45zm9 9h15l-5 6h-5z" />
      </svg>
      <Divider />
      <strong>UBCO MOTORSPORTS</strong>
      <Divider />
      <h1>AC Telemetry Viewer</h1>
    </header>
  )
}

type Props = {
  catalog: Catalog
  run?: Run
  reference?: Run
  group: Summary[]
  busy: boolean
  number: (id: string) => string
  choose: (id: string) => void
  compare: (id: string) => void
  refresh: (pick?: boolean) => void
  panel: 'runs' | 'live' | 'history'
  setPanel: (panel: 'runs' | 'live' | 'history') => void
}

function RunSelector({
  current,
  choices,
  number,
  disabled,
  onChange,
  reference = false
}: {
  current?: Run
  choices: Summary[]
  number: Props['number']
  disabled: boolean
  onChange: Props['choose']
  reference?: boolean
}) {
  return (
    <Dropdown
      label={reference ? 'Reference' : 'Selected run'}
      disabled={disabled || !choices.length}
      value={current?.id ?? ''}
      onChange={onChange}
      display={
        current ? (
          <>
            <ColourIndicator reference={reference} />
            Run {number(current.id)}
            {reference && ' (Ref)'}
            <span className="number">{format(current.duration, 3)} s</span>
          </>
        ) : (
          'Single run'
        )
      }
    >
      {reference && (
        <option value="">
          {choices.length ? 'Single run · elapsed time' : 'No earlier compatible recording'}
        </option>
      )}
      {choices.map((s, i) => (
        <option key={s.id} value={s.id}>
          {reference && i === 0 && 'Fastest · '}Run {number(s.id)} · {format(s.duration, 3)} s ·{' '}
          {new Date(s.saved).toLocaleString()} · {s.file}
        </option>
      ))}
    </Dropdown>
  )
}

function Recording({ run }: { run: Run }) {
  return (
    <article>
      <h2>{run.file}</h2>
      <p>
        {trackName(run)} · {run.car} · {run.direction ?? 'Unknown direction'} ·{' '}
        {run.length ? format(run.length, 3) + ' m' : 'Native timing'}
      </p>
      <p>
        {run.timing} · {run.source} · Course {run.version ?? 'unknown'} · Layout{' '}
        {run.layout === '' ? 'default' : (run.layout ?? 'unknown')}
        {run.session && ' · Session ' + run.session}
        {run.lap != null && ' · Lap ' + run.lap}
      </p>
      {run.warnings.map((w) => (
        <StatusMessage key={w}>{w}</StatusMessage>
      ))}
    </article>
  )
}

export function Toolbar({ catalog, run, reference, group, number, busy, refresh, choose, compare, panel, setPanel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tracks = new Map(catalog.runs.map((r) => [trackKey(r), trackName(r)]))
  const refs = run ? references(run, catalog.runs) : []
  const warn = catalog.notices.length || run?.warnings.length || reference?.warnings.length
  return (
    <div className="toolbar">
      {tracks.size > 0 && (
        <>
          <Dropdown
            label="Track and version"
            display={run ? trackName(run) : 'Select track'}
            value={run ? trackKey(run) : ''}
            disabled={busy}
            onChange={(key) => choose(catalog.runs.find((r) => trackKey(r) === key)!.id)}
          >
            {!run && <option value="">Select track</option>}
            {[...tracks].map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Dropdown>
          {run && (
            <>
              <Divider />
              <RunSelector current={run} choices={group} number={number} disabled={busy} onChange={choose} />
              <Divider />
              <RunSelector
                current={reference}
                choices={refs}
                number={number}
                disabled={busy}
                onChange={compare}
                reference
              />
              <Divider />
              <span className="finish" title="Selected time minus reference time. Positive means slower.">
                {reference ? (
                  <>
                    Finish gap{' '}
                    <strong className="number">{format(run.duration - reference.duration, 3, true)} s</strong>
                  </>
                ) : refs.length ? (
                  'Single run'
                ) : (
                  'No compatible reference'
                )}
              </span>
            </>
          )}
        </>
      )}
      <div className="actions">
        <Button aria-pressed={panel === 'live'} title="Live telemetry" onClick={() => setPanel(panel === 'live' ? 'runs' : 'live')}>
          {panel === 'live' ? 'Recordings' : 'Live'}
        </Button>
        <Button aria-pressed={panel === 'history'} title="Lap history" onClick={() => setPanel(panel === 'history' ? 'runs' : 'history')}>
          {panel === 'history' ? 'Recordings' : 'Lap history'}
        </Button>
        <IconButton label="Choose folder" icon="folder_open" disabled={busy} onClick={() => refresh(true)} />
        <IconButton label="Refresh" icon="refresh" disabled={busy} onClick={() => refresh()} />
        <IconButton
          label="Recording information and notices"
          icon={warn ? 'warning' : 'info'}
          className={warn ? 'selected' : ''}
          onClick={() => dialog.current?.showModal()}
        />
      </div>
      <dialog ref={dialog} aria-label="Recording information">
        <PanelHeader title="Recording information">
          <IconButton label="Close" icon="close" onClick={() => dialog.current?.close()} />
        </PanelHeader>
        <article>
          {catalog.folder || 'Local recordings'} · {catalog.runs.length} complete
        </article>
        {run && <Recording run={run} />}
        {reference && <Recording run={reference} />}
        <article>
          <h2>Recording notices ({catalog.notices.length})</h2>
          {catalog.notices.map((s, i) => (
            <StatusMessage key={i}>{s}</StatusMessage>
          ))}
        </article>
      </dialog>
    </div>
  )
}
