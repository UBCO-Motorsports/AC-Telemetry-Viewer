import { useMemo, useState } from 'react'
import type { Catalog } from '../../../telemetry/model'
import { buildStints, lapRows, stintTrends, stintsCompatible, type Stint, type Trend } from '../../../telemetry/stints'
import { contextLabel, format, trackName } from '../../utils/format'
import { Button, ColourIndicator, Dropdown, EmptyState, Panel, PanelHeader, StatusMessage } from '../ui'
import './history.css'

type Series = { stint: Stint; trend: Trend; className: 'selected' | 'reference' }

function stintLabel(stint: Stint) {
  return trackName(stint.runs[0]) + ' · ' + stint.car + ' · ' + (stint.session ?? 'Unknown session')
}

function StintPicker({ label, choices, value, change, reference = false }: {
  label: string
  choices: Stint[]
  value?: Stint
  change: (id: string) => void
  reference?: boolean
}) {
  return (
    <div className="stintField">
      <span><ColourIndicator reference={reference} />{label}</span>
      <Dropdown
        label={label}
        value={value?.id ?? ''}
        disabled={!choices.length}
        onChange={change}
        display={value ? trackName(value.runs[0]) + ' · ' + (value.session?.slice(0, 8) ?? 'Unknown session') : 'No compatible stint'}
      >
        {choices.length ? choices.map((s) => (
          <option key={s.id} value={s.id}>{stintLabel(s)} · {s.runs.length} lap(s)</option>
        )) : <option value="">No compatible stint</option>}
      </Dropdown>
    </div>
  )
}

function TrendPlot({ series, label }: { series: Series[]; label: string }) {
  const width = 360, height = 122, left = 60, right = 30, top = 12, bottom = 24
  const values = series.flatMap((s) => s.trend.points.map((p) => p.value)).filter((v): v is number => v !== null)
  const min = Math.min(...values), max = Math.max(...values)
  const lo = min === max ? min - 1 : min
  const hi = min === max ? max + 1 : max
  const maxIndex = Math.max(0, ...series.map((s) => s.trend.points.length - 1))
  const x = (i: number) => left + (maxIndex ? i / maxIndex : 0.5) * (width - left - right)
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom)
  const labels = series.reduce((longest, s) => s.trend.points.length > longest.length ? s.trend.points : longest, series[0].trend.points)
  const step = Math.max(1, Math.ceil(labels.length / 6))
  return (
    <svg className="trendPlot" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={label}>
      {[top, (top + height - bottom) / 2].map((at) =>
        <line key={at} x1={left} y1={at} x2={width - right} y2={at} className="trendAxis" />
      )}
      <line x1={left} y1={height - bottom} x2={width - right} y2={height - bottom} className="trendAxis" />
      <text x={left - 6} y={top + 4} textAnchor="end" className="trendLabel">{format(hi, 1)}</text>
      <text x={left - 6} y={height - bottom} textAnchor="end" className="trendLabel">{format(lo, 1)}</text>
      {series.map((s) => {
        let pen = false
        let d = ''
        s.trend.points.forEach((p, i) => {
          if (p.value === null) { pen = false; return }
          d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.value).toFixed(1)
          pen = true
        })
        return (
          <g key={s.className + s.stint.id}>
            {d && <path d={d} className={'trendLine ' + s.className} />}
            {s.trend.points.map((p, i) =>
              p.value === null ? null : (
                <circle key={p.id} cx={x(i)} cy={y(p.value)} r="3" className={'trendPoint ' + s.className} />
              )
            )}
          </g>
        )
      })}
      {labels.map((p, i) => i % step === 0 && (
        <text key={p.id} x={x(i)} y={height - 7} textAnchor="middle" className="trendLabel">{p.label}</text>
      ))}
    </svg>
  )
}

function Values({ series }: { series: Series[] }) {
  return (
    <ul className="trendValues">
      {series.map((s) => (
        <li key={s.stint.id}>
          <em className={s.className}>{s.className === 'reference' ? 'Comparison' : 'Stint A'}</em>{' '}
          {s.trend.points.map((p) => p.label + ': ' + format(p.value, 3) + ' ' + s.trend.unit).join(' · ')}
        </li>
      ))}
    </ul>
  )
}

function MetricCard({ series }: { series: Series[] }) {
  const first = series[0].trend
  const available = series.some((s) => s.trend.available)
  return (
    <article className="metricCard">
      <header>
        <h3>{first.label} <span>({first.unit})</span></h3>
        {available && <p>{first.summary}</p>}
      </header>
      {available ? (
        <TrendPlot series={series.filter((s) => s.trend.available)} label={first.label + ' trend'} />
      ) : (
        <p className="unavailable">Unavailable for these laps.</p>
      )}
      {available && <Values series={series} />}
    </article>
  )
}

export function HistoryView({ catalog, busy, onOpen }: {
  catalog: Catalog
  busy: boolean
  onOpen: (id: string) => void
}) {
  const stints = useMemo(() => buildStints(catalog.runs), [catalog.runs])
  const synthetic = catalog.runs.filter(r => r.synthetic)
  const examples = synthetic.length > 0 && (
    <article className="incompleteCard">
      <h3>Synthetic runs</h3>
      {synthetic.map(r => (
        <p key={r.id}>
          <b className="synthetic">Synthetic</b> {r.file} {contextLabel(r.context)}{' '}
          <Button aria-label={'Open synthetic run ' + r.file} onClick={() => onOpen(r.id)}>Open</Button>
        </p>
      ))}
    </article>
  )
  const [selectedId, setSelectedId] = useState('')
  const [comparedId, setComparedId] = useState('')
  const selected = stints.find((s) => s.id === selectedId) ?? stints[0]
  if (busy) {
    return (
      <main className="history emptyHistory">
        <Panel label="Lap history" className="historyList"><StatusMessage>Checking recordings…</StatusMessage></Panel>
      </main>
    )
  }
  if (!selected) {
    return (
      <main className="history emptyHistory">
        <Panel label="Lap history" className="historyList">
          <EmptyState>
            {examples || <>
              <h2>No complete recordings available</h2>
              <StatusMessage>Choose the folder with saved Recorder runs, then refresh.</StatusMessage>
            </>}
            {catalog.incomplete.length > 0 && (
              <article className="incompleteCard">
                <h3>Incomplete attempts</h3>
                {catalog.incomplete.map((item) => (
                  <StatusMessage key={item.file}>{item.file} · {item.reason}</StatusMessage>
                ))}
              </article>
            )}
          </EmptyState>
        </Panel>
      </main>
    )
  }
  const refs = stints.filter((s) => s.id !== selected.id && stintsCompatible(selected, s))
  const compared = refs.find((s) => s.id === comparedId) ?? refs[0]
  const trendsA = stintTrends(selected)
  const trendsB = compared ? stintTrends(compared) : []
  function seriesFor(metric: Trend['metric']): Series[] {
    const list: Series[] = [{ stint: selected, trend: trendsA.find((t) => t.metric === metric)!, className: 'selected' }]
    if (compared) list.push({ stint: compared, trend: trendsB.find((t) => t.metric === metric)!, className: 'reference' })
    return list
  }
  return (
    <main className="history">
      <Panel label="Lap history" className="historyList">
        <PanelHeader title="Sessions and laps">
          <span className="historyCount">{catalog.runs.length} complete · {catalog.incomplete.length} incomplete</span>
        </PanelHeader>
        <div className="stintList" tabIndex={0} aria-label="Sessions">
          {examples}
          {stints.map((stint) => {
            const active = stint.id === selected.id
            return (
              <article key={stint.id} className={'stintCard' + (active ? ' active' : '')}>
                <Button
                  className="stintSelect"
                  aria-pressed={active}
                  onClick={() => { setSelectedId(stint.id); setComparedId('') }}
                >
                  <strong>{trackName(stint.runs[0])}</strong>
                  <time dateTime={new Date(stint.runs[0].saved).toISOString()}>{new Date(stint.runs[0].saved).toLocaleString()}</time>
                  <span title={stint.session ?? undefined}>{stint.car} · Session {stint.session?.slice(0, 8) ?? 'unknown'}</span>
                  <span>{stint.comparable ? 'Comparable' : 'Single run only'}</span>
                </Button>
                <table aria-label={'Laps in session ' + (stint.session ?? 'unknown')}>
                  <thead>
                    <tr><th>Lap / run</th><th>Time (s)</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {lapRows(stint).map((row) => (
                      <tr key={row.id} className="lapRow">
                        <td>{row.lap !== null ? 'Lap ' + row.lap : row.runNumber !== null ? 'Run ' + row.runNumber : '—'}</td>
                        <td className="number">{format(row.duration, 3)}</td>
                        <td>{row.status}{row.context && <div>{contextLabel(row.context)}</div>}</td>
                        <td><Button aria-label={'Open ' + row.file} onClick={() => onOpen(row.id)}>Open</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            )
          })}
          {catalog.incomplete.length > 0 && (
            <article className="incompleteCard">
              <h3>Incomplete attempts</h3>
              <table aria-label="Incomplete attempts">
                <thead><tr><th>File</th><th>Status</th><th>Detail</th></tr></thead>
                <tbody>
                  {catalog.incomplete.map((attempt, i) => (
                    <tr key={i} className="incompleteRow">
                      <td>{attempt.file}</td>
                      <td>Incomplete</td>
                      <td>{attempt.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          )}
        </div>
      </Panel>
      <Panel label="Stint comparison" className="stintCompare">
        <PanelHeader title="Stint comparison" />
        <div className="historyBody" tabIndex={0} aria-label="Stint trends">
          <div className="stintPickers">
            <StintPicker label="Stint A" choices={stints} value={selected}
              change={(id) => { setSelectedId(id); setComparedId('') }} />
            <StintPicker label="Comparison stint" choices={refs} value={compared} change={setComparedId} reference />
          </div>
          {!refs.length && (
            <p className="historyNote">
              No compatible stint for comparison. Stints must match track, layout, release, course version, profile, car, direction, timing basis and distance scale where applicable.
            </p>
          )}
          <article className="metricCard mainTrend">
            <header>
              <h3>Lap time <span>(s)</span></h3>
              <p>Recorded lap or run time</p>
            </header>
            <TrendPlot series={seriesFor('lap_time')} label="Lap time trend" />
            <Values series={seriesFor('lap_time')} />
          </article>
          <div className="metricGrid">
            {(['tire_temp', 'brake_temp', 'suspension_load'] as const).map((metric) => (
              <MetricCard key={metric} series={seriesFor(metric)} />
            ))}
          </div>
        </div>
      </Panel>
    </main>
  )
}
