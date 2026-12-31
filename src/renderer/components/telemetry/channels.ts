import type { Rows } from '../../utils/range'
import type { InputName, Reading, RunMetrics } from '../../../telemetry/model'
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
  metric?: keyof RunMetrics
  inputs: InputName[]
  description: string
  formula?: string
  bounds?: [number, number]
  read: (row: Row, side: 'a' | 'b') => Reading
}

// Initial order and overview choices. Missing channel values stay null in uPlot.
export const channels: Channel[] = [
  {
    id: 'gap', label: 'Time gap', unit: 's', digits: 3, comparisonOnly: true,
    inputs: ['time', 'distance'], formula: 'Gap (s) = selected time \u2212 reference time',
    description: 'Compares the first time each run reached the same distance. A positive gap means the selected run arrived later. A negative gap means it arrived earlier.',
    read: (r) => r.gap
  },
  {
    id: 'speed', label: 'Speed', unit: 'km/h', digits: 1,
    inputs: ['speed'], description: 'Vehicle speed in kilometres per hour, read from the recording.',
    read: (r, k) => r[k]?.speed ?? null
  },
  {
    id: 'throttle',
    inputs: ['throttle'],
    description: 'Recorded throttle input. 0% means released and 100% means full throttle.',
    label: 'Throttle',
    unit: '%',
    digits: 1,
    bounds: [0, 100],
    read: (r, k) => r[k]?.throttle ?? null
  },
  {
    id: 'brake', label: 'Brake', unit: '%', digits: 1, bounds: [0, 100],
    inputs: ['brake'], description: 'Recorded brake input. 0% means released and 100% means full input.',
    read: (r, k) => r[k]?.brake ?? null
  },
  ...([
    ['tireTemp', 'Tire temperature', '°C'],
    ['brakeTemp', 'Brake temperature', '°C'],
    ['suspensionLoad', 'Suspension load', 'N']
  ] as const).map<Channel>(([id, label, unit]) => ({
    id, metric: id, label, unit, inputs: [id], digits: 1,
    description: label + ' from the recorded channel.',
    read: (r, k) => r[k]?.extra?.[id] ?? null
  })),
  ...mathChannels.map<Channel>((m) => ({
    ...m,
    math: true,
    read: (r, k) => r[k]?.math?.[m.id] ?? null
  }))
]

export const valueText = (channel: Channel, value: Reading) =>
  format(value, channel.digits, channel.comparisonOnly)
