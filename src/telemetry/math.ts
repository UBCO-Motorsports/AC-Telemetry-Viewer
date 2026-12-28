import type { InputName, Reading, Sample } from './model'

export type MathInput = Pick<Sample, 'time' | 'speed' | 'throttle' | 'brake' | 'breakBefore'>

export type MathChannel = {
  id: string
  label: string
  unit: string
  digits: number
  bounds?: [number, number]
  inputs: InputName[]
  formula: string
  description: string
}

export const G = 9.80665

// Formula definitions shared by simulator and real-car logger runs. See docs/MATH.md.
export const mathChannels: MathChannel[] = [
  {
    id: 'longitudinal_g',
    label: 'Longitudinal accel',
    unit: 'g',
    digits: 3,
    bounds: [-3, 3],
    inputs: ['speed', 'time'],
    formula: '((v[i+1] − v[i]) / 3.6) / (t[i+1] − t[i]) / 9.80665',
    description:
      'Forward acceleration between this sample and the next. Positive means speeding up. Unavailable for the last sample, missing speed or across a gap.'
  },
  {
    id: 'throttle_brake_overlap',
    label: 'Throttle–brake overlap',
    unit: '%',
    digits: 1,
    bounds: [0, 100],
    inputs: ['throttle', 'brake'],
    formula: 'min(throttle, brake)',
    description: 'Smaller of the throttle and brake percentages. Unavailable when either input is missing.'
  },
  {
    id: 'kinetic_energy',
    label: 'Kinetic energy per mass',
    unit: 'kJ/kg',
    digits: 3,
    inputs: ['speed'],
    formula: '0.5 × (v / 3.6)² / 1000',
    description: 'Specific kinetic energy from speed. Unavailable when speed is missing.'
  }
]

export function computeMath(samples: MathInput[]): Record<string, Reading>[] {
  return samples.map((sample, i) => {
    const next = samples[i + 1]
    let acceleration: Reading = null
    if (next && sample.speed !== null && next.speed !== null && !next.breakBefore) {
      const dt = next.time - sample.time
      if (dt > 0) acceleration = ((next.speed - sample.speed) / 3.6) / dt / G
    }
    const overlap =
      sample.throttle === null || sample.brake === null ? null : Math.min(sample.throttle, sample.brake)
    const energy = sample.speed === null ? null : (0.5 * (sample.speed / 3.6) ** 2) / 1000
    return { longitudinal_g: acceleration, throttle_brake_overlap: overlap, kinetic_energy: energy }
  })
}
