# Install and use AC Telemetry Viewer

## Install on Windows

1. Download `AC-Telemetry-Viewer-<version>-Setup.exe` from the release.
2. Run the installer. It installs for the current user in
   `%LOCALAPPDATA%\Programs\AC Telemetry Viewer` and creates desktop and Start menu
   shortcuts named **AC Telemetry Viewer**. It needs no administrator rights, browser,
   hosted server, Node.js or Python.
3. Open **AC Telemetry Viewer** from the desktop shortcut. To pin it to the taskbar,
   right-click the shortcut or the running taskbar icon and choose **Pin to taskbar**.
   The installed executable is
   `%LOCALAPPDATA%\Programs\AC Telemetry Viewer\AC Telemetry Viewer.exe`.

The Viewer reads the folder configured by the Recorder. It never changes Recorder
settings or recordings. To open another folder, choose **Choose recordings folder**.

## Open and review a run

1. Save a completed run in the Recorder, then open the Viewer. It shows the newest
   complete run in the Recorder folder.
2. If the Viewer is already open, launch it again or use **Refresh and load latest run**. It reloads the
   folder and shows the newest complete run.
3. Choose another run, reference or section with the toolbar and section table.
   Hover over a chart or use the keyboard to move the shared cursor.

## Update and remove

Run a newer installer to update the Viewer in place. To remove it, use
**Settings > Apps > Installed apps > AC Telemetry Viewer > Uninstall** or the Start
menu uninstall shortcut. Removing or updating the Viewer does not delete recordings,
Recorder settings or the Recorder. The Viewer has no separate updater channel.

## Troubleshooting

- **No complete recordings available:** check that each CSV has a same-name JSON
  beside it, then choose the recordings folder. Refresh after the Recorder confirms a save.
- **Recorder settings are missing or unreadable:** choose the folder manually. The
  Viewer keeps that choice until you quit and does not edit the settings file.
- **The run opens in single-run mode:** the file lacks a verified layout, course
  version, direction, timing basis or distance scale. It stays available for review
  but is not compared with another run.
