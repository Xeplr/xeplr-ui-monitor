# @xeplr/ui-monitor — map

The UI of the xeplr-monitor app (its `ui/` uses this package): three pages — Monitor (watched
systemd services, start/stop/restart/kill, live/history logs, audit), Server (host memory/CPU/
disks), Backup connections (DB servers + S3 or a Google Drive shared-drive folder for backup jobs). Talks to xeplr-monitor's
`/api/monitor`. Sign-in, token and router come from the host (`@xeplr/ui-account`). Strict MVC.

## Where things are
Model (no React):
- `src/monitorApi.js` — `createMonitorApi({ fetch, stream, base })` → every endpoint (`services`, `act`, `logs`, `audit`, `host`, `settings`, `connections`…) and `follow()` (SSE log, reconnect after `RECONNECT_MS`); `query()`.
- `src/monitorFormat.js` — words/tones for services and logs: `stateOf`, `keeps` (grep+level filter), `appended` (cap), `needsConfirm`, `confirmText`, `concerns(status, processes, doing?)`, `memoryText`, `processState`, `threadKind`, `durationText`, `busyWith` (a `stream` request — a live channel — is never the work), `LONG_REQUEST_MS`, `spanTimes`, `LEVELS`.
- `src/serverFormat.js` — host numbers: `gb`, `share`, `uptimeText`, `memoryParts`, `cacheBreakdown` (not exported from index), `diskState`, `serverConcerns`.
- `src/historyFormat.js` — the history as `@xeplr/ui-charts` ChartOptions: `RANGES`, `rangeTimes`, `memoryChart` (highest + spike dots + limit), `cpuChart`, `requestsChart`, `oldLogsWarning` (requests but none answered → the app's @xeplr/logs is older than 1.0.8), `timesChart`, `logChart`, `serverMemoryChart`, `serverCpuChart`, `highlights`, `trafficRows`. One value axis per chart, always.
- `src/connectionsFormat.js` — `KINDS` (postgres, mysql, s3, drive), `blankDraft`, `draftOf`, `withKind`, `validateDraft`, `bodyOf` (secrets only when typed on edit), `keyFileOf` (a Drive key file's text → `keyText`/`keyEmail`/`keyError`), `isFolderRef`.
Controllers (hooks, no JSX):
- `src/useMonitorServices.js` — list (5 s poll), URL `service`/`view`, `ask()` → `raiseConfirm` → `run()` → `raiseSnackbar`, `actionsFor()`, add/edit/remove forms, audit.
- `src/useServiceDoing.js` — `doing` of the open running service (`api.doing`, GET `/services/:unit/doing`), every 5 s, aborted on change/unmount.
- `src/useServiceLogs.js` — live follow vs history, URL `tab`/`grep`/`level`, pause/held/resume, `KEEP` 5000 lines.
- `src/useServerStats.js` — `host()` + `services()` 5 s poll; `open(unit)` navigates to `monitorPath`.
- `src/useHistory.js` — `useServiceHistory`, `useServerHistory`, `useTraffic`: URL `range` (+ `traffic`), read again each minute, AbortController on change/unmount (the server cancels its query).
- `src/useMonitorSettings.js` — `self` (the API's own unit). `src/useBackupConnections.js` — connections list + form/test/remove; `setKeyFile(file)` reads a Drive key file in the browser.
Designs (props only): `src/designs/MonitorScreen.jsx` (`{ c, logs, history, traffic, doing, settings, title }`; `Doing` panel `#xeplr-monitor-doing`), `ServerScreen.jsx` (`{ s, history }`), `HistoryParts.jsx` (`RangePicker`, `ServiceHistory`, `ServerHistory`, `TrafficView`; chart colours read from `--xm-*` vars), `ConnectionsScreen.jsx` (`{ b }`), `monitor.css`.
Validation: `src/validateDesign.js` — `SCREEN_RULES`, `SERVER_RULES`, `CONNECTION_RULES` (selector + label + optional `when(controller)`; the form needs a password input, or for Drive a `input[type=file][name=key]`).
Pages: `src/pages.jsx` — `MonitorPage`, `ServerPage`, `ConnectionsPage`: controller + `useDesignCheck(rules, controller)` (from `@xeplr/ui-utils`) + `design || default`; missing elements render `Broken`.
`src/index.js` — re-exports all of the above.

## Flow
- `MonitorPage` → `useMonitorSettings` → `useMonitorServices({ self })` → `useServiceLogs({ unit: selected })` → `useDesignCheck(SCREEN_RULES, c)` → `MonitorScreen`.
- Action: button `data-xeplr-action` → `c.ask(unit, action)` → confirm if `needsConfirm` → `api.act()` → POST `/services/:unit/:action` → status patched into `list` → `load()`.
- Live log: effect on `[unit, mode]` → `api.logs(unit, { lines: 300 })` → `api.follow()` → `authEventStream` `/logs/live`; cleanup calls `stop()` (ends the server's journalctl).

## To change X, edit Y
- New endpoint → `monitorApi.js` → `createMonitorApi` return object
- Which actions are enabled → `useMonitorServices.js` → `actionsFor()`
- Which actions ask first / confirm wording → `monitorFormat.js` → `needsConfirm()` / `confirmText()`
- "Needs a look" rules for a service → `monitorFormat.js` → `concerns()` (where the CPU goes → `busyWith`, `threadKind`); for the server → `serverFormat.js` → `serverConcerns()`
- Log filtering / levels → `monitorFormat.js` → `keeps()`, `LEVELS`; history time span → `spanTimes()`
- Poll interval → `POLL_MS` in `useMonitorServices.js` and `useServerStats.js`
- Connection form checks / sent body → `connectionsFormat.js` → `validateDraft()` / `bodyOf()`
- Required elements of a design → `validateDesign.js` (and keep the matching `id` in the default design)
- Layout / theme → `designs/*.jsx`, `designs/monitor.css` (`xeplr-monitor-*`, `--xm-*` vars)
- A chart → `historyFormat.js` (its ChartOptions; the test passes each through `chartOptionsToOption` and fails on a warning); where it shows → `designs/HistoryParts.jsx`; a new range → `RANGES` (the API caps at 30 days)

## Rules and traps
- Design ids are a contract: renaming `#xeplr-monitor-log`, `#xeplr-monitor-services`, `[data-xeplr-action="restart"]` etc. in a design without updating `validateDesign.js` replaces the page with `Broken`.
- URL rule: opening a service/audit pushes history (`select`, `showAudit`); mode/grep/level use `{ replace: true }`.
- `fetch` must be `authFetch` (resolves parsed JSON, throws with `.status`); `follow` needs `stream: authEventStream` (EventSource can't send the token). A 4xx in `follow` is final, other errors reconnect.
- Never stop/kill `self`; `actionsFor` blocks it. Secrets in `useBackupConnections` live only in `draft` (Drive: `keyText`); never log them. A new destination kind = `KINDS` + `validateDraft`/`bodyOf` + its form branch in `ConnectionsScreen.jsx` + a `CONNECTION_RULES` line, matching `@xeplr/backups` `checked()`.
- Polls skip while `document.hidden`. The 5-second polls are not aborted on unmount or overlap; the history reads are (they can be slow, and the server cancels the query).
- Never two value axes on one chart (the dataviz rule): a second measure is a second chart.
- No fixed `ticks.interval` on the time axis: ECharts spaces labels by width; one counted from the points overprinted in the three-across layout (the test draws each case at 380 px with ECharts SSR).
- `useServerStats` uses `useNavigate`, so `ServerPage` needs a Router.

## Test
- `npm test` (`node --test test/*.test.js`), no services needed. `test/monitorFormat.test.js` — `monitorFormat`, `serverFormat`, `query()`; `test/connectionsFormat.test.js` — form defaults, validation, body (S3 and Drive); `test/historyFormat.test.js` — ranges, units, each chart's rows and series, every chart drawable by `@xeplr/ui-charts` with no warning, time labels never overprinting at 380 px (real ECharts SSR), `oldLogsWarning`, highlights, traffic rows. Hooks, designs and pages are untested here; checked in xeplr-monitor's `ui/`.
