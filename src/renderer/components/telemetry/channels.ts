import type { Rows } from '../../utils/range'
import type { Reading } from '../../../telemetry/model'
import { mathChannels } from '../../../telemetry/math'
import { format } from '../../utils/format'

export type Row = Rows[number]
export type Channel = {
  id: string
  label: string
  unit: string
  digits: number
  comparisonOnly?: boolean
  math?: boolean
  bounds?: [number, number]
  read: (row: Row, side: 'a' | 'b') => Reading
}

// Array order is display order. Missing channel values stay null in uPlot.
export const channels: Channel[] = [
  { id: 'gap', label: 'Time gap', unit: 's', digits: 3, comparisonOnly: true, read: (r) => r.gap },
  { id: 'speed', label: 'Speed', unit: 'km/h', digits: 1, read: (r, k) => r[k]?.speed ?? null },
  {
    id: 'throttle',
    label: 'Throttle',
    unit: '%',
    digits: 1,
    bounds: [0, 100],
    read: (r, k) => r[k]?.throttle ?? null
  },
  { id: 'brake', label: 'Brake', unit: '%', digits: 1, bounds: [0, 100], read: (r, k) => r[k]?.brake ?? null },
  ...mathChannels.map<Channel>((m) => ({
    id: m.id,
    label: m.label,
    unit: m.unit,
    digits: m.digits,
    bounds: m.bounds,
    math: true,
    read: (r, k) => r[k]?.math?.[m.id] ?? null
  }))
]

export const valueText = (channel: Channel, value: Reading) =>
  format(value, channel.digits, channel.comparisonOnly)
