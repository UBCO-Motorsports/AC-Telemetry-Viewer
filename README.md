# AC Telemetry Viewer

UBCO Motorsports drivers use the Viewer to review saved Assetto Corsa runs offline on Windows. Compare braking points, see when you got back on the throttle and find where you gained or lost time.

- [Install and use](docs/INSTALL.md)
- [Driver guide and setup](VIEWER.md)
- [UI contributor guide](docs/UI.md)
- [Release build and checklist](docs/RELEASE.md)
- [Synthetic examples](examples)

The [Windows installer](docs/INSTALL.md) bundles the Electron runtime and application assets. It installs per user with desktop and Start menu shortcuts, and it opens completed files locally without an external browser. The [standalone Recorder](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder) saves direct Assetto Corsa runs; earlier Telemetry Tool exports remain supported. Build the installer with `npm run package`; see [docs/RELEASE.md](docs/RELEASE.md).

## Review one run

1. Finish a timed Michigan 18 Practice run and wait for the Recorder to confirm the save. To try the pilot without driving, use the synthetic Michigan 18 and standard-circuit files in the examples folder.
2. Launch the Viewer. It checks the Recorder folder and opens the newest completed driver run. Synthetic examples require manual selection. Use **Choose recordings folder** to open another folder containing matching CSV and JSON files.
3. Choose a track and run. Each run opens on its own. Refresh also clears any reference.
4. Review the run or lap time, speed, throttle and brake against elapsed time. This view works without a distance scale. Open **Recording info** for missing channels and skipped files. Use **Refresh and load latest run** after a save finishes.

## Compare two runs

Use **Compare with…** to select an earlier reference. The fastest compatible run is listed first. Choose **Single run** to clear it. The track, layout, release, profile token, course version, car, direction, timing basis and distance scale must match. Compatible native AC laps without distance use elapsed seconds. The lap-time difference compares finish times. Select **Show synthetic references…** and confirm to compare an example. Readable runs with unverified comparison details stay in single-run mode.

For distance-based runs, move the cursor over the charts to compare both runs at the same distance. The time gap is the selected run’s elapsed time minus the reference time. A gap of **+0.300 s at 250 m** means the selected driver arrived there 0.300 seconds later.

Recorded coordinates supply the driving lines. Matching course definitions add times for short sections called mini-sectors. Gaps in the traces and dashes in the table indicate unavailable or unreliable measurements. The example splits are synthetic. Validation with two compatible Practice runs is still pending.

## Analysis views

Use the **View** dropdown in the blue toolbar to switch between three views.

- **Run comparison** shows a saved run alone or against a compatible reference. Yellow follows the selected run, red follows the reference and white shows the time gap. Choose [Calculated channels](docs/MATH.md) for derived values. Drag across any chart to zoom. The bottom chart starts on speed and lets you pick a different channel.
- [Live](docs/LIVE.md) shows current speed, throttle and brake with rolling plots. Start and stop recordings in the standalone Recorder.
- [Lap history](docs/STINTS.md) groups laps by session, lists incomplete attempts, compares compatible stints and opens individual laps.

![Run comparison with synthetic example data](docs/screenshots/full.png)

## Implementation

The [Electron app](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/5) uses React and TypeScript. The main process reads local files. The UI requests recordings through a restricted bridge. Parsing and comparison logic can be tested independently of the desktop UI.

Follow the [Windows Viewer epic](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/1), [recording import and compatibility](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/2) and [comparison dashboard](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/3) for release and validation work.
