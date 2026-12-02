# AC Telemetry Viewer

AC Telemetry Viewer is a planned offline Windows desktop app from UBCO Motorsports for reviewing Assetto Corsa driving sessions. It helps drivers see when they braked, how quickly they returned to throttle, and where they gained or lost time between runs. Development starts with Michigan 18 autocross and a standard circuit.

The [AC Telemetry Recorder](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder) captures data from Assetto Corsa and saves completed runs. The Viewer opens those saved files for analysis. The planned standalone workflow runs locally on Windows without Telemetry Tool or an external browser.

**Status:** The app is in planning and development. The workflow below describes the pilot and planned features.

## First pilot

1. Open AC Telemetry Recorder, start recording, and finish a timed Michigan 18 run or a lap on a standard circuit.
2. Wait for the Recorder to confirm that the completed run was saved.
3. Open the Windows Viewer and load the saved recording.
4. Review the run or lap time and plot speed, throttle, and brake against elapsed time. The Viewer will identify unavailable channels and unreadable recordings.

The pilot shows one completed run at a time. It uses elapsed time, so a track-specific distance scale is optional for this view. See the [pilot dashboard issue](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/3) and [Windows packaging issue](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/4).

## How the full dashboard will work

- **Find completed recordings.** The Viewer will read the Recorder's configured folder or let the driver choose a folder. It will read sampled data from CSV files and run details from matching JSON files. Incomplete or still-changing exports will be skipped.
- **Choose a reference run.** The dashboard will open the latest completed run and suggest the fastest earlier compatible run. Comparison requires matching track, layout, course version, car, direction, and distance scale. The driver can choose another compatible reference. Readable recordings with incomplete compatibility information can still be reviewed individually.
- **Compare at the same point on the course.** The dashboard will align runs by distance and show speed, throttle, brake, and time gap. A gap of +0.30 seconds at 250 metres means the selected run reached that point 0.30 seconds after the reference. When the required data is available, the Viewer will show driving lines on a map and times for short course sections called mini-sectors. Plots and section times will flag missing or unreliable data.

See [recording import and compatibility](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/2) and the [run comparison dashboard](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/3).

## Planned follow-up

- [Live telemetry](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/8) will display selected channels while the Recorder is running.
- [Math channels](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/7) will calculate derived measurements from equivalent simulator and real-car logger inputs.
- [Stint analysis](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/9) will group laps by session and compare trends across longer driving periods.

## Implementation

The [Windows Viewer epic](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/1) tracks the post-run release. The [Electron foundation](https://github.com/UBCO-Motorsports/AC-Telemetry-Viewer/issues/5) uses React and TypeScript for the interface. Electron's main process will read local files, and the interface will request recording data through a restricted bridge. Parsing and comparison logic will be testable independently of the desktop UI. [Standalone capture](https://github.com/UBCO-Motorsports/AC-Telemetry-Recorder/issues/7) is tracked in the Recorder repository.
