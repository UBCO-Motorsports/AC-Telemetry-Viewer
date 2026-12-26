# AC Telemetry Viewer

Review saved Assetto Corsa recordings offline on Windows. This is a development build. Installer and shortcut work is tracked in [#4](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/4).

## Open a recording

1. Launch the Viewer. It checks the Recorder folder automatically. To use another location, click **Choose folder** and select the directory containing the CSV and its same-name JSON. The choice lasts until you quit. No Recorder settings or exports are edited.
2. Use **Selected run** to open a particular file. **Refresh** rescans and opens the newest completed recording. If a file is skipped, expand **Recording notices**, check both files have finished saving, then refresh.
3. A single run opens against elapsed seconds. Use **Distance** when available. In a comparison, teal is the selected run and amber is the fastest compatible earlier run. Choose a different **Reference** or select **Single run**.
4. Hover over a chart or move the slider with the arrow keys. The chart values and map markers share the same position. A **+0.300 s** gap means the selected driver arrived 0.300 s later at that distance. A dash indicates an unavailable measurement. The finish summary subtracts the saved times, even if there is no reliable sample at the exact gate.

For a demonstration, select [examples](examples). These are **synthetic** files. The Michigan example takes 82 s against an 80 s reference. Between 449.9088 and 562.386 m the gap grows from zero to +2 s. Select the 65 s circuit example to try elapsed-time review without distance or coordinates. The example splits are demonstration boundaries only.

## Run from source

Use Windows x64 with Node.js 22.17 or newer and npm. In PowerShell at the repository root, install dependencies and cache the Electron binary once while online.

```powershell
npm ci
npx --no-install install-electron
npm run dev
```

After setup, `npm run build` checks TypeScript and bundles the application locally. `npm start` opens the existing build. No web server is required. Run `npm test` for the Vitest suite and `npm run smoke` after building for the Electron window check. The smoke test creates temporary settings pointing at the examples and exits after verification.

## Recording rules

- [Recorder schema 1](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder/blob/a5e7ee7daae0b132356ff030a4a823ae8e9b1efe/record_michigan.py) uses a Telemetry Tool header and companion metadata. The Viewer checks filename, vendor ID, Practice event, date, track, car, duration and scale. It reads `LapDistance [m]`, not total odometer distance. The current Recorder does not declare direction. Those recordings remain single-run, including older files missing layout or course version.
- The main process reads `recordings_dir` from `%LOCALAPPDATA%\UBCO Motorsports\Michigan Telemetry\settings.json` (schema 1). It accepts regular, directly contained files, rechecks both files after 350 ms and again during reads, and invalidates recording IDs on refresh. Limits per pair are 64 MiB CSV, 256 KiB JSON and 250,000 samples. Refresh after a pending save.
- Compare earlier saves only when track ID, layout ID (empty for default), course version, car, explicit direction, timing basis and metre scale agree. Times come from `saved_at_utc` with file modification time as a flagged fallback. Michigan 18 v0.1/course 1 uses 1,137.918 m and [v0.2/course 2](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/blob/f42a606043b1c1d7a33c2933e96b16eaddbca144/course_profile.json) uses 1,124.772 m. Matching lengths alone never qualify a pair.
- The Viewer checks elapsed start within 2 s and end within 0.01 s of the saved time. For profiled distance data it checks the first sample within 20 m or one eighth, whichever is smaller, all eighths in order and the final sample within 1 m. It rejects backward clocks. Missing values, time gaps over 0.5 s, jumps over 20 m and reversals over 0.5 m interrupt traces. Distance alignment uses the first arrival and linear interpolation between reliable neighbours. These are Viewer heuristics, not team-approved validation tolerances.
- The Michigan outline samples the installed `fast_lane.ai` at 401 equally spaced stations along the [profile's](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/blob/f42a606043b1c1d7a33c2933e96b16eaddbca144/course_profile.json) 3D gate-to-gate route. Its SHA-256 matches the profile. The map uses world X/Z in metres. Grey shows the reference route, not track edges. Coloured lines use recorded positions.

## Pending external formats

[Recorder #7](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder/issues/7) has no released standalone contract on the inspected main branch. The provisional adapter uses [this JSON](examples/michigan.json) and [CSV](examples/michigan.csv) with `format: "ac-standalone"`, `schema_version: 1`, `completed: true`, and matching CSV basename. CSV units are seconds, km/h, pedal percentages (0–100) and optional distance/X/Z in metres. The model retains course source, timing basis, session ID, lap number and elapsed lap boundaries. Update the adapter and fixtures against actual Michigan and circuit files before release.

For optional mini-sectors, place [michigan18.json](examples/michigan18.json) beside the runs. Sections must be contiguous, cover zero through the reported length and match track, layout, course version, direction and scale. A missing crossing leaves the split blank. Confirm the actual definition format when [Track #1](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/issues/1) lands.

## Validation record

Windows x64, Node 22.17.1, Electron 44.12.2. The clean dependency install, build and 13 Vitest cases passed. The desktop smoke check passed with the bundled examples. An additional local check loaded a legacy 118.021 s Michigan Practice pair with 7,116 samples in single-run mode. Raw driver data is excluded.

Still needed for full acceptance of #2 and #3:

- Verify real standalone Michigan and circuit exports against saved channels, boundaries, provenance and units.
- Record two compatible Michigan Practice runs with a known slowdown. Check the gap location and finish against the agreed timing precision. Confirm the direction field or a documented direction rule before comparing.
- Verify official section definitions against both runs. Keep synthetic results separate from driving evidence.
