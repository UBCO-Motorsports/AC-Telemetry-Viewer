import { useEffect, useRef, useState } from 'react'
import type { LiveReading } from '../../../telemetry/model'
import { format } from '../../utils/format'
import { Panel, PanelHeader } from '../ui'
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
  const width = 1000, height = 160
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
      <div className="liveScale" aria-hidden="true"><span>{hi}</span><span>{(hi + lo) / 2}</span><span>{lo}</span></div>
      <svg viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" role="img"
        aria-label={label + ' in ' + unit + ', last 10 seconds'}>
        {[2, height / 2, height - 2].map((at) => (
          <line key={at} x1="0" y1={at} x2={width} y2={at} className="liveAxis" />
        ))}
        {[0, 2, 4, 6, 8, 10].map((at) => (
          <line key={at} x1={width * at / 10} y1="2" x2={width * at / 10} y2={height - 2} className="liveAxis" />
        ))}
        {d && <path d={d} className="liveLine" />}
      </svg>
      <figcaption>{points.length === 0 ? 'No live data' : label + ' · ' + unit}</figcaption>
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
    let pending = false
    async function poll() {
      if (pending) return
      pending = true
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
      } finally {
        pending = false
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
        <PanelHeader title="Live telemetry">
          <span className={'liveState ' + (reading?.state ?? 'connecting')} role="status">{statusText(reading)}</span>
        </PanelHeader>
        {values.map((v) => (
          <div className="liveRow" key={v.key}>
            <article className="liveValue">
              <h3>{v.label} <span>({v.unit})</span></h3>
              <strong>{live ? format(v.value, v.digits) : '—'}</strong>
            </article>
            <RollingPlot label={v.label} unit={v.unit} points={points} field={v.key}
              bounds={[0, v.key === 'speed' ? speedMax : 100]} />
          </div>
        ))}
        <div className="liveTimeline" aria-label="Time before latest sample">
          <span>−10 s</span><span>−8 s</span><span>−6 s</span><span>−4 s</span><span>−2 s</span><span>Now</span>
        </div>
        <p className="liveNote">
          {live && <>Last {format(reading.lastLap, 3)} s · Best {format(reading.bestLap, 3)} s · Delta to best {format(reading.delta, 3, true)} s </>}
          {reading?.health && <strong role="alert">{reading.health}</strong>}
          {!live && !reading?.health && 'Read only. Start and stop recording in AC Telemetry Recorder.'}
        </p>
      </Panel>
    </main>
  )
}
