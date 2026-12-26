import type { Summary } from '../../telemetry/model'

export function format(n: number | null | undefined, digits = 1, signed = false) {
  if (n == null) return '—'
  const rounded = Number(n.toFixed(digits))
  return (signed && rounded > 0 ? '+' : '') + rounded.toFixed(digits)
}

export function trackName(run: Summary) {
  const name = run.track === 'michigan18_complete' ? 'Michigan 18' : run.track
  return (
    name +
    (run.layout ? ' / ' + run.layout : '') +
    (run.release ? ' | v' + run.release : run.version ? ' | Course ' + run.version : '')
  )
}

export const trackKey = (r: Summary) => JSON.stringify([r.track, r.layout, r.version, r.release])
