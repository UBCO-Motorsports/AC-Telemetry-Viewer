import { useRef, useState } from 'react'
import { references } from '../../../telemetry/compare'
import type { Catalog, Run, Summary } from '../../../telemetry/model'
import { contextLabel, format, trackKey, trackName } from '../../utils/format'
import { Button, ColourIndicator, Icon, Divider, Dropdown, IconButton, PanelHeader, StatusMessage } from '../ui'

export function TitleBar() {
  return (
    <header className="titleBar">
      <img src="./ubco-motorsports.png" alt="" draggable={false} width="731" height="189" />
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
  const [includeSynthetic, setIncludeSynthetic] = useState(!!current?.synthetic)
  const visible = reference && !includeSynthetic ? choices.filter(r => !r.synthetic) : choices
  return (
    <Dropdown
      label={reference ? 'Reference' : 'Selected run'}
      disabled={disabled || !choices.length}
      value={current?.id ?? ''}
      onChange={id => {
        if (id === 'show-synthetic') setIncludeSynthetic(true)
        else onChange(id)
      }}
      display={
        current ? (
          <>
            <ColourIndicator reference={reference} />
            {current.synthetic && <b className="synthetic">Synthetic</b>}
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
      {visible.map((s, i) => (
        <option key={s.id} value={s.id}>
          {s.synthetic ? 'Synthetic · ' : reference && i === 0 && 'Fastest · '}Run {number(s.id)} · {format(s.duration, 3)} s ·{' '}
          {contextLabel(s.context) && contextLabel(s.context) + ' · '}{new Date(s.saved).toLocaleString()} · {s.file}
        </option>
      ))}
      {visible.length < choices.length && <option value="show-synthetic">Show synthetic references…</option>}
    </Dropdown>
  )
}

function Recording({ run, reference = false }: { run: Run; reference?: boolean }) {
  return (
    <article>
      <h2><ColourIndicator reference={reference} />{reference ? 'Reference' : 'Active run'}</h2>
      <p>{run.synthetic && <b className="synthetic">Synthetic</b>} {run.file}</p>
      {run.context && <p>{contextLabel(run.context)}</p>}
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
  const tracks = new Map<string, Summary>()
  for (const r of catalog.runs) {
    const key = trackKey(r)
    if (!tracks.has(key) || (tracks.get(key)?.synthetic && !r.synthetic)) tracks.set(key, r)
  }
  const refs = run ? references(run, catalog.runs, true).sort((a, b) => Number(a.synthetic) - Number(b.synthetic)) : []
  const contexts = [run, reference].map((r, i) => r?.context &&
    <span key={r.id} className={i ? 'reference' : 'selected'}>{i ? 'Reference' : 'Active'} · {contextLabel(r.context)}</span>)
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
            onChange={(key) => {
              const next = tracks.get(key)
              if (next) choose(next.id)
            }}
          >
            {!run && <option value="">Select track</option>}
            {[...tracks].map(([key, first]) => (
              <option key={key} value={key}>
                {trackName(first)}{first.synthetic && ' · Synthetic'}
              </option>
            ))}
          </Dropdown>
          {run && (
            <>
              <RunSelector current={run} choices={group} number={number} disabled={busy} onChange={choose} />
              <RunSelector
                key={run.id}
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
                    <span className="finishLabel">{run.native ? 'Elapsed time difference' : 'Finish gap'}</span>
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
      {showRuns && contexts.some(Boolean) && <div className="runContext">{contexts}</div>}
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
