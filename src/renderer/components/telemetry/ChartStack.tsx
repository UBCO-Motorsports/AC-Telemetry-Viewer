import { useState } from 'react'
import type { Axis } from '../../../telemetry/compare'
import { clamp, nearest, type Range, type Rows } from '../../utils/range'
import { format } from '../../utils/format'
import { Button, Panel } from '../ui'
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
}

export function ChartStack({ axis, rows, range, index, move, selected, compared, distance, setAxis }: Props) {
  const [showMath, setShowMath] = useState(false)
  const list = channels.filter((c) => (!c.comparisonOnly || compared) && (!c.math || showMath))
  // Leave room for the shared horizontal axis in the final channel.
  const gridTemplateRows = `repeat(${list.length - 1}, minmax(0, 1fr)) minmax(0, var(--lastRow))`
  const row = rows[index]
  const ratio = (row.at - range[0]) / (range[1] - range[0])
  const position = format(row.at, 2) + (axis === 'time' ? ' s' : ' m')
  const start = nearest(rows, range[0]),
    end = nearest(rows, range[1])
  return (
    <Panel label="Telemetry" className="telemetry">
      <div className="chartHeader panelHeader">
        {!compared &&
          (['time', 'distance'] as const).map((key) => (
            <Button
              key={key}
              disabled={key === 'distance' && !distance}
              aria-pressed={axis === key}
              onClick={() => setAxis(key)}
            >
              {key === 'time' ? 'Elapsed' : 'Distance'}
            </Button>
          ))}
        <Button
          aria-pressed={showMath}
          title="Show derived math channels"
          onClick={() => setShowMath((value) => !value)}
        >
          Math
        </Button>
        <span className="selected">{format(row.a?.time, 3)} s</span>
        {compared && <span className="reference">{format(row.b?.time, 3)} s</span>}
        <output aria-live="off">{position}</output>
      </div>
      <div className={showMath ? 'chartScroll expanded' : 'chartScroll'}>
        <div className="stack" style={{ gridTemplateRows }}>
          {list.map((channel, i) => (
            <section className="channel" key={channel.id} aria-label={channel.label}>
              <TelemetryValue {...{ channel, row, selected, compared }} />
              <TelemetryChart
                {...{ channel, rows, range, axis }}
                comparing={!!compared}
                last={i === list.length - 1}
              />
            </section>
          ))}
          <div
            className="cursorArea"
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              const value = range[0] + ((e.clientX - box.left) / box.width) * (range[1] - range[0])
              move(clamp(nearest(rows, value), start, end))
            }}
          >
            <input
              type="range"
              aria-label="Chart cursor"
              min={start}
              max={end}
              value={index}
              aria-valuetext={position}
              onChange={(e) => move(Number(e.target.value))}
            />
            <div aria-hidden="true" className="cursor" style={{ left: 100 * clamp(ratio, 0, 1) + '%' }} />
          </div>
        </div>
      </div>
    </Panel>
  )
}
