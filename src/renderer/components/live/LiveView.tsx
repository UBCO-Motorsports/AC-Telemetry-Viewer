import { useEffect, useRef, useState } from 'react'
import type { LiveReading } from '../../../telemetry/model'
import { format } from '../../utils/format'
import { Panel } from '../ui'
import './live.css'

const POLL_MS = 200
const WINDOW_MS = 10000
type Point = { t: number; speed: number | null; throttle: number | null; brake: number | null }
type Key = 'speed' | 'throttle' | 'brake'

function RollingPlot({ label, unit, points, field, bounds }: {
  label: string
  unit: string
  points: Point[]
  field: Key
  bounds: [number, number]
}) {
  const end = points.length ? points[points.length - 1].t : 0
  const start = end - WINDOW_MS
  const width = 300, height = 64
  const [lo, hi] = bounds
  const x = (t: number) => ((t - start) / WINDOW_MS) * width
  const y = (v: number) => height - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (height - 4) - 2
  let pen = false
  let d = ''
  for (const point of points) {
    const value = point[field]
    if (value === null) { pen = false; continue }
    d += (pen ? 'L' : 'M') + x(point.t).toFixed(1) + ' ' + y(value).toFixed(1)
    pen = true
  }
  return (
    <figure className="livePlot">
      <figcaption>{label} <span>({unit})</span></figcaption>
      <svg viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={label + ' rolling plot, last 10 seconds'}>
        <line x1="0" y1={height - 2} x2={width} y2={height - 2} className="liveAxis" />
        {d && <path d={d} className={'liveLine ' + field} />}
      </svg>
      <span className="liveRange">{format(lo, 0)}–{format(hi, 0)} {unit} · 10 s</span>
    </figure>
  )
}

function statusText(reading?: LiveReading) {
  if (!reading) return 'Connecting to the Recorder…'
  if (reading.state === 'live') return reading.recorderState === 'ready' ? 'Live · Ready' : 'Live · Recording'
  if (reading.state === 'waiting') return 'Waiting for an Assetto Corsa session'
  if (reading.state === 'stale') return 'Telemetry is stale. Values are cleared until a new sample arrives.'
  return 'Recorder live feed is disconnected. Start the Recorder and enter a session.'
}

export function LiveView() {
  const [reading, setReading] = useState<LiveReading>()
  const [points, setPoints] = useState<Point[]>([])
  const session = useRef<string | null>(null)
  useEffect(() => {
    let alive = true
    async function poll() {
      try {
        const next = await window.viewer.live()
        if (!alive) return
        setReading(next)
        if (next.state === 'live' && next.timestamp !== null && next.speed !== null &&
            next.throttle !== null && next.brake !== null) {
          if (session.current !== next.session) {
            session.current = next.session
            setPoints([])
          }
          const point: Point = { t: next.timestamp, speed: next.speed, throttle: next.throttle, brake: next.brake }
          setPoints((list) => {
            if (list.length && list[list.length - 1].t >= point.t) return list
            return [...list, point].filter((p) => point.t - p.t <= WINDOW_MS)
          })
        } else {
          session.current = null
          setPoints([])
        }
      } catch {
        if (alive) {
          setReading({ state: 'disconnected', recorderState: null, age: null, timestamp: null, session: null, speed: null, throttle: null, brake: null })
          session.current = null
          setPoints([])
        }
      }
    }
    void poll()
    const timer = setInterval(() => { void poll() }, POLL_MS)
    return () => { alive = false; clearInterval(timer) }
  }, [])

  const live = reading?.state === 'live'
  const speedMax = Math.max(60, ...points.map((p) => p.speed ?? 0).map((v) => Math.ceil(v / 20) * 20))
  const values: { key: Key; label: string; unit: string; digits: number; value: number | null }[] = [
    { key: 'speed', label: 'Speed', unit: 'km/h', digits: 1, value: live ? reading!.speed : null },
    { key: 'throttle', label: 'Throttle', unit: '%', digits: 1, value: live ? reading!.throttle : null },
    { key: 'brake', label: 'Brake', unit: '%', digits: 1, value: live ? reading!.brake : null }
  ]
  return (
    <main className="live">
      <Panel label="Live telemetry" className="livePanel">
        <div className="liveHeader">
          <h2>Live telemetry</h2>
          <span className={'liveState ' + (reading?.state ?? 'connecting')} role="status">{statusText(reading)}</span>
        </div>
        <div className="liveValues">
          {values.map((v) => (
            <article key={v.key} className="liveValue">
              <h3>{v.label} <span>({v.unit})</span></h3>
              <strong>{live ? format(v.value, v.digits) : '—'}</strong>
            </article>
          ))}
        </div>
        <div className="livePlots">
          <RollingPlot label="Speed" unit="km/h" points={points} field="speed" bounds={[0, speedMax]} />
          <RollingPlot label="Throttle" unit="%" points={points} field="throttle" bounds={[0, 100]} />
          <RollingPlot label="Brake" unit="%" points={points} field="brake" bounds={[0, 100]} />
        </div>
        <p className="liveNote">
          Read-only from the Recorder's local live file. Opening, closing or refreshing the Viewer does not change recording or saving.
        </p>
      </Panel>
    </main>
  )
}
