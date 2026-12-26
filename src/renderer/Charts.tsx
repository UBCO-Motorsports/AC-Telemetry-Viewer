import { useEffect, useRef } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import type { Axis, align } from '../telemetry/compare'
import type { Reading } from '../telemetry/model'

type Rows = ReturnType<typeof align>
const channels = [
  ['gap', 'Time gap', 's'], ['speed', 'Speed', 'km/h'],
  ['throttle', 'Throttle', '%'], ['brake', 'Brake', '%']
] as const

export function format(value: Reading | undefined, digits = 1, signed = false) {
  if (value == null) return '—'
  return (signed && value > 0 ? '+' : '') + value.toFixed(digits)
}

type Props = { rows: Rows, index: number, move: (i: number) => void, axis: Axis, comparing: boolean }

export function Charts({ rows, index, move, axis, comparing }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const plots = useRef<uPlot[]>([])
  const row = rows[index]
  const visible = comparing ? channels : channels.slice(1)

  useEffect(() => {
    const targets = container.current!.querySelectorAll<HTMLElement>('.plot')
    const resize = new ResizeObserver(() => {
      targets.forEach((target, i) => plots.current[i]?.setSize({ width: target.clientWidth, height: 116 }))
    })
    const x = rows.map(r => r.at)
    targets.forEach((target, i) => {
      const key = visible[i][0]
      const values = rows.map(r => key === 'gap' ? r.gap : r.a?.[key] ?? null)
      const data: uPlot.AlignedData = [x, values]
      if (comparing && key !== 'gap') data.push(rows.map(r => r.b?.[key] ?? null))
      const grid = { stroke: '#24303e', width: 1 }
      const common = { stroke: '#a1afc0', grid, ticks: { show: false }, font: '11px Segoe UI' }
      const lines = ['#4ce1cd', '#ffb966'].slice(0, data.length - 1)
      const plot = new uPlot({
        width: target.clientWidth, height: 116, padding: [7, 24, 0, 0],
        legend: { show: false }, select: { show: false, left: 0, top: 0, width: 0, height: 0 },
        cursor: { show: true, y: false, drag: { x: false, y: false }, points: { show: false } },
        scales: { x: { time: false }, y: key === 'brake' || key === 'throttle'
          ? { range: [0, 100] } : { auto: true } },
        series: [{}, ...lines.map(stroke => ({ stroke, width: 1.7, spanGaps: false, points: { show: false } }))],
        axes: [
          { ...common, size: 24, space: 72, values: (_u, ticks) => ticks.map(t => t + (axis === 'time' ? ' s' : ' m')) },
          { ...common, size: 45, space: 26 }
        ],
        hooks: { setCursor: [u => {
          if (u.cursor.idx != null && (u.cursor.left ?? -1) >= 0) move(u.cursor.idx)
        }] }
      }, data, target)
      plots.current.push(plot)
      resize.observe(target)
    })
    return () => {
      resize.disconnect()
      plots.current.forEach(plot => plot.destroy())
      plots.current = []
    }
  }, [rows, axis, comparing, move])

  useEffect(() => {
    if (row) for (const plot of plots.current)
      plot.setCursor({ left: plot.valToPos(row.at, 'x'), top: 0 }, false)
  }, [row, rows])

  return <div ref={container}>
    {visible.map(([key, label, unit]) => <section className="chart" key={key}>
      <div className="line">
        <h3>{label} <small>{unit}</small></h3>
        {key === 'gap' ? <><small>Positive = later</small><b>{format(row?.gap, 3, true)}</b></> :
          <><b>{format(row?.a?.[key])}</b>{comparing && <b className="ref">{format(row?.b?.[key])}</b>}</>}
      </div>
      <div className="plot" />
    </section>)}
  </div>
}
