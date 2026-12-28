import { useRef, type PointerEvent } from 'react'
import type { Axis } from '../../../telemetry/compare'
import { clamp, dragRange, nearest, type Range, type Rows } from '../../utils/range'
import { format } from '../../utils/format'

type Props = {
  firstRow: number
  lastRow: number
  axis: Axis
  rows: Rows
  range: Range
  index: number
  move: (index: number) => void
  preview?: Range
  highlight: (range?: Range) => void
  zoom: (range: Range) => void
}

// One overlay covers the plotting area of every visible channel. Never change
// its domain mid-gesture, even as the overview previews the proposed range.
export function ChartCursor({ firstRow, lastRow, axis, rows, range, index, move, preview, highlight, zoom }: Props) {
  const drag = useRef<{ pointer: number; x: number; start: number } | null>(null)
  const slider = useRef<HTMLInputElement>(null)
  const start = nearest(rows, range[0])
  const end = nearest(rows, range[1])
  const span = range[1] - range[0]
  const percent = (at: number) => 100 * clamp((at - range[0]) / span, 0, 1)
  const label = (n: number) => format(n, 2) + (axis === 'time' ? ' s' : ' m')

  function sample(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const value = range[0] + ((event.clientX - box.left) / box.width) * span
    return clamp(nearest(rows, value), start, end)
  }

  function cancel() {
    drag.current = null
    highlight(undefined)
  }

  function update(event: PointerEvent<HTMLDivElement>, commit = false) {
    const anchor = drag.current
    if (!event.isPrimary || (anchor && anchor.pointer !== event.pointerId)) return
    const next = sample(event)
    move(next)
    if (!anchor) return
    const bounds = dragRange(anchor.start, rows[next].at, event.clientX - anchor.x)
    if (!commit) return highlight(bounds)
    cancel()
    if (bounds) zoom(bounds)
  }

  return (
    <div
      className="cursorArea"
      style={{ gridRow: firstRow + " / " + lastRow }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || drag.current) return
        // Keep keyboard focus on the range input for Escape and arrow keys.
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        slider.current?.focus({ preventScroll: true })
        const first = sample(event)
        drag.current = { pointer: event.pointerId, x: event.clientX, start: rows[first].at }
        move(first)
      }}
      onPointerMove={(event) => update(event)}
      onPointerUp={(event) => { if (event.button === 0) update(event, true) }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && drag.current) {
          event.currentTarget.releasePointerCapture(drag.current.pointer)
          cancel()
        }
      }}
    >
      <input
        ref={slider}
        type="range"
        aria-label="Chart cursor"
        aria-description="Drag across a plot to zoom. Press Escape to cancel the selection."
        min={start}
        max={end}
        value={index}
        aria-valuetext={label(rows[index].at)}
        onChange={(event) => move(Number(event.target.value))}
      />
      {preview && (
        <>
          <div className="highlight" style={{
            left: percent(preview[0]) + '%',
            width: percent(preview[1]) - percent(preview[0]) + '%'
          }} />
          <span className="highlightLabel" style={{ left: 'clamp(3.5em, ' + percent((preview[0] + preview[1]) / 2) + '%, 100% - 3.5em)' }}>
            {label(preview[1] - preview[0])}
          </span>
        </>
      )}
      <div aria-hidden="true" className="cursor" style={{ left: percent(rows[index].at) + '%' }} />
    </div>
  )
}
