# Live telemetry

Choose **Live** from the **View** dropdown to see current telemetry while the standalone
Recorder is armed or recording. The Viewer reads the Recorder's local snapshot file
at `%LOCALAPPDATA%\UBCO Motorsports\Michigan Telemetry\direct-live.json`. It never
writes the file and never opens a command channel, so opening, closing, refreshing
or restarting the Viewer cannot interrupt recording or saving.

## Displayed channels

| Channel | Unit | Source |
| --- | --- | --- |
| Speed | km/h | Recorder sample `speed` |
| Throttle | % | Recorder sample `gas` × 100 |
| Brake | % | Recorder sample `brake` × 100 |

The first release shows these three channels. Additional channels need agreement
with telemetry users before they are added. Each channel has a current value and a
rolling plot of the last 10 seconds.

## States

The Viewer polls the snapshot every 200 ms. A snapshot is stale when its
publication request is over one second old or its state is `stopped`.

| Viewer state | Meaning | Display |
| --- | --- | --- |
| Connecting | First poll has not returned. | Status text only. |
| Disconnected | No file, unreadable file, or Recorder state `disconnected`. | Values show `—`. |
| Waiting | Recorder state `waiting`, or `ready`/`recording` without a valid sample. | Values show `—`. |
| Live | Fresh `ready` or `recording` snapshot with valid speed, gas and brake in 0–1. | Values and rolling plots update. |
| Stale | Old, stopped, malformed or oversized snapshot. | Values show `—`; plots clear. |

A new live sample after a stale or disconnected period resumes updates. A changed
session ID starts a new rolling plot. Non-advancing packet timestamps do not add
duplicate points.

## Checks

`tests/live.test.ts` checks the reader against temporary snapshot files: missing
file, valid mapping, read-only behaviour, waiting and invalid sample cases, stale
limits, stopped state and session reconnect.

`tests/smoke.cjs` writes simulated live snapshots in the temporary Recorder folder,
opens **Live**, checks live values 88.5 km/h, 42.0 % and 13.0 %, checks that a stale
snapshot clears values and plots, and checks that a fresh session resumes at
120.0 km/h without changing the snapshot file.

Still required: verify the view during a real Assetto Corsa session and confirm that
connecting, closing or restarting the Viewer does not interrupt recording or saving.
The synthetic snapshots match the Recorder's documented interface, but they are not
driving evidence.
