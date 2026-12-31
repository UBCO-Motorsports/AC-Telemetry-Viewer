import type { Run, Sample, Summary } from './model'

export function compatible(a: Summary, b: Summary) {
  return a.comparable && b.comparable && a.track === b.track && a.layout === b.layout &&
    a.version === b.version && a.release === b.release && a.profileToken === b.profileToken &&
    a.car === b.car && a.direction === b.direction && a.timing === b.timing &&
    (a.native || b.native ? a.native && b.native :
      a.length !== null && b.length !== null && Math.abs(a.length - b.length) < 0.001)
}

export function confirmComparison(a: Summary, b: Summary, confirm: (message: string) => boolean) {
  return compatible(a, b) && (!(a.synthetic || b.synthetic) ||
    confirm('This comparison includes synthetic data. Compare these runs?'))
}

export function references(selected: Summary, runs: Summary[], manual = false) {
  return runs.filter(r => (manual || !r.synthetic) && r.saved < selected.saved && compatible(selected, r)
  ).sort((a, b) => a.duration - b.duration || b.saved - a.saved)
}

export type Axis = 'time' | 'distance'
type Point = { at: number, sample: Sample, gap: boolean }

export function trace(run: Run, axis: Axis) {
  const points: Point[] = []
  let gap = false
  for (const sample of run.samples) {
    gap ||= !!sample.breakBefore
    const at = sample[axis]
    if (at === null) { gap = true; continue }
    // First arrival wins. Do not interpolate through a stop or a reversal.
    if (at <= (points.at(-1)?.at ?? -1)) { gap = true; continue }
    points.push({ at, sample, gap })
    gap = false
  }
  return points
}

export function atPoint(points: Point[], at: number): Sample | null {
  let lo = 0, hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid].at < at) lo = mid + 1
    else hi = mid
  }
  const a = points[lo - 1], b = points[lo]
  if (b?.at === at) return b.sample
  if (!a || !b || b.gap) return null
  const ratio = (at - a.at) / (b.at - a.at)
  const interpolate = (key: keyof Pick<Sample, 'distance' | 'speed' | 'throttle' | 'brake' | 'x' | 'z'>) => {
    const left = a.sample[key], right = b.sample[key]
    return left === null || right === null ? null : left + (right - left) * ratio
  }
  return {
    time: a.sample.time + (b.sample.time - a.sample.time) * ratio,
    distance: interpolate('distance'), speed: interpolate('speed'),
    throttle: interpolate('throttle'), brake: interpolate('brake'),
    x: interpolate('x'), z: interpolate('z'),
    ...((a.sample.extra || b.sample.extra) && { extra: Object.fromEntries(
      Object.entries(a.sample.extra ?? {}).map(([key, left]) => {
        const right = b.sample.extra?.[key]
        return [key, left == null || right == null ? null : left + (right - left) * ratio]
      })
    ) })
  }
}

export function align(run: Run, reference: Run | undefined, axis: Axis) {
  const selected = trace(run, axis)
  const other = reference ? trace(reference, axis) : []
  const grid = new Set<number>()
  for (const line of [selected, other]) {
    line.forEach(({ at, gap }, i) => {
      grid.add(at)
      // uPlot needs a null between intact samples to draw a discontinuity.
      if (i && gap) grid.add((line[i - 1].at + at) / 2)
    })
  }
  return [...grid].sort((a, b) => a - b).map(at => {
    const a = atPoint(selected, at), b = atPoint(other, at)
    return { at, a, b, gap: axis === 'distance' && a && b ? a.time - b.time : null }
  })
}

export function splits(run: Run) {
  const line = trace(run, 'distance')
  return run.sections.map(({ name, start, end }) => {
    const a = atPoint(line, start), b = atPoint(line, end)
    return { name, seconds: a && b ? b.time - a.time : null }
  })
}
