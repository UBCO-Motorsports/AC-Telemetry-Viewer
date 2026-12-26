import type { Sample, Run } from '../../../telemetry/model'
import { nearest, type Rows, type Range } from '../../utils/range'
import outline from '../../michigan.json'

export type Box = { x: number; y: number; w: number; h: number }
export function valid(s?: Sample | null): s is Sample & { x: number; z: number } {
  return !!s && s.x !== null && s.z !== null && Math.abs(s.x) < 1e6 && Math.abs(s.z) < 1e6
}

function bounds() {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  return {
    add(x: number, y: number) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    },
    box(): Box | null {
      const w = right - left,
        h = bottom - top
      return Math.max(w, h) > 0 ? { x: left, y: top, w, h } : null
    }
  }
}

export function geometry(run: Run, reference?: Run) {
  const michigan =
    run.track === 'michigan18_complete' && run.layout === '' && (run.version === '1' || run.version === '2')
  const full = bounds()
  if (michigan) outline.forEach(([x, z]) => full.add(x, z))
  function line(r?: Run) {
    let pen = false,
      path = '',
      hasLine = false
    for (const s of r?.samples ?? []) {
      if (!valid(s)) {
        pen = false
        continue
      }
      full.add(s.x, s.z)
      const connect = pen && !s.breakBefore
      path += (connect ? 'L' : 'M') + s.x + ' ' + s.z
      hasLine ||= connect
      pen = true
    }
    return hasLine ? path : ''
  }
  return { main: line(run), other: line(reference), full: full.box(), route: michigan ? outline.join(' ') : '' }
}

export function focusBox(rows: Rows, [start, end]: Range) {
  const section = bounds()
  for (let i = nearest(rows, start); i < rows.length; i++) {
    const { at, a, b } = rows[i]
    if (at < start) continue
    if (at > end) break
    if (valid(a)) section.add(a.x, a.z)
    if (valid(b)) section.add(b.x, b.z)
  }
  return section.box()
}

export function fit(box: Box, aspect: number): Box {
  const w = Math.max(box.w, box.h * aspect, 1) * 1.13
  const h = w / aspect
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
}

export function scale(box: Box, factor: number, x = 0.5, y = 0.5): Box {
  return {
    x: box.x + box.w * x * (1 - factor),
    y: box.y + box.h * y * (1 - factor),
    w: box.w * factor,
    h: box.h * factor
  }
}
