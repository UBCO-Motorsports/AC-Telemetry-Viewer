# AC Telemetry Viewer

Review saved Assetto Corsa recordings offline on Windows. See [Install and use](docs/INSTALL.md) for the Windows installer, shortcuts, updates and removal.

## Open a recording

1. Launch the Viewer. It checks the Recorder folder automatically. To use another location, click **Choose recordings folder** and select the directory containing the CSV and its same-name JSON. Your choice updates the shared Recorder folder. The Viewer preserves the other settings and leaves exports untouched.
2. Choose the **track and version**, then the **yellow run**. Run numbers follow save order within that course and folder. Check the date and filename in the dropdown. **Refresh and load latest run** rescans the folder for completed recordings. **Recording info** shows the folder path, file details and notices.
3. Opening or refreshing a run starts in **Single run**. Select **Compare with…** to add a red reference. The fastest compatible earlier driver run appears first. Use **Show synthetic references…** to include examples and confirm before comparing. Folder selection, refresh and Recorder activation return to **Run comparison**. A single run opens against elapsed seconds. Choose **Distance** if available. Unverified exports stay in single-run mode.
4. Hover over a plot or tab to the chart cursor and use the arrow keys, Home or End. The readouts and both map markers follow that row. A **+0.300 s** gap means the selected driver arrived 0.300 s later. Negative means faster. The finish gap uses saved times even if a gate sample is missing.
5. Choose a section to focus the charts and map. Blue marks the current section. Green means time gained and red means time lost. A dash indicates missing data. If a section lacks a reliable time crossing, switch to distance to inspect it.
6. Left-drag across a telemetry plot to highlight a stretch. The bottom handles follow your selection. Release to zoom the plots and map or press **Escape** to cancel. On a timed chart the selection uses seconds.
7. Choose a channel from the dropdown beside the bottom chart. It starts on **Speed**. Drag either handle to refine your selection or move the shaded range to pan. Keyboard users can tab to either edge or the range and use the arrow keys. **Full run** restores the full axis. Use the wheel or **−** and **+** to zoom the map, drag to pan and **Fit** to see the whole course. The inset shows the viewport. Missing coordinates leave the marker absent.

Use the **View** dropdown to switch between **Run comparison**, **Live** and **Lap history**. Use **Run comparison** for both single runs and comparisons. Switching views keeps your selected interval, map zoom and channel choices. Start and stop recordings in the standalone Recorder.

Choose **Lap history** to browse sessions, incomplete attempts and stint trends. See [lap history and stints](docs/STINTS.md).

Choose **Live** to watch speed, throttle and brake while the Recorder runs. See [live telemetry](docs/LIVE.md).

Choose **Calculated channels** in the Telemetry header for acceleration, pedal overlap and kinetic energy per mass.

- Click the **eye** to collapse a chart to a thin strip. Click the eye again to expand it. The bottom chart still offers every available channel.
- Drag the **six dots** on the left of a row to the yellow insertion line. You can also focus the grip and use the up and down arrow keys. Your order and collapsed rows stay in place until you quit.
- Click **ⓘ** to the right of the eye on an expanded row to see its source columns, units and any calculation. See [math channels and logger mapping](docs/MATH.md).

## Pilot examples

Use **Choose recordings folder** and select [examples/pilot](examples/pilot) to open the two standalone Recorder pilot exports:

- `recorder-michigan18` (64.000 s, Michigan 18 v0.1 / course 1, 1,137.918 m). The view opens in single-run mode with elapsed time, speed, throttle and brake; choose **Distance** to plot against metres and see the driving line.
- `recorder-imola` (128.000 s, native circuit lap 1). Compatible native AC laps use elapsed seconds for speed, throttle and brake. The displayed difference compares total lap times. Matching seconds do not imply matching positions. Without X/Z data, plots use the full window width.

`tests/pilot.test.ts` checks that elapsed time and every displayed channel match the saved CSV samples for both examples. Both files are **synthetic** exports from the Recorder repository. Real driving exports still need the same check.

For a demonstration of the full comparison, select [examples](examples). These are **synthetic** files. The Michigan example takes 82 s against an 80 s reference. Between 449.9088 and 562.386 m the gap grows from zero to +2 s. Select the 65 s circuit example to try elapsed-time review without distance or coordinates. The example splits are demonstration boundaries only.

![Synthetic Michigan comparison](docs/screenshots/comparison.png)

## Build the Windows installer

On Windows x64 with Node.js 22.17 or newer, run `npm ci`, then `npm run package` from PowerShell at the repository root. The installer is written to `release\AC-Telemetry-Viewer-<version>-Setup.exe`. See [docs/RELEASE.md](docs/RELEASE.md) for build details and the release checklist.

## Run from source

Use Windows x64 with Node.js 22.17 or newer and npm. In PowerShell at the repository root, install dependencies and cache the Electron binary once while online.

```powershell
npm ci
npx --no-install install-electron
npm run dev
```

After setup, `npm run build` checks TypeScript and bundles the application locally. `npm start` opens the existing build. No web server is required. Run `npm test` for the Vitest suite and `npm run smoke` after building for the Electron window check. The smoke test creates temporary settings pointing at the examples and exits after verification.

See the [UI contributor guide](docs/UI.md) for the component index, design tokens, channel configuration and optional screenshot capture.

## Recording rules

- [Recorder schema 1](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder/blob/a5e7ee7daae0b132356ff030a4a823ae8e9b1efe/record_michigan.py) uses a Telemetry Tool header and companion metadata. The Viewer checks filename, vendor ID, Practice event, date, track, car, duration and scale. It reads `LapDistance [m]`, not total odometer distance. The current Recorder does not declare direction. Those recordings remain single-run, including older files missing layout or course version.
- The main process reads `recordings_dir` from `%LOCALAPPDATA%\UBCO Motorsports\Michigan Telemetry\direct-settings.json`, then falls back to `settings.json` (schema 1). It accepts regular, directly contained files, rechecks both files after 350 ms and again during reads, and invalidates recording IDs on refresh. Limits per pair are 64 MiB CSV, 256 KiB JSON and 250,000 samples. Refresh after a pending save.
- Compare earlier saves only when track ID, layout ID (empty for default), course version, car, explicit direction, timing basis and metre scale agree. Times come from `saved_at_utc` with file modification time as a flagged fallback. Michigan 18 v0.1/course 1 uses 1,137.918 m and [v0.2/course 2](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/blob/f42a606043b1c1d7a33c2933e96b16eaddbca144/course_profile.json) uses 1,124.772 m. Matching lengths alone never qualify a pair.
- The Viewer checks elapsed start within 2 s and end within 0.01 s of the saved time. For profiled distance data it checks the first sample within 20 m or one eighth, whichever is smaller, all eighths in order and the final sample within 1 m. It rejects backward clocks. Missing values, time gaps over 0.5 s, jumps over 20 m and reversals over 0.5 m interrupt traces. Distance alignment uses the first arrival and linear interpolation between reliable neighbours. These are Viewer heuristics, not team-approved validation tolerances.
- The Michigan outline samples the installed `fast_lane.ai` at 401 equally spaced stations along the [profile's](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/blob/f42a606043b1c1d7a33c2933e96b16eaddbca144/course_profile.json) 3D gate-to-gate route. Its SHA-256 matches the profile. The map uses world X/Z in metres. Grey shows the reference route, not track edges. Coloured lines use recorded positions.

## Supported formats

- **Standalone Recorder** ([Recorder #7](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder/issues/7)): `format: "ac-standalone"`, `schema_version: 1`, `completed: true`, matching CSV basename. CSV units are seconds, km/h, pedal percentages (0–100) and optional distance/X/Z in metres. The Viewer checks `sample_count` and the exact CSV bytes against `csv_sha256`. Older pairs missing both are marked unverified. Optional `context` includes driver, setup ID, tires, pressures, weather and a note. The model keeps course source, timing basis, session ID, lap number, run number and elapsed lap boundaries. The pilot examples in [examples/pilot](examples/pilot) are copied from the Recorder's synthetic exports: Michigan 18 v0.1 / course 1 (64 s, 161 samples, 1,137.918 m) and native Imola lap timing (128 s, 321 samples, no distance). `tests/recorder.test.ts` checks both, plus a pair that changes during discovery.
- **Legacy Telemetry Tool** exports: CSV with a companion JSON metadata file and no `format` field.
- **Real logger** CSV exports: `format: "ac-logger"` with a channel map; see [math channels](docs/MATH.md).

The pilot examples are still synthetic. Replace them with real standalone exports from a Recorder build on Michigan 18 and a standard circuit when collecting driving evidence.

For optional mini-sectors, place [michigan18.json](examples/michigan18.json) beside the runs. Sections must be contiguous, cover zero through the reported length and match track, layout, course version, direction and scale. A missing crossing leaves the split blank. Confirm the actual definition format when [Track #1](https://github.com/UBCO-Motorsports/AC-Michigan-18-Track/issues/1) lands.

## Validation record

Windows x64, Node 22.17.1, Electron 44.12.2, 26 December 2026. Clean cached install, build and 19 Vitest cases passed. The shell launcher exited before Electron initialized. The same smoke checks passed in a staged desktop copy with the built files and bundled examples at 125% display scaling. An additional local check loaded a legacy 118.021 s Michigan Practice pair with 7,116 samples in single-run mode. Raw driver data is excluded.

27 December 2026: build, 35+ Vitest cases and the Electron smoke check passed, including the standalone Recorder pilot fixtures, live view, lap history, packaging and math channels. Pilot fixtures remain synthetic.

Still needed for full acceptance of #2 and #3:

- Verify real standalone Michigan and circuit exports against saved channels, boundaries, provenance and units.
- Record two compatible Michigan Practice runs with a known slowdown. Check the gap location and finish against the agreed timing precision. Confirm the direction field or a documented direction rule before comparing.
- Verify official section definitions against both runs. Keep synthetic results separate from driving evidence.
