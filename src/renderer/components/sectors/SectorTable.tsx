import { useEffect, useMemo, useRef } from 'react'
import { splits, type Axis } from '../../../telemetry/compare'
import type { Run } from '../../../telemetry/model'
import { format } from '../../utils/format'
import { activeSection } from '../../utils/range'
import { Button, ColourIndicator, StatusMessage } from '../ui'
import './sectors.css'

export function SectorTable({
  run,
  reference,
  selected,
  compared,
  distance,
  focus,
  axis
}: {
  axis: Axis
  run: Run
  reference?: Run
  selected: string
  compared?: string
  distance?: number | null
  focus: (section: Run['sections'][number]) => void
}) {
  const active = activeSection(run.sections, distance)
  const scroll = useRef<HTMLDivElement>(null)
  const values = useMemo(() => {
    const other = reference ? splits(reference) : []
    return splits(run).map(({ name, seconds }, i) => {
      const match = reference?.sections[i]
      const section = run.sections[i]
      const ref = match && match.start === section.start && match.end === section.end ? other[i]?.seconds : null
      return { name, seconds, ref, gap: seconds == null || ref == null ? null : seconds - ref }
    })
  }, [run, reference])
  useEffect(() => {
    const el = scroll.current
    const cell = el?.querySelector<HTMLElement>('th.active')
    if (el && cell && el.scrollWidth > el.clientWidth)
      el.scrollLeft = cell.offsetLeft - (el.clientWidth - cell.offsetWidth) / 2
  }, [active])
  if (!values.length) return <StatusMessage>No matching section definitions for this run.</StatusMessage>

  const unavailable = (i: number) => axis === 'time' && values[i].seconds == null
  return (
    <div className="sectors" ref={scroll}>
      <table aria-label="Mini-sector times in seconds">
        <thead>
          <tr>
            <th>Section</th>
            {values.map(({ name }, i) => (
              <th key={i} className={active === i ? 'active' : ''}>
                <Button
                  aria-current={active === i}
                  disabled={unavailable(i)}
                  title={unavailable(i) ? 'Switch to Distance to focus this section' : name}
                  onClick={() => focus(run.sections[i])}
                >
                  <span>{name}</span>
                </Button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(['seconds', 'ref', 'gap'] as const).map(
            (key) =>
              (reference || key === 'seconds') && (
                <tr key={key}>
                  <th scope="row">
                    {key === 'gap' ? (
                      'Gap (' + selected + ' − ' + compared + ')'
                    ) : (
                      <>
                        <ColourIndicator reference={key === 'ref'} />
                        Run {key === 'ref' ? compared : selected}
                      </>
                    )}
                  </th>
                  {values.map((data, i) => {
                    const n = data[key],
                      gap = key === 'gap'
                    return (
                      <td
                        key={i}
                        className={active === i ? 'active' : ''}
                        title={n == null ? 'Crossing unavailable' : data.name + ' (s)'}
                        onClick={unavailable(i) ? undefined : () => focus(run.sections[i])}
                      >
                        <span className={gap && n ? (n < 0 ? 'gain' : 'loss') : ''}>{format(n, 3, gap)}</span>
                      </td>
                    )
                  })}
                </tr>
              )
          )}
        </tbody>
      </table>
    </div>
  )
}
