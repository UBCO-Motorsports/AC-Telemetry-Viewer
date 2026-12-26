import { useMemo } from 'react'
import type { Run, Sample } from '../telemetry/model'
import outline from './michigan.json'

function valid(s?: Sample | null): s is Sample & { x: number, z: number } {
  return !!s && s.x !== null && s.z !== null && Math.abs(s.x) < 1e6 && Math.abs(s.z) < 1e6
}

function path(run?: Run) {
  let pen = false, result = ''
  for (const s of run?.samples ?? []) {
    if (!valid(s)) { pen = false; continue }
    result += (pen && !s.breakBefore ? 'L' : 'M') + s.x + ' ' + s.z
    pen = true
  }
  return result
}

export function CourseMap({ run, reference, a, b }: {
  run: Run, reference?: Run, a?: Sample | null, b?: Sample | null
}) {
  const geometry = useMemo(() => {
    const michigan = run.track === 'michigan18_complete' && run.layout === '' &&
      (run.version === '1' || run.version === '2')
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    function include(x: number, z: number) {
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, z); bottom = Math.max(bottom, z)
    }
    if (michigan) outline.forEach(([x, z]) => include(x, z))
    for (const r of [run, reference]) for (const s of r?.samples ?? []) if (valid(s)) include(s.x, s.z)
    const span = Math.max(right - left, bottom - top)
    if (!(span > 0)) return null
    const pad = span * 0.06
    return {
      michigan, radius: span / 62, main: path(run), other: path(reference),
      box: [left - pad, top - pad, right - left + pad * 2, bottom - top + pad * 2].join(' ')
    }
  }, [run, reference])
  if (!geometry) return <p>No usable X/Z positions. The charts still show available samples.</p>
  const { michigan, box, main, other, radius } = geometry
  const index = a?.distance != null && run.length ? Math.round(a.distance / run.length * (outline.length - 1)) : -1
  const fallback = michigan && run.direction === 'forward' && !valid(a) ? outline[index] : null
  return <>
    <svg viewBox={box} role="img" aria-label="Course and recorded driving lines">
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        {michigan && <polyline points={outline.join(' ')} stroke="#344357" strokeWidth={radius * 2.3}/>}
        <path d={other} stroke="#ffb966" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        <path d={main} stroke="#4ce1cd" strokeWidth="1.65" vectorEffect="non-scaling-stroke"/>
      </g>
      {valid(b) && <circle cx={b.x} cy={b.z} r={radius * 1.4} fill="#ffb966" stroke="#111923"/>}
      {valid(a) && <circle cx={a.x} cy={a.z} r={radius} fill="#4ce1cd" stroke="#071c21"/>}
      {fallback && <circle cx={fallback[0]} cy={fallback[1]} r={radius} fill="#fff"/>}
    </svg>
    <small>{michigan ? 'Grey outline · Michigan 18 timed route' : 'Recorded path · X/Z in metres'}</small>
    {fallback && <p>White marker uses the course outline. Recorded position unavailable.</p>}
    {!main && <p>Selected driving line unavailable.</p>}
    {reference && !other && <p>Reference driving line unavailable.</p>}
  </>
}
