import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { colours, tokens } from '../../theme'
import type { Axis } from '../../../telemetry/compare'
import type { Range, Rows } from '../../utils/range'
import { valueText, type Channel, type Row } from './channels'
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
  selected
}: {
  channel: Channel
  row: Row
  compared?: string
  selected: string
}) {
  const gap = channel.comparisonOnly
  return (
    <div className="readout">
      <h2>
        {channel.label} <span>({channel.unit})</span>
      </h2>
      {gap && (
        <span>
          Δ({selected} − {compared})
        </span>
      )}
      <strong className={gap ? 'delta' : 'selected'}>{valueText(channel, channel.read(row, 'a'))}</strong>
      {!gap && compared && <strong className="reference">{valueText(channel, channel.read(row, 'b'))}</strong>}
    </div>
  )
}

function seriesData(rows: Rows, channel: Channel, comparing: boolean) {
  const data: [number[], ...(number | null)[][]] = [rows.map((r) => r.at), rows.map((r) => channel.read(r, 'a'))]
  if (comparing && !channel.comparisonOnly) data.push(rows.map((r) => channel.read(r, 'b')))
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
      font: tokens.axisFontSize + 'px ' + tokens.mono,
      grid: { stroke: colours.chartGrid, width: 1 },
      ticks: { stroke: colours.borderDefault, width: 1, size: 4 }
    }
    const strokes = channel.comparisonOnly ? [colours.chartCursor] : [colours.runSelected, colours.runReference]
    const plot = new uPlot(
      {
        width: el.clientWidth,
        height: el.clientHeight,
        padding: [13, tokens.plotRight, last ? 0 : 14, 0],
        legend: { show: false },
        cursor: { show: false },
        scales: { x: { time: false }, y: { range: channel.bounds } },
        series: [
          {},
          ...strokes.slice(0, data.length - 1).map((stroke, i) => ({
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
          { ...common, size: tokens.axisWidth, space: 19 }
        ]
      },
      data,
      el
    )
    instance.current = plot
    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0)
        plot.setSize({ width: el.clientWidth, height: el.clientHeight })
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
  }, [channel, data, last])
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
