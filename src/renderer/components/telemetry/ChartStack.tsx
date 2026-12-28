import { useState } from 'react'
import type { Axis } from '../../../telemetry/compare'
import type { Range, Rows } from '../../utils/range'
import { format } from '../../utils/format'
import { Button, Dropdown, EmptyState, Panel } from '../ui'
import { ChartCursor } from './ChartCursor'
import { TelemetryChart, TelemetryValue } from './TelemetryChart'
import { channels } from './channels'

type Props = {
  axis: Axis
  rows: Rows
  range: Range
  index: number
  move: (index: number) => void
  selected: string
  compared?: string
  distance: boolean
  setAxis: (axis: Axis) => void
  preview?: Range
  highlight: (range?: Range) => void
  zoom: (range: Range) => void
}

export function ChartStack(props: Props) {
  const { axis, rows, range, index, selected, compared, distance, setAxis } = props
  const [showMath, setShowMath] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  const available = channels.filter((c) => (!c.comparisonOnly || compared) && (!c.math || showMath))
  const list = available.filter((c) => !hidden.includes(c.id))
  const removed = available.filter((c) => hidden.includes(c.id))
  const row = rows[index]
  const position = format(row.at, 2) + (axis === 'time' ? ' s' : ' m')
  const restore = (id: string) => setHidden((ids) => ids.filter((key) => id !== 'all' && key !== id))

  // Reserve space for the bottom axis while allowing a single channel to fill the panel.
  const gridTemplateRows = list.length > 1
    ? `repeat(${list.length - 1}, minmax(0, 1fr)) minmax(0, var(--lastRow))`
    : 'minmax(0, 1fr)'
  const calculated = list.some((channel) => channel.math)

  return (
    <Panel label="Telemetry" className="telemetry">
      <div className="chartHeader panelHeader">
        <div className="chartActions">
          <Button
            aria-pressed={showMath}
            title="Show derived math channels"
            onClick={() => setShowMath((value) => !value)}
          >
            Calculated channels
          </Button>
          {removed.length > 0 && (
            <Dropdown label="Restore hidden channels" value="" display={'Show (' + removed.length + ')'} onChange={restore}>
              <option value="" disabled>Hidden channels</option>
              {removed.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              <option value="all">Show all</option>
            </Dropdown>
          )}
        </div>
        <h2>Telemetry</h2>
        <div className="chartPosition">
          {!compared && (
            <Dropdown
              label="Horizontal axis"
              display={axis === 'time' ? 'Elapsed' : 'Distance'}
              value={axis}
              disabled={!distance}
              onChange={(value) => setAxis(value as Axis)}
            >
              <option value="time">Elapsed time (s)</option>
              <option value="distance" disabled={!distance}>Distance (m)</option>
            </Dropdown>
          )}
          {axis === 'distance' && <span className="selected">{format(row.a?.time, 3)} s</span>}
          {compared && <span className="reference">{format(row.b?.time, 3)} s</span>}
          <output aria-live="off">{position}</output>
        </div>
      </div>
      {list.length ? (
        <div className={calculated ? 'chartScroll expanded' : 'chartScroll'}>
          <div className="stack" style={{ gridTemplateRows, minHeight: calculated ? list.length * 98 + 'px' : undefined }}>
            {list.map((channel, i) => (
              <section className="channel" key={channel.id} aria-label={channel.label}>
                <TelemetryValue
                  {...{ channel, row, selected, compared }}
                  hide={() => setHidden((ids) => [...ids, channel.id])}
                />
                <TelemetryChart
                  {...{ channel, rows, range, axis }}
                  comparing={!!compared}
                  last={i === list.length - 1}
                />
              </section>
            ))}
            <ChartCursor {...props} />
          </div>
        </div>
      ) : (
        <EmptyState>
          <h2>All channels hidden</h2>
          <Button onClick={() => restore('all')}>Show all channels</Button>
        </EmptyState>
      )}
    </Panel>
  )
}
