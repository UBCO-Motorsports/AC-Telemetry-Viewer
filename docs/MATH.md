# Math channels

Math channels are measurements calculated from logged inputs. The same definitions
run on simulator recordings and mapped real-car logger exports. Raw samples stay
unchanged. Select **Calculated channels** in the Telemetry header to see derived
values for each sample. The bottom chart can display any of these channels independently.

## First-release formulas

The first release uses fixed formulas. Editable formulas are not included.

| Channel | Inputs | Output | Formula and sign convention |
| --- | --- | --- | --- |
| Longitudinal accel | Speed (km/h), elapsed time (s) | g | `((v[i+1] − v[i]) / 3.6) / (t[i+1] − t[i]) / 9.80665`. Positive means the car speeds up. |
| Throttle–brake overlap | Throttle (%), brake (%) | % | `min(throttle, brake)`. |
| Kinetic energy per mass | Speed (km/h) | kJ/kg | `0.5 × (v / 3.6)² / 1000`. |

Sampling rules:

- Longitudinal acceleration uses the next accepted sample. It is unavailable for the
  last sample, when either speed is missing, when the next sample starts after a gap
  or reset, or when elapsed time does not advance. A gap is a break flagged by the
  reader (time step over 0.5 s, reset, or interrupted parsing).
- Overlap needs both throttle and brake. Kinetic energy needs speed.
- Missing or unavailable values are null and display as `—`. Charts leave a gap there.
- Values are not interpolated across compare grids; they come from the selected or
  reference run's own samples.

## Simulator and real-car inputs

The canonical inputs are elapsed time (`s`), speed (`km/h`), throttle (`%`) and brake
(`%`). Telemetry Tool, standalone Recorder and mapped logger runs all use these fields.
Raw CSV columns remain in place. Select equivalent real sensor inputs, such as
speed, throttle position and brake position, rather than unrelated measurements.

### Real logger import (`ac-logger`)

Place the logger CSV and a same-name JSON sidecar in the recordings folder. The
sidecar uses `format: "ac-logger"`, `schema_version: 1`, `completed: true`, the CSV
name in `csv`, and the usual run identity (`track_id`, `layout_id`, `car`,
`lap_time_s`, `lap_boundaries_s`, `direction`, timing and course fields).
`channel_map` names the CSV column for each canonical field; `channel_units` must
declare the supported units. Optional `channel_scale` multiplies a column into the
canonical unit, for example a 0–1 throttle column with scale `100`.

```json
{
  "format": "ac-logger",
  "schema_version": 1,
  "completed": true,
  "csv": "real-run.csv",
  "track_id": "math-test",
  "layout_id": "",
  "car": "test-car",
  "lap_time_s": 10,
  "lap_boundaries_s": [0, 10],
  "direction": "forward",
  "timing_basis": "logger clock",
  "course_source": "real logger fixture",
  "saved_at_utc": "2026-12-27T00:00:00Z",
  "channel_map": {
    "time": "Time_s",
    "speed": "GPS_Speed_kmh",
    "throttle": "Throttle_pct",
    "brake": "Brake_pct"
  },
  "channel_units": { "time": "s", "speed": "km/h", "throttle": "%", "brake": "%" }
}
```

Only `time` is required in the map. Missing optional channels appear as unavailable.
Supported units are `s` for time, `km/h` for speed, `%` for throttle and brake, and
`m` for distance, X and Z. Duplicate, missing or unsupported mappings reject the pair.

## Fixtures and check

`tests/fixtures/sim-math.*` and `tests/fixtures/real-logger.*` contain the same
synthetic constant-acceleration drive from 0 to 100 km/h in 10 s with one missing
speed and one missing brake sample. `tests/math.test.ts` checks:

- 0 to 100 km/h in 10 s gives 0.28325 g; 100 km/h gives 0.385802 kJ/kg.
- Simulator and real logger inputs produce identical values.
- Missing inputs, the last sample and samples across a gap show unavailable values.
- Scaled mappings work and invalid mappings are rejected.

The fixtures are synthetic. A real representative logger export and user agreement
on the first formula list remain pending. `tests/fixtures/real-logger.json` shows
the mapping shape to fill in from that export.
