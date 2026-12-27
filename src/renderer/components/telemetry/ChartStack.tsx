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
  const row = rows[index]
  const ratio = (row.at - range[0]) / (range[1] - range[0])
  const position = format(row.at, 2) + (axis === 'time' ? ' s' : ' m')
  const start = nearest(rows, range[0]),
    end = nearest(rows, range[1])
  return (
    <Panel label="Telemetry" className="telemetry">
      <div className="chartHeader">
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
        <output>{position}</output>
      </div>
      <div className="stack" style={{ gridTemplateRows: 'repeat(' + list.length + ', 1fr)' }}>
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
          <div className="cursor" style={{ left: 100 * clamp(ratio, 0, 1) + '%' }} />
          {list.map((channel, i) => (
            <span
              key={channel.id}
              className="tag"
              style={{
                left: 'clamp(44px,' + 100 * ratio + '%,100% - 44px)',
                top:
                  i === list.length - 1
                    ? 'calc(100% - var(--axisHeight) - 10px)'
                    : 'calc(' + (100 * (i + 1)) / list.length + '% - 9px)'
              }}
            >
              {format(row.at, axis === 'time' ? 2 : 0)} {axis === 'time' ? 's' : 'm'}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  )
}
