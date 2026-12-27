# Working on the Viewer UI

Start with [the driver guide](../VIEWER.md) and the three synthetic runs in [examples](../examples). The app opens local files directly. No development server is needed.

![Michigan example with the Slowdown section selected](screenshots/comparison.png)

## Component index

Paths below are relative to [src/renderer](../src/renderer). Import common controls from `components/ui`. Keep feature-specific code in its own folder.

| Location | Components and responsibility |
| --- | --- |
| `index.tsx`, `App.tsx` | Install the theme, mount React, load the catalog and select runs. |
| `components/ui/index.tsx` | Button, IconButton, Icon, Tooltip and Dropdown handle controls, native tooltips, keyboard input and accessible names. |
| `components/ui/index.tsx` | Panel, PanelHeader, Divider and ColourIndicator provide shared structure. EmptyState and StatusMessage show unavailable data and errors. |
| `components/layout/Toolbar.tsx` | TitleBar, Toolbar, RunSelector and Recording handle branding, selectors and recording details. Windows owns the caption buttons. |
| `components/layout/Dashboard.tsx` | Dashboard and Workspace own axis, aligned rows, range and cursor. |
| `components/telemetry/` | ChartStack places rows and the shared cursor. TelemetryChart owns one uPlot instance. TelemetryValue formats a row. OverviewChart selects the visible interval. |
| `components/map/` | DrivingLines, Paths and MiniMap draw X/Z metres. Geometry, fit and zoom math live in `geometry.ts`. |
| `components/sectors/SectorTable.tsx` | SectorTable renders matching splits, signed differences and section selection. |
| `components/live/LiveView.tsx` | LiveView polls the read-only live snapshot and shows current values and rolling plots. CSS lives in `live.css`. |
| `components/history/HistoryView.tsx` | HistoryView lists sessions, laps and incomplete attempts, compares compatible stint trends and opens a lap. Logic lives in `src/telemetry/stints.ts`. |
| `utils/` | Axis search, range constraints, active section and display formatting. |

## Change the theme or an icon

Edit `colours` and `tokens` in [theme/index.ts](../src/renderer/theme/index.ts). For example, edit `colours.runSelected` once, then rebuild. The canvas reads that property, while the indicators, map and readouts use `var(--runSelected)`. The main process imports the same module for its window colours. Keep the module free of top-level DOM access. Numeric length tokens become CSS pixels. Font weights remain unitless.

Global type and font faces live in `styles/global.css`. The local variable fonts are [Inter](https://github.com/rsms/inter/tree/master/docs/font-files) and [Roboto Mono](https://github.com/google/fonts/tree/main/ofl/robotomono). Replace the file and licence in `assets/`, update the font face and family tokens together, then check the chart labels after a cold launch. The build emits the fonts and copies licence files to `dist/licenses`.

For a new icon, take the path data from the 24 px Rounded SVG in [Google Material Symbols](https://github.com/google/material-design-icons/tree/master/symbols/web). Check its viewBox is `0 -960 960 960`, then add its name and path to `assets/icons.json`. The Icon name type updates automatically. Retain the Apache licence. The title mark is a local stripe motif. Replace it in TitleBar if approved team artwork becomes available.

## Add a component or panel

Put a new feature next to its CSS. Use the UI exports and provide visible labels or accessible names. This example resets an interval and picks a run using the ID the main process supplied.

```tsx
import { Button, Dropdown, IconButton } from '../ui'

<Button onClick={() => change(domain)}>Full run</Button>
<IconButton icon="refresh" label="Refresh" onClick={() => refresh()} />
<Dropdown label="Selected run" display={run.file} value={run.id} onChange={choose}>
  {group.map(r => <option key={r.id} value={r.id}>{r.file}</option>)}
</Dropdown>
```

For a new panel, compose `Panel` and `PanelHeader` in Workspace. Pass the relevant row or range as props. Adjust the grid in `styles/layout.css` and check the minimum size. Keep file access behind the existing preload bridge. Never pass a renderer-supplied file path to Node.

## Add a channel

Confirm the saved field and units first. Update `src/telemetry/model.ts`, the matching parser in `parse.ts`, and interpolation in `compare.ts` if the signal is new. Discrete signals need their own alignment rule. Add a fixture for missing values and check both time and distance modes.

Insert an entry into [channels.ts](../src/renderer/components/telemetry/channels.ts) in display order. This is the existing brake pattern.

```ts
{
  id: 'brake', label: 'Brake', unit: '%', digits: 1, bounds: [0, 100],
  read: (row, side) => row[side]?.brake ?? null
}
```

Omit bounds for automatic scaling. Keep zero distinct from null. Only the comparison gap needs one signed trace. Math channels are defined in `src/telemetry/math.ts`, carry `math: true`, and appear only when **Math** is selected. Update chart-count assertions in `tests/smoke.cjs` if the default channel count changes.

## Synchronization

`align` produces one ordered grid with nulls at gaps. The cursor is a row index. ChartStack finds its nearest sample by binary search. The same row drives the readouts, map markers and active section. Cursor changes reuse chart instances and recorded paths.

The overview spans the full axis. Its handles change the range in metres or seconds. Workspace snaps the interval to rows and clamps the cursor. Selecting a section centres the cursor and converts its boundaries to elapsed time when needed. The map fits those X/Z points with equal scaling. Manual map zoom is independent until the range or window changes. The ribbon is a visual reference only.

## Verify changes

From the repository root in PowerShell, follow [first-time setup](../VIEWER.md#run-from-source), then run the following checks.

```powershell
npm run build
npm test
$env:VIEWER_CAPTURES = "$PWD\misc\screens"
npm run smoke
Remove-Item Env:VIEWER_CAPTURES
npm start
```

The optional capture directory receives synthetic screenshots only. The smoke test uses temporary Recorder settings. It checks the restricted bridge, local fonts and icons, sector selection, aligned axes, cursor, zoom, pan, range handles, run selectors and refresh. Review captures at 1920×1080, 1672×941, 1600×900, 1366×768 and 940×690. Windows can round native frame dimensions at 125% scaling. The test checks exact dashboard dimensions separately. Electron page captures omit native caption controls.

For a manual check, drag the title bar, maximize and restore the window, and tab through the controls. Click **Slowdown**, then **Full run**. Check the [circuit example](screenshots/circuit.png) for a usable elapsed-time view without a map. Keep real driver files outside the repository.
