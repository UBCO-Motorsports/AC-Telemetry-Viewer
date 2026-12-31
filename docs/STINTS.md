# Lap history and stint comparison

Choose **Lap history** from the **View** dropdown to group saved runs into stints and
compare lap-time trends. A stint is a continuous period of driving with multiple
laps or timed attempts.

## Sessions and laps

- Runs are grouped by Recorder `session_id`. Runs without session metadata fall back
  to one group per track, layout, release, profile token, course version, car and direction.
- Synthetic runs are listed separately for manual opening. They do not contribute to stints or trends.
- Runs inside a stint are ordered by save timestamp, then run or lap number.
- Each completed row shows the lap or run number, recorded time in seconds and
  **Complete** status. Choose **Open** to load that lap in the run viewer.
- Pairs that cannot be loaded (for example `completed: false`, missing companion
  JSON or corrupt files) are listed under **Incomplete attempts** with the file name
  and reason. They are never counted as completed laps.

## Compatibility

Two stints compare only when every run in each stint is verified and both stints
match on track, layout, release, profile token, course version, car, direction, timing basis and distance
scale. Native AC stints can compare on elapsed time without distance. This reuses the compatibility fields from saved-run loading. Unverified
stints and mismatched stints show one trend and explain that no compatible stint
exists.

## Trend traces

| Trace | Unit | Summary per lap |
| --- | --- | --- |
| Lap time | s | Recorded lap or run time (`lap_time_s`) |
| Tire temperature | °C | Mean of logged samples in the lap |
| Brake temperature | °C | Mean of logged samples in the lap |
| Suspension load | N | Mean of logged samples in the lap |

Lap time is always available for a completed run. Optional traces appear when the
recording contains those channels. The standalone Recorder supplies mean tire core temperature, brake temperature
and wheel load across the four wheels. Wheel load is a proxy for suspension load.
The `ac-logger` import in
[math channels](MATH.md) accepts optional `tire_temp` (°C), `brake_temp` (°C) and
`suspension_load` (N) entries in `channel_map` and `channel_units`. Other formats do
not log these channels, so the Viewer shows **Unavailable** for a metric that
has no samples. A dash marks individual missing values in a populated trend.

## Fixtures and checks

`tests/fixtures/stints/` contains two compatible sessions with three and two laps,
one incompatible stint with a different car, an incomplete attempt, and a logger lap
with tire temperature, brake temperature and suspension load. `tests/stints.test.ts`
checks grouping, ordering, incomplete separation, compatibility (including layout,
course version, direction and car changes), trend values, units, summaries and
unavailable optional inputs.

The smoke check opens **Lap history** in the examples folder, checks the session
cards, the lap-time trend (82.000 s against 80.000 s), three optional metric cards
marked unavailable, and opens a lap in the run viewer.

Still required: real multi-lap Assetto Corsa sessions with a deliberate aborted
attempt and a logged real-car export containing temperature or suspension channels.
The current fixtures are synthetic.
