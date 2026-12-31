import { useMemo, useState } from 'react'
import { align, trace, atPoint, type Axis } from '../../../telemetry/compare'
import type { Run } from '../../../telemetry/model'
import { clamp, nearest, type Range } from '../../utils/range'
import { Panel } from '../ui'
import { valid } from '../map/geometry'
import { DrivingLines } from '../map/DrivingLines'
import { SectorTable } from '../sectors/SectorTable'
import type { ChannelLayout } from '../telemetry/useChannelLayout'
import { ChartStack } from '../telemetry/ChartStack'
import { OverviewChart } from '../telemetry/OverviewChart'

type Props = { layout: ChannelLayout; run: Run; reference?: Run; selected: string; compared?: string }

export function Dashboard(props: Props) {
  const [axis, setAxis] = useState<Axis>(props.reference && !props.run.native ? 'distance' : 'time')
  const line = useMemo(() => trace(props.run, 'distance'), [props.run])
  const rows = useMemo(() => align(props.run, props.reference, axis), [props.run, props.reference, axis])
  return <Workspace key={axis} {...{ ...props, axis, setAxis, line, rows }} />
}

function Workspace({
  run,
  reference,
  layout,
  selected,
  compared,
  axis,
  setAxis,
  line,
  rows
}: Props & {
  axis: Axis
  setAxis: (axis: Axis) => void
  line: ReturnType<typeof trace>
  rows: ReturnType<typeof align>
}) {
  const hasMap = useMemo(() => run.samples.some(s => valid(s)), [run])
  const domain = useMemo<Range>(() => [rows[0].at, rows[rows.length - 1].at], [rows])
  const [range, setRange] = useState<Range>(domain)
  const [preview, highlight] = useState<Range>()
  const [index, move] = useState(0)
  function change([from, to]: Range, center = false) {
    const lo = clamp(from, domain[0], domain[1])
    const hi = clamp(to, domain[0], domain[1])
    let first = nearest(rows, lo),
      last = nearest(rows, hi)
    if (rows[first].at < lo) first++
    if (rows[last].at > hi) last--
    if (last <= first) {
      first = clamp(first - 1, 0, rows.length - 2)
      last = first + 1
    }
    setRange([rows[first].at, rows[last].at])
    move(clamp(center ? nearest(rows, (lo + hi) / 2) : index, first, last))
  }
  function focus({ start, end }: Run['sections'][number]) {
    if (axis === 'distance') return change([start, end], true)
    const a = atPoint(line, start),
      b = atPoint(line, end)
    if (a && b) change([a.time, b.time], true)
  }
  return (
    <main className={hasMap ? "dashboard" : "dashboard noMap"}>
      {hasMap && <Panel label="Driving lines and mini-sectors" className="lines">
        <DrivingLines {...{ run, reference, rows, index, range }} />
        <SectorTable
          {...{ run, reference, selected, compared, focus, axis }}
          distance={axis === 'distance' ? rows[index].at : rows[index].a?.distance}
        />
      </Panel>}
      <ChartStack
        {...{ rows, range, index, move, axis, setAxis, selected, compared, layout, run, reference }}
        preview={preview}
        highlight={highlight}
        zoom={(bounds) => change(bounds, true)}
        distance={line.length > 1}
      />
      <OverviewChart {...{ rows, domain, axis, change }} range={preview ?? range} comparing={!!reference} />
    </main>
  )
}
