import { useRef } from 'react'
import { references } from '../../../telemetry/compare'
import type { Catalog, Run, Summary } from '../../../telemetry/model'
import { format, trackKey, trackName } from '../../utils/format'
import { Button, ColourIndicator, Icon, Divider, Dropdown, IconButton, PanelHeader, StatusMessage } from '../ui'

export function TitleBar() {
  return (
    <header className="titleBar">
      <svg aria-hidden="true" viewBox="0 0 72 22">
        <path fill="var(--runSelected)" d="M0 1h6l18 20h-6zm13 0h6l18 20h-6zm13 0h6l18 20h-6z" />
        <path fill="currentColor" d="M40 1h32l-5 6H45zm9 9h15l-5 6h-5z" />
      </svg>
      <strong>UBCO MOTORSPORTS</strong>
      <Divider />
      <h1>AC Telemetry Viewer</h1>
    </header>
  )
}

const views = {
  runs: 'Run comparison',
  live: 'Live',
  history: 'Lap history'
} as const

export type View = keyof typeof views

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
  panel: View
  setPanel: (panel: View) => void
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
            {reference && <span className="refLabel">(Ref)</span>}
            <span className="number">{format(current.duration, 3)} s</span>
          </>
        ) : (
          reference && choices.length ? 'Compare with\u2026' : 'Single run'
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

function Recording({ run, reference = false }: { run: Run; reference?: boolean }) {
  return (
    <article>
      <h2><ColourIndicator reference={reference} />{reference ? 'Reference' : 'Active run'}</h2>
      <p>{run.file}</p>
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
  const showRuns = panel === 'runs' && tracks.size > 0
  const info = (
    <Button
      className={warn ? 'hasWarning' : undefined}
      aria-label="Recording information and notices"
      title="View the recordings folder, run details and file notices"
      onClick={() => dialog.current?.showModal()}
    >
      <Icon name={warn ? 'warning' : 'info'} /> Recording info
    </Button>
  )
  return (
    <div className="toolbar">
      <nav className="actions" aria-label="Viewer controls">
        <Dropdown
          label="View"
          value={panel}
          onChange={(value) => setPanel(value as View)}
          display={<><Icon name="views" />{views[panel]}</>}
        >
          {Object.entries(views).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Dropdown>
        <Divider />
        <Button
          title="Choose the folder containing your saved CSV recordings and matching JSON files"
          disabled={busy}
          onClick={() => refresh(true)}
        >
          <Icon name="folder_open" /> Choose recordings folder
        </Button>
        <Button
          title="Rescan the current folder and open the newest complete run"
          disabled={busy}
          onClick={() => refresh()}
        >
          <Icon name="refresh" /> Refresh and load latest run
        </Button>
        {!showRuns && info}
      </nav>
      {showRuns && (
        <div className="runTools" role="group" aria-label="Run selection">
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
              <RunSelector current={run} choices={group} number={number} disabled={busy} onChange={choose} />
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
                    <span className="finishLabel">Finish gap</span>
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
          {info}
        </div>
      )}
      <dialog ref={dialog} aria-label="Recording information">
        <PanelHeader title="Recording information">
          <IconButton label="Close" icon="close" onClick={() => dialog.current?.close()} />
        </PanelHeader>
        <article>
          <h2>{catalog.runs.length} complete · {catalog.incomplete.length} incomplete</h2>
          <p>{catalog.folder || 'No folder selected'}</p>
        </article>
        {run && <Recording run={run} />}
        {reference && <Recording run={reference} reference />}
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
