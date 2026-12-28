import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { colours, tokens } from '../../theme'
import type { Axis } from '../../../telemetry/compare'
import type { Range, Rows } from '../../utils/range'
import { valueText, type Channel, type Row } from './channels'
import { IconButton } from '../ui'
import './plots.css'

export type ChartProps = {
  channel: Channel
  rows: Rows
  range: Range
  comparing: boolean
  axis: Axis
  last: boolean
}

export function TelemetryValue({
  channel,
  row,
  compared,
  selected,
  hide
}: {
  channel: Channel
  row: Row
  compared?: string
  selected: string
  hide: () => void
}) {
  const gap = channel.comparisonOnly
  return (
    <div className={channel.math ? 'readout mathReadout' : 'readout'}>
      <IconButton icon="visibility" className="hideChannel" label={'Hide ' + channel.label} onClick={hide} />
      <h2>
        {channel.label} <span>({channel.unit})</span>
      </h2>
      {gap && (
        <span>
          Δ ({selected} − {compared})
        </span>
      )}
      <strong className={gap ? 'delta' : 'selected'}>{valueText(channel, channel.read(row, 'a'))}</strong>
      {!gap && compared && <strong className="reference">{valueText(channel, channel.read(row, 'b'))}</strong>}
    </div>
  )
}

function seriesData(rows: Rows, channel: Channel, comparing: boolean) {
  const data: [number[], ...(number | null)[][]] = [rows.map((r) => r.at)]
  // A wider reference behind the active trace keeps coincident samples visible.
  if (comparing && !channel.comparisonOnly) data.push(rows.map((r) => channel.read(r, 'b')))
  data.push(rows.map((r) => channel.read(r, 'a')))
  return data
}

export const TelemetryChart = memo(function TelemetryChart({
  channel,
  rows,
  range,
  comparing,
  axis,
  last
}: ChartProps) {
  const target = useRef<HTMLDivElement>(null)
  const instance = useRef<uPlot | null>(null)
  const data = useMemo(() => seriesData(rows, channel, comparing), [rows, channel, comparing])
  const missing = useMemo(() => data.slice(1).every((line) => line.every((v) => v == null)), [data])
  useLayoutEffect(() => {
    const el = target.current!
    const common = {
      stroke: colours.textPrimary,
      font: tokens.axisFontSize + 'px ' + tokens.font,
      grid: { stroke: colours.chartGrid, width: 1 },
      ticks: { stroke: colours.borderDefault, width: 1, size: 4 }
    }
    const strokes = channel.comparisonOnly
      ? [colours.chartCursor]
      : comparing ? [colours.runReference, colours.runSelected] : [colours.runSelected]
    const plot = new uPlot(
      {
        width: el.clientWidth,
        height: el.clientHeight,
        padding: [tokens.plotTop, tokens.plotRight, last ? 0 : 12, 0],
        legend: { show: false },
        cursor: { show: false },
        scales: { x: { time: false }, y: { range: channel.bounds } },
        series: [
          {},
          ...strokes.map((stroke, i) => ({
            stroke,
            width: !i && data.length === 3 ? tokens.underlayWidth : tokens.lineWidth,
            spanGaps: false,
            points: { show: false }
          }))
        ],
        axes: [
          {
            ...common,
            size: last ? tokens.axisHeight : 0,
            space: 65,
            values: last ? undefined : () => [],
            ticks: { ...common.ticks, show: last }
          },
          { ...common, size: tokens.axisWidth, space: 20 }
        ]
      },
      data,
      el
    )
    instance.current = plot
    const observer = new ResizeObserver(([{ contentRect: size }]) => {
      if (size.width > 0 && size.height > 0)
        plot.setSize({ width: Math.round(size.width), height: Math.round(size.height) })
    })
    observer.observe(el)
    let alive = true
    document.fonts.ready.then(() => {
      if (alive) plot.redraw()
    })
    return () => {
      alive = false
      observer.disconnect()
      instance.current = null
      plot.destroy()
    }
  }, [channel, data, last, comparing])
  useLayoutEffect(() => {
    instance.current?.setScale('x', { min: range[0], max: range[1] })
  }, [range, data, last])
  return (
    <div className="chartArea">
      <div ref={target} className="plot" />
      {missing && <span className="missing">{channel.label} unavailable</span>}
      {last && <span className="axisLabel">{axis === 'time' ? 'Elapsed time (s)' : 'Distance (m)'}</span>}
    </div>
  )
})
