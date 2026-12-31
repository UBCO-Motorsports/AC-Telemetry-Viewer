import type { Run } from '../../../telemetry/model'
import type { Axis } from '../../../telemetry/compare'
import type { Range, Rows } from '../../utils/range'
import { format } from '../../utils/format'
import { Button, Dropdown, IconButton, Panel } from '../ui'
import { ChartCursor } from './ChartCursor'
import { TelemetryChart, TelemetryValue } from './TelemetryChart'
import type { ChannelLayout } from './useChannelLayout'
import { RowHandle } from './RowHandle'
import { ChannelInfo } from './ChannelInfo'

type Props = {
  run: Run
  reference?: Run
  layout: ChannelLayout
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
  const { run, reference, layout } = props
  const { order, collapsed, toggle, moveRow, showMath, setShowMath } = layout
  const list = order.filter((c) => (!c.comparisonOnly || (compared && axis === 'distance')) &&
    (!c.metric || run.metrics[c.metric] != null || reference?.metrics[c.metric] != null) && (!c.math || showMath))
  const open = list.filter((c) => !collapsed.includes(c.id))
  const last = open.at(-1)
  const row = rows[index]
  const position = format(row.at, 2) + (axis === 'time' ? ' s' : ' m')
  const gridTemplateRows = list.map((channel) => {
    if (collapsed.includes(channel.id)) return 'var(--stripHeight)'
    return channel === last ? 'minmax(var(--lastMin), var(--lastRow))' : 'minmax(var(--rowMin), 1fr)'
  }).join(' ')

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
          {compared && axis === 'time' && <span>Elapsed time</span>}
          {compared && axis === 'distance' && <span className="reference">{format(row.b?.time, 3)} s</span>}
          <output aria-live="off">{position}</output>
        </div>
      </div>
      <div className={open.some((c) => c.math) ? 'chartScroll expanded' : 'chartScroll'}>
        <div className="stack" style={{ gridTemplateRows }}>
          {list.map((channel, index) => {
            const folded = collapsed.includes(channel.id)
            return (
              <section
                className={folded ? 'channel collapsed' : 'channel'}
                key={channel.id}
                aria-label={channel.label}
              >
                <div className="channelLabel">
                  <RowHandle {...{ list, index, moveRow }} />
                  <TelemetryValue {...{ channel, row, selected, compared }} collapsed={folded} />
                  <div className="rowControls">
                    <IconButton
                      icon="visibility"
                      className="toggleChannel"
                      label={(folded ? 'Expand ' : 'Collapse ') + channel.label}
                      aria-expanded={!folded}
                      onClick={() => toggle(channel.id)}
                    />
                    {!folded && <ChannelInfo {...{ channel, run, reference }} />}
                  </div>
                </div>
                {!folded && (
                  <TelemetryChart {...{ channel, rows, range, axis }} comparing={!!compared} last={channel === last} />
                )}
              </section>
            )
          })}
          {last && <ChartCursor {...props} firstRow={list.indexOf(open[0]) + 1} lastRow={list.indexOf(last) + 2} />}
        </div>
      </div>
    </Panel>
  )
}
