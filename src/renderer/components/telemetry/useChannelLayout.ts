import { useState } from 'react'
import { channels, type Channel } from './channels'

// Keep preferences for the lifetime of the viewer, including run and axis changes.
export function useChannelLayout() {
  const [order, setOrder] = useState(channels)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [showMath, setShowMath] = useState(false)

  function toggle(id: string) {
    setCollapsed((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])
  }

  function moveRow(channel: Channel, target: Channel, after: boolean) {
    if (target === channel) return
    setOrder((current) => {
      const next = current.filter((item) => item !== channel)
      next.splice(next.indexOf(target) + Number(after), 0, channel)
      return next
    })
  }

  return { order, collapsed, showMath, setShowMath, toggle, moveRow }
}

export type ChannelLayout = ReturnType<typeof useChannelLayout>
