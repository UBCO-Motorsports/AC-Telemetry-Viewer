import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Run } from '../../../telemetry/model'
import { Button, EmptyState, IconButton, PanelHeader } from '../ui'
import { tokens } from '../../theme'
import { format } from '../../utils/format'
import { clamp, nearest, type Range, type Rows } from '../../utils/range'
import { fit, focusBox, geometry, scale, valid, type Box } from './geometry'
import './map.css'

const viewBox = (b: Box) => [b.x, b.y, b.w, b.h].join(' ')
type Geometry = ReturnType<typeof geometry>

const Paths = memo(function Paths({ data, mini = false }: { data: Geometry; mini?: boolean }) {
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {data.route && (
        <polyline
          points={data.route}
          stroke={mini ? 'var(--textPrimary)' : 'var(--ribbon)'}
          strokeWidth={mini ? 2 : 7}
          vectorEffect={mini ? 'non-scaling-stroke' : 'none'}
        >
          <title>Michigan AI route · illustrative width only</title>
        </polyline>
      )}
      {(!mini || !data.route) && (
        <>
          <path d={data.other} className="reference" strokeWidth={mini ? 2 : tokens.mapUnderlay} />
          <path d={data.main} className="selected" strokeWidth={mini ? 1 : tokens.mapLine} />
        </>
      )}
    </g>
  )
})

function MiniMap({ full, view, data, zoomed }: { full: Box; view: Box; data: Geometry; zoomed: boolean }) {
  const world = fit(full, 0.67)
  return (
    <svg className="miniMap" viewBox={viewBox(world)} aria-label="Course overview and viewport">
      <Paths mini data={data} />
      {zoomed && <rect
        x={view.x}
        y={view.y}
        width={view.w}
        height={view.h}
        fill="none"
        stroke="var(--runSelected)"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />}
    </svg>
  )
}

type Props = { run: Run; reference?: Run; rows: Rows; index: number; range: Range }

export function DrivingLines({ run, reference, rows, index, range }: Props) {
  const data = useMemo(() => geometry(run, reference), [run, reference])
  const container = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; view: Box } | null>(null)
  const [size, resize] = useState({ w: 1, h: 1 })
  const [manual, setManual] = useState<Box>()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: r }]) =>
      resize((old) => old.w === r.width && old.h === r.height ? old : { w: Math.max(1, r.width), h: Math.max(1, r.height) })
    )
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  // Restoring an inactive view should keep the same manual zoom.
  const previous = useRef({ range, size })
  useLayoutEffect(() => {
    if (previous.current.range !== range || previous.current.size !== size) setManual(undefined)
    previous.current = { range, size }
  }, [range, size])
  const focus = useMemo(() => focusBox(rows, range), [rows, range])
  const aspect = size.w / size.h
  const full = data.full && fit(data.full, aspect)
  const entire = range[0] === rows[0].at && range[1] === rows[rows.length - 1].at
  const view = manual ?? (!entire && focus ? fit(focus, aspect) : full)
  const { a, b } = rows[index]
  function zoom(factor: number, x = 0.5, y = 0.5) {
    if (!view || !full) return
    const target = clamp(view.w * factor, full.w / 150, full.w)
    setManual(target >= full.w ? full : scale(view, target / view.w, x, y))
  }

  function pan(start: Box, dx: number, dy: number) {
    const { w, h } = start
    const { x, y, w: width, h: height } = data.full!
    setManual({
      w, h,
      x: clamp(start.x + dx, x - w * 0.9, x + width - w * 0.1),
      y: clamp(start.y + dy, y - h * 0.9, y + height - h * 0.1)
    })
  }

  const px = view ? view.w / size.w : 1
  const markers = [b, a].map((s, i) =>
    valid(s) && view ? (
      <circle key={i} className={i ? 'selected' : 'reference'} cx={s.x} cy={s.z} r={px * (i ? 7 : 9)} />
    ) : null
  )
  const positions: { x: number; y: number }[] = []
  function annotation(at: number, current: boolean) {
    const row = rows[nearest(rows, at)]
    const s = valid(row.a) ? row.a : row.b
    if (!view || !valid(s) || s.distance == null) return
    const x = (s.x - view.x) / px,
      y = (s.z - view.y) / px
    if (x < 0 || x > size.w || y < 0 || y > size.h) return
    const left = clamp(x + (current ? 0 : x < size.w / 2 ? 64 : -64), 44, size.w - 44)
    const top = clamp(y + (y > size.h - 64 ? -45 : 45), 18, size.h - 18)
    if (positions.some((p) => Math.abs(p.x - left) < 94 && Math.abs(p.y - top) < 38)) return
    positions.push({ x: left, y: top })
    return (
      <g transform={'translate(' + left + ' ' + top + ')'}>
        <line x2={x - left} y2={y - top} stroke="var(--textPrimary)" />
        <rect x="-40" y="-13" width="80" height="26" fill="var(--backgroundPanel)" stroke="var(--borderDefault)" />
        <text textAnchor="middle" y="5" fill="var(--textPrimary)">
          {format(s.distance, 0)} m
        </text>
      </g>
    )
  }
  return (
    <>
      <PanelHeader title="Driving lines" />
      <div className="map" ref={container}>
        <div className="mapControls" role="group" aria-label="Map controls">
          <IconButton icon="remove" label="Zoom out" disabled={!view} onClick={() => zoom(1.5)} />
          <IconButton icon="add" label="Zoom in" disabled={!view} onClick={() => zoom(1 / 1.5)} />
          <Button disabled={!full} title="Fit complete course" onClick={() => full && setManual(full)}>
            Fit
          </Button>
        </div>
        {view && data.full ? (
          <>
            <svg
              className="course"
              tabIndex={0}
              onKeyDown={(e) => {
                const amount = 0.08 * view.w
                const dx = e.key === 'ArrowRight' ? amount : e.key === 'ArrowLeft' ? -amount : 0
                const dy = e.key === 'ArrowDown' ? amount : e.key === 'ArrowUp' ? -amount : 0
                if (dx || dy) {
                  e.preventDefault()
                  pan(view, dx, dy)
                }
              }}
              viewBox={viewBox(view)}
              role="img"
              aria-label="Course and recorded driving lines"
              onWheel={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                zoom(e.deltaY < 0 ? 0.8 : 1.25, (e.clientX - rect.left) / size.w, (e.clientY - rect.top) / size.h)
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY, view }
              }}
              onLostPointerCapture={() => {
                drag.current = null
              }}
              onPointerMove={(e) => {
                const start = drag.current
                if (!start) return
                pan(start.view, (start.x - e.clientX) * px, (start.y - e.clientY) * px)
              }}
            >
              <Paths data={data} />
              {markers}
            </svg>
            <svg className="annotations" viewBox={'0 0 ' + size.w + ' ' + size.h} aria-hidden="true">
              {annotation(rows[index].at, true)}
              {annotation(range[0] + 0.2 * (range[1] - range[0]), false)}
              {annotation(range[0] + 0.8 * (range[1] - range[0]), false)}
            </svg>
            <MiniMap data={data} full={data.full} view={view} zoomed={view.w < full!.w} />
            <div className="mapNotice">
              {!data.main ? 'Selected driving line unavailable. ' : !valid(a) && 'Selected position unavailable. '}
              {reference &&
                (!data.other
                  ? 'Reference driving line unavailable.'
                  : !valid(b) && 'Reference position unavailable.')}
            </div>
          </>
        ) : (
          <EmptyState>No usable X/Z positions. Available channels are shown on the right.</EmptyState>
        )}
      </div>
    </>
  )
}
