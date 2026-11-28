# @xeplr/ui-monitor — map

The UI of the xeplr-monitor app (its `ui/` uses this package): three pages — Monitor (watched
systemd services, start/stop/restart/kill, live/history logs, audit), Server (host memory/CPU/
disks), Backup connections (DB servers + S3 for backup jobs). Talks to xeplr-monitor's
`/api/monitor`. Sign-in, token and router come from the host (`@xeplr/ui-account`). Strict MVC.

## Where things are
Model (no React):
- `src/monitorApi.js` — `createMonitorApi({ fetch, stream, base })` → every endpoint (`services`, `act`, `logs`, `audit`, `host`, `settings`, `connections`…) and `follow()` (SSE log, reconnect after `RECONNECT_MS`); `query()`.
- `src/monitorFormat.js` — words/tones for services and logs: `stateOf`, `keeps` (grep+level filter), `appended` (cap), `needsConfirm`, `confirmText`, `concerns`, `memoryText`, `processState`, `spanTimes`, `LEVELS`.
- `src/serverFormat.js` — host numbers: `gb`, `share`, `uptimeText`, `memoryParts`, `cacheBreakdown` (not exported from index), `diskState`, `serverConcerns`.
- `src/connectionsFormat.js` — `KINDS`, `blankDraft`, `draftOf`, `withKind`, `validateDraft`, `bodyOf` (secrets only when typed on edit).
Controllers (hooks, no JSX):
- `src/useMonitorServices.js` — list (5 s poll), URL `service`/`view`, `ask()` → `raiseConfirm` → `run()` → `raiseSnackbar`, `actionsFor()`, add/edit/remove forms, audit.
- `src/useServiceLogs.js` — live follow vs history, URL `tab`/`grep`/`level`, pause/held/resume, `KEEP` 5000 lines.
- `src/useServerStats.js` — `host()` + `services()` 5 s poll; `open(unit)` navigates to `monitorPath`.
- `src/useMonitorSettings.js` — `self` (the API's own unit). `src/useBackupConnections.js` — connections list + form/test/remove.
Designs (props only): `src/designs/MonitorScreen.jsx` (`{ c, logs, settings, title }`), `ServerScreen.jsx` (`{ s }`), `ConnectionsScreen.jsx` (`{ b }`), `monitor.css`.
Validation: `src/validateDesign.js` — `SCREEN_RULES`, `SERVER_RULES`, `CONNECTION_RULES` (selector + label + optional `when(controller)`).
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
- "Needs a look" rules for a service → `monitorFormat.js` → `concerns()`; for the server → `serverFormat.js` → `serverConcerns()`
- Log filtering / levels → `monitorFormat.js` → `keeps()`, `LEVELS`; history time span → `spanTimes()`
- Poll interval → `POLL_MS` in `useMonitorServices.js` and `useServerStats.js`
- Connection form checks / sent body → `connectionsFormat.js` → `validateDraft()` / `bodyOf()`
- Required elements of a design → `validateDesign.js` (and keep the matching `id` in the default design)
- Layout / theme → `designs/*.jsx`, `designs/monitor.css` (`xeplr-monitor-*`, `--xm-*` vars)

## Rules and traps
- Design ids are a contract: renaming `#xeplr-monitor-log`, `#xeplr-monitor-services`, `[data-xeplr-action="restart"]` etc. in a design without updating `validateDesign.js` replaces the page with `Broken`.
- URL rule: opening a service/audit pushes history (`select`, `showAudit`); mode/grep/level use `{ replace: true }`.
- `fetch` must be `authFetch` (resolves parsed JSON, throws with `.status`); `follow` needs `stream: authEventStream` (EventSource can't send the token). A 4xx in `follow` is final, other errors reconnect.
- Never stop/kill `self`; `actionsFor` blocks it. Secrets in `useBackupConnections` live only in `draft`; never log them.
- Polls skip while `document.hidden`; requests are not aborted on unmount or overlap.
- `useServerStats` uses `useNavigate`, so `ServerPage` needs a Router.

## Test
- `npm test` (`node --test test/*.test.js`), no services needed. `test/monitorFormat.test.js` — `monitorFormat`, `serverFormat`, `query()`; `test/connectionsFormat.test.js` — form defaults, validation, body. Hooks, designs and pages are untested here; checked in xeplr-monitor's `ui/`.
