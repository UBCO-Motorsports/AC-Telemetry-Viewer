export type Reading = number | null
export interface Sample {
  time: number
  distance: Reading
  speed: Reading
  throttle: Reading
  brake: Reading
  x: Reading
  z: Reading
  breakBefore?: boolean
  math?: Record<string, Reading>
  extra?: Record<string, Reading>
}

export interface RunMetrics {
  tireTemp: Reading
  brakeTemp: Reading
  suspensionLoad: Reading
}

export interface Course {
  track: string
  layout: string | null
  version: string | null
  direction: string | null
  length: Reading
}

export type RunContext = Partial<Record<'driver' | 'setup_id' | 'tires' | 'pressures' | 'weather' | 'note', string>>

export interface Summary extends Course {
  id: string
  file: string
  saved: number
  car: string
  duration: number
  release: string | null
  timing: string
  source: string
  session: string | null
  lap: Reading
  runNumber: Reading
  metrics: RunMetrics
  boundaries: number[]
  warnings: string[]
  comparable: boolean
  synthetic: boolean
  profileToken: string | null
  native: boolean
  context?: RunContext
}

export type InputName = 'speed' | 'throttle' | 'brake' | 'time' | 'distance' | keyof RunMetrics

export interface Run extends Summary {
  recording: {
    format: 'standalone' | 'logger' | 'legacy'
    synthetic: boolean
    inputs: Partial<Record<InputName, { column: string; scale: number }>>
  }
  samples: Sample[]
  sections: { name: string, start: number, end: number }[]
}

export interface IncompleteAttempt {
  file: string
  reason: string
  saved: number | null
}

export interface Catalog {
  folder: string
  runs: Summary[]
  incomplete: IncompleteAttempt[]
  notices: string[]
}

export type LiveState = 'live' | 'waiting' | 'stale' | 'disconnected'

export interface LiveReading {
  state: LiveState
  recorderState: string | null
  lastLap?: Reading
  bestLap?: Reading
  delta?: Reading
  health?: string
  age: number | null
  timestamp: number | null
  session: string | null
  speed: number | null
  throttle: number | null
  brake: number | null
}

export interface Viewer {
  discover(): Promise<Catalog>
  chooseFolder(): Promise<Catalog | null>
  read(id: string): Promise<Run>
  live(): Promise<LiveReading>
  onActivate(listener: () => void): () => void
}
