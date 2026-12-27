# Build and validate the Windows package

## Repeatable build

On Windows x64 with Node.js 22.17 or newer, from the repository root in PowerShell:

```powershell
npm ci
npx --no-install install-electron
npm run package
```

`npm run package` runs the TypeScript check and local bundle, then Electron Builder.
The unsigned installer is written to
`release\AC-Telemetry-Viewer-<version>-Setup.exe`. The build bundles the Electron
runtime and application assets in one installer; run `npm run package:dir` instead to
get only the unpacked application under `release\win-unpacked\`.

The installer is built from `electron-builder.yml`. It sets a per-user install, adds
desktop and Start menu shortcuts, keeps application data on uninstall and uses the
`AC Telemetry Viewer` launch entry point. The main process takes a single-instance
lock: launching the executable while the Viewer is open focuses the existing window
and refreshes the newest complete run.

## Release checks

Check these items on each release build and record the result here.

- [ ] `npm run build` and `npm test` pass from a clean `npm ci`.
- [ ] The installer runs without administrator rights and creates both shortcuts.
- [ ] The shortcut launches offline with Assetto Corsa running or closed.
- [ ] The taskbar supports **Pin to taskbar** and the pinned icon launches the Viewer.
- [ ] Refresh opens a newer completed run while the Viewer stays open.
- [ ] Launching the Viewer again from a shortcut focuses the open window and shows the latest run.
- [ ] Unreadable, empty, single-run and incompatible-recording folders show clear messages.
- [ ] Updating and uninstalling keep recordings and Recorder settings intact.
- [ ] A second team member installs offline on a Windows PC and opens two complete Michigan Practice runs.

## Validation record

| Date | Version | Build | Checks performed | Pending |
| --- | --- | --- | --- | --- |
| 2026-12-27 | 0.1.0 | `npm run package` on Windows x64, Node 22.17.1 | See the issue #4 pull request for the local build and checks | Second team member offline install, pinned taskbar check and real Practice runs |

Keep real driver files outside the repository.
