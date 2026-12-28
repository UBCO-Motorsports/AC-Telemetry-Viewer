import type { align } from '../../telemetry/compare'
import type { Run } from '../../telemetry/model'

export type Rows = ReturnType<typeof align>
export type Range = [number, number]
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export function nearest(rows: Rows, value: number) {
  let lo = 0,
    hi = rows.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (rows[mid].at < value) lo = mid + 1
    else hi = mid
  }
  return lo && value - rows[lo - 1].at < rows[lo].at - value ? lo - 1 : lo
}

export function activeSection(sections: Run['sections'], distance?: number | null) {
  if (distance == null) return -1
  return sections.findIndex(
    ({ start, end }, i) => distance >= start && (distance < end || (i === sections.length - 1 && distance === end))
  )
}

// Ignore a click or hand jitter. The endpoints are already snapped to samples.
export function dragRange(first: number, last: number, pixels: number): Range | undefined {
  if (Math.abs(pixels) < 4 || first === last) return
  return first < last ? [first, last] : [last, first]
}

// All ranges are in axis units. Irregular sample spacing must not distort the overview.
export function shiftRange(
  [left, right]: Range,
  part: 'left' | 'right' | 'pan',
  delta: number,
  [min, max]: Range
): Range {
  const limit = Math.min(right - left, (max - min) / 100)
  if (part === 'left') return [clamp(left + delta, min, right - Math.min(limit, right - min)), right]
  if (part === 'right') return [left, clamp(right + delta, left + Math.min(limit, max - left), max)]
  const shift = clamp(delta, min - left, max - right)
  return [left + shift, right + shift]
}
