import { useMemo, useRef, useState } from 'react'
import type { Axis } from '../../../telemetry/compare'
import { shiftRange, type Range, type Rows } from '../../utils/range'
import { Button, Dropdown, Panel } from '../ui'
import { channels } from './channels'
import { TelemetryChart } from './TelemetryChart'

type Part = 'left' | 'right' | 'pan'
type Props = {
  rows: Rows
  range: Range
  domain: Range
  axis: Axis
  comparing: boolean
  change: (next: Range) => void
}

export function OverviewChart({ rows, range, domain, axis, comparing, change }: Props) {
  const [metric, setMetric] = useState('speed')
  const options = useMemo(() => channels.filter(c => (!c.comparisonOnly || (comparing && axis === 'distance')) &&
    (!c.metric || rows.some(row => c.read(row, 'a') !== null || c.read(row, 'b') !== null))), [axis, comparing, rows])
  const channel = options.find((c) => c.id === metric) ?? options.find(c => c.id === 'speed')!
  const drag = useRef<{ part: Part; x: number; initial: Range } | null>(null)
  const span = domain[1] - domain[0]
  function keys(part: Part) {
    return (e: React.KeyboardEvent) => {
      if (e.key === 'Home') change(domain)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        change(shiftRange(range, part, span * (e.key === 'ArrowRight' ? 0.01 : -0.01), domain))
      }
    }
  }
  return (
    <Panel label={channel.label + ' overview'} className="overview">
      <div className="overviewLabel">
        <Dropdown
          label="Overview channel"
          value={metric}
          onChange={setMetric}
          display={channel.label + ' (' + channel.unit + ')'}
        >
          {options.map((c) => (
            <option key={c.id} value={c.id}>{c.label} ({c.unit})</option>
          ))}
        </Dropdown>
        <Button onClick={() => change(domain)} title="Reset visible range">
          Full run
        </Button>
      </div>
      <TelemetryChart {...{ rows, axis, comparing }} channel={channel} range={domain} last />
      <div
        className="brush"
        onDoubleClick={() => change(domain)}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          const part = (e.target as HTMLElement).dataset.part as Part | undefined
          if (!part) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { part, x: e.clientX, initial: range }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const { part, x, initial } = drag.current
          change(shiftRange(initial, part, ((e.clientX - x) * span) / e.currentTarget.clientWidth, domain))
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <div
          className="selection"
          style={{
            left: ((range[0] - domain[0]) / span) * 100 + '%',
            width: ((range[1] - range[0]) / span) * 100 + '%'
          }}
        >
          <button aria-label="Move visible range" data-part="pan" onKeyDown={keys('pan')} />
          {(['left', 'right'] as const).map((side, i) => (
            <button
              key={side}
              data-part={side}
              aria-label={i ? 'Range end' : 'Range start'}
              onKeyDown={keys(side)}
              aria-description="Use left and right arrows to adjust. Home resets the range."
              title={range[i].toFixed(2) + (axis === 'time' ? ' s' : ' m')}
            />
          ))}
        </div>
      </div>
    </Panel>
  )
}
