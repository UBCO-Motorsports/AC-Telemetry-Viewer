import { useEffect, useRef, type PointerEvent } from 'react'
import { IconButton } from '../ui'
import type { Channel } from './channels'
import type { ChannelLayout } from './useChannelLayout'

type Props = {
  list: Channel[]
  index: number
  moveRow: ChannelLayout['moveRow']
}

export function RowHandle({ list, index, moveRow }: Props) {
  const channel = list[index]
  const drag = useRef<{ pointer: number; origin: number; y: number; frame: number; rows: HTMLElement[] } | null>(null)

  function cancel() {
    const active = drag.current
    if (!active) return
    cancelAnimationFrame(active.frame)
    for (const row of active.rows) delete row.dataset.drop
    drag.current = null
  }
  useEffect(() => cancel, [])

  // Use the actual row boundaries. A collapsed strip is a valid drop target too.
  function destination(rows: HTMLElement[], y: number) {
    const target = rows.findIndex((row) => y < row.getBoundingClientRect().bottom)
    const pos = target < 0 ? rows.length - 1 : target
    const box = rows[pos].getBoundingClientRect()
    const offset = y - (box.top + box.height / 2)
    // Dropping on the centre moves into that slot from either direction.
    return { pos, after: Math.abs(offset) < 4 ? pos > index : offset > 0 }
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    const button = event.currentTarget
    const scroll = button.closest<HTMLElement>('.chartScroll')!
    const rows = Array.from(scroll.querySelectorAll<HTMLElement>('.channel'))
    button.setPointerCapture(event.pointerId)
    button.focus({ preventScroll: true })
    drag.current = { pointer: event.pointerId, origin: event.clientY, y: event.clientY, frame: 0, rows }
    rows[index].dataset.drop = 'moving'

    function preview() {
      const active = drag.current
      if (!active) return
      const { top, bottom } = scroll.getBoundingClientRect()
      if (Math.abs(active.y - active.origin) > 3) {
        if (active.y < top + 24) scroll.scrollTop -= 7
        if (active.y > bottom - 24) scroll.scrollTop += 7
      }
      const { pos, after } = destination(rows, active.y)
      rows.forEach((row, i) => {
        if (i === index) return
        const marker = i === pos ? (after ? 'after' : 'before') : undefined
        if (row.dataset.drop === marker) return
        if (marker) row.dataset.drop = marker
        else delete row.dataset.drop
      })
      active.frame = requestAnimationFrame(preview)
    }
    preview()
  }

  return (
    <IconButton
      icon="drag_indicator"
      className="rowHandle"
      label={'Move ' + channel.label}
      title="Drag to reorder or use the up and down arrows"
      aria-description="Drag to reorder or press the up and down arrows."
      onPointerDown={start}
      onPointerMove={(event) => {
        if (drag.current?.pointer === event.pointerId) drag.current.y = event.clientY
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointer !== event.pointerId) return
        const { pos, after } = destination(drag.current.rows, event.clientY)
        cancel()
        moveRow(channel, list[pos], after)
      }}
      onLostPointerCapture={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if (event.key === 'Escape') return cancel()
        if (drag.current || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
        event.preventDefault()
        const down = event.key === 'ArrowDown'
        const target = list[index + (down ? 1 : -1)]
        if (target) {
          const handle = event.currentTarget
          moveRow(channel, target, down)
          requestAnimationFrame(() => {
            handle.focus({ preventScroll: true })
            handle.scrollIntoView({ block: 'nearest' })
          })
        }
      }}
    />
  )
}
