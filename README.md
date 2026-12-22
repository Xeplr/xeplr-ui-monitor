# @xeplr/ui-monitor

Two pages of [`xeplr-monitor`](https://github.com/Xeplr/xeplr-monitor), a xeplr app:

- **`MonitorPage`**: see a server's services and how each one is doing, start, stop, restart or kill them, read their logs live or for a time range, and see **each one over time** (memory with its spikes, CPU, requests, response times, its log's warnings and errors) and the **busiest addresses** (the Requests tab).
- **`ServerPage`** (the app's Home): the machine itself — memory in GB (total, used, cache & buffers, free, available, swap, and one bar of how it divides up), **the services added to the monitor and what each is using**, CPU (in use now, cores, load), every disk (used, free, a bar each), uptime, OS and kernel, what needs a look, and **its memory and CPU over time**.

They are pages of an app made by `@xeplr/cli`: It is one page of an app made by `@xeplr/cli`: **sign-in, the side rail and who may do what are the app's** (`@xeplr/ui-account`, `@xeplr/auth`), not this package's.

It is built on the shared xeplr UI packages rather than its own copies of them:

| From | What the monitor uses it for |
|---|---|
| [`@xeplr/ui-utils`](https://www.npmjs.com/package/@xeplr/ui-utils) `useUrlParams` | What is open (service, log mode, search, level, audit view) lives in the URL |
| `@xeplr/ui-utils` `raiseConfirm` | "Are you sure?" before stop, kill and restart |
| `@xeplr/ui-utils` `raiseSnackbar` | The result of an action, or why it was refused |
| [`@xeplr/ui-account`](https://www.npmjs.com/package/@xeplr/ui-account) `authFetch`, `authEventStream` | Every request, with the app's sign-in token; the live log as server-sent events behind sign-in |
| `@xeplr/ui-utils` `TextFieldPage` | Every text box: adding and editing a service, searching the log |
| `@xeplr/ui-utils` `DropdownPage` | The log level: every line, warnings and errors, errors only |
| `@xeplr/ui-utils` `DateRangePage` (`withTime`) | When to read the log from: a quick preset, a single day, or a From–To range to the minute |
| `@xeplr/ui-utils` `NumberFieldPage` | How many lines to read at most |
| `@xeplr/ui-utils` `useDesignCheck` | A design missing its controls does not load (see below) |
| [`@xeplr/ui-table`](https://www.npmjs.com/package/@xeplr/ui-table) `XeplrTable` | The processes of a service, the audit log and the busiest addresses (sorting; filters and pages) |
| [`@xeplr/ui-charts`](https://www.npmjs.com/package/@xeplr/ui-charts) `XeplrChart` | Every chart of the history (a peer dependency: install it beside this package) |

Nothing is the monitor's own copy of a shared piece. `useDesignCheck` and `DateRange`'s `withTime` were added to `@xeplr/ui-utils` (1.1.8), and `authEventStream` to `@xeplr/ui-account` (1.5.2), for it.

Built the xeplr way, so the logic and the look can be swapped separately:

| Layer | Files | |
|---|---|---|
| Model | `monitorApi.js`, `monitorFormat.js`, `serverFormat.js`, `historyFormat.js` | Requests, and the pure rules: states in words, sizes, CPU %, memory against its limit, what needs a look, times, what a log filter keeps; the server's numbers in GB, shares, uptime, how memory divides. No React. |
| Controllers | `useMonitorSettings`, `useMonitorServices`, `useServiceLogs`, `useServerStats`, `useServiceHistory`, `useServerHistory`, `useTraffic` | State and handlers. No JSX. |
| Designs | `designs/MonitorScreen.jsx`, `designs/ServerScreen.jsx`, `designs/HistoryParts.jsx`, `monitor.css` | Presentation only; everything comes in as props. |
| Pages | `pages.jsx`: `MonitorPage`, `ServerPage` | Controllers and design wired together, with the design check. |

## Install

```bash
npm i @xeplr/ui-monitor @xeplr/ui-account @xeplr/ui-utils @xeplr/ui-table @tanstack/react-table react-router-dom
```

Peers: `react` 18 or 19, `@xeplr/ui-account`, `@xeplr/ui-utils`, `@xeplr/ui-table`, `@tanstack/react-table` 8, `react-router-dom` 6 or 7. The package ships `src/` with JSX and CSS imports, so it needs a bundler that compiles both (Vite does).

## Use it, in a xeplr app

```jsx
import { authFetch, authEventStream } from '@xeplr/ui-account'
import { createMonitorApi, MonitorPage } from '@xeplr/ui-monitor'

const monitor = createMonitorApi({ fetch: authFetch, stream: authEventStream, base: '/api/monitor' })

<Route path="/monitor" element={<MonitorPage api={monitor} />} />
```

The page sits under the app's router and sign-in (`NavPage`, `ProtectedRoute`). Every request carries the app's token; a route the person's roles do not include answers 403, and the page says so. The API is the app's `/api/monitor` routes (xeplr-monitor's `api/routes/monitor.js`).

Three levels:
1. **As it is:** `<MonitorPage api={monitor} />`.
2. **Your own look:** `<MonitorPage api={monitor} design={MyScreen} />` takes the same controllers.
3. **Your own page:** call the controllers yourself, or the model with no React at all:

```js
const services = await monitor.services()
const stop = monitor.follow('xeplr-bi-api.service', (line) => console.log(line.message))
```

`follow` reads the live log with `authEventStream`, since `EventSource` cannot send the token. After a drop it opens again by itself after 3 seconds; a refusal (4xx), or a problem the server reports, is final.

## A design must have what the monitor needs, or it does not load

After each render, the page checks its design for the elements it requires. If one is missing, the page shows an error naming it **instead of the design**, so a custom design that dropped the services list or the Restart button fails where its author sees it, rather than half-working. The check is `@xeplr/ui-utils`' `useDesignCheck`, run after every render since what is required depends on what is open; the rules are in `validateDesign.js`.

**Monitor (`SCREEN_RULES`):**
- `#xeplr-monitor-services` (the list) and `#xeplr-monitor-add` (the "Add a service" button)
- an `input` inside `#xeplr-monitor-add-unit` while adding
- for the selected service: a `[data-xeplr-action="restart"]` button, `#xeplr-monitor-log` and `#xeplr-monitor-history`, and while it runs `#xeplr-monitor-doing`
- `#xeplr-monitor-audit` on the audit view, `#xeplr-monitor-traffic` on the Requests view

**Server (`SERVER_RULES`)**, once the numbers are in from Linux:
- `#xeplr-monitor-memory` and `#xeplr-monitor-disks`

## What the controllers give a design

**`useMonitorSettings({ api })`:** `self` (the monitor API's own unit, which it will not stop or kill), `loading`, `error`. Any service can be added; the app's roles decide who may.

**`useServerStats({ api, monitorPath })`:** `services` (as `GET /services`), `servicesError`, `open(unit)` (to the Monitor page, with that service selected), `stats` (`GET /host`: `linux`, `host { name, os, kernel, arch, uptimeSeconds }`, `memory { totalBytes, usedBytes, freeBytes, availableBytes, buffersBytes, cacheBytes, sharedBytes, swapTotalBytes, swapUsedBytes }` counted the way `free` counts it, `cpu { cores, model, load, usePercent }`, `disks [{ device, mount, type, totalBytes, usedBytes, availableBytes }]`), `loading`, `error`, `reload()`. Asked again every 5 seconds while the tab is visible.

**`useMonitorServices({ api, self })`:**
- **The list:** `list`, `loading`, `loadError`. It is asked again every 5 seconds while the tab is visible.
- **What is open:** `view` (`services` | `traffic` | `audit`), `selected`, `select(unit)`, `showTraffic()`, `showAudit()`, `showServices()`, `audit`.
- **Actions:** `busy[unit]` and `ask(unit, action)`. Stop, kill and restart ask first with `raiseConfirm`; the result, or why it was refused, is shown with `raiseSnackbar`. A design draws neither. `actionsFor(service)` says which actions apply now: start only when it is down, and no stop or kill on the monitor's own service.
- **Adding:** `adding`, `openAdd`, `editAdd`, `saveAdd`, `closeAdd`.
- **Changing one in place:** `editing`, `openEdit`, `editEdit`, `saveEdit`, `removeEditing`, `closeEdit`. The label and the unit can be changed; "Stop watching it" removes it from the list.

**`useServiceLogs({ api, unit })`:**
- **The log:** `mode` (`live` | `history`), `setMode`, `lines` (filtered), `total`, `state` (`loading` | `live` | `reconnecting` | `ready` | `error`), `error`.
- **Filtering:** `grep`, `setGrep`, `level`, `setLevel`. History also has `range: { when, lines }` (`when` is a `DateRange` selection: a whole day from its first moment to its last, a time to the end of its minute, in the reader's time zone, see `spanTimes`), `setRange(patch)` and `readHistory()`.
- **Pausing:** `paused`, `pause()`, `resume()` (adds the `held` lines that arrived meanwhile) and `clear()`.
- **Size:** live keeps the newest 5,000 lines.
- **What runs:** following a log is one `authEventStream` request. Closing it (another service, history, leaving the page) ends the `journalctl` reading it on the server.

## How a service is doing

Each service in the list comes with its `status` and its `processes` (see xeplr-monitor's `api/README.md`). The ready-made screen shows:

- **In the list:** state, how long, memory, CPU now, and "N to look at" when something needs a look.
- **The facts:** state, running for, main process, **memory against its limit** ("67 MB of 256 MB (26%)"), **memory at most** (its peak), **CPU now** (from two readings; above 100% is more than one core), CPU used in all, **processes and threads** (against the thread cap), **swap**, restarts, how it last ended, whether it restarts by itself, at boot.
- **Needs a look** (`concerns(status, processes, doing?)`): memory at 90% of its limit or past `MemoryHigh`, restarts by itself, swap in use, threads near their cap, CPU at 90% or more, processes stuck waiting on disk or network (`D`), zombies (`Z`). With `doing`, the CPU line says where the work is ("CPU at 100%: mostly JavaScript (the main thread), 98%; POST /dashboards/…/run running for 4 min"), and a request running a minute or more is named even when the CPU is quiet. When a running service has none, it says so.
- **What it is doing** (`useServiceDoing({ api, unit, active })` → `{ doing }`, every 5 s while the service runs): where its CPU goes, thread by thread (`threadKind`: JavaScript on the main thread, Node's background work, memory clean-up, a native library such as DuckDB), and the requests it has started and not finished, longest first, with how long each has run. The requests need the app on `@xeplr/logs` 1.1 or later, which numbers its request lines; before that the panel says so. A page's live channel (a server-sent event stream, `stream: true`, from `@xeplr/logs` 1.2) is listed as "live channel · open …" and never counted as the work or as stuck.
- **What runs it:** the command systemd starts, its folder, its user, the unit file.
- **Processes:** every process of the service, the main one first, then by memory: PID, command, memory (and swap), CPU, threads, state in words, running for. A stuck or zombie process is red.

`percent`, `memoryText`, `processState`, `concerns`, `threadKind`, `durationText` and `busyWith` are exported for a design of your own.

## Over time: the history

xeplr-monitor records a reading of every watched service and of the server **every minute**, and counts what each service's log said, for 30 days (its `api/README.md`: History). The pages show it:

- **A service (the History section, under its facts):** the range (**1 hour, 24 hours, 7 days, 30 days**), then in words when memory and CPU were highest, how often it restarted or was down, how many errors its log wrote and how many requests it answered; then the charts:
  - **Memory**, the highest in each step, with **a dot where it went higher between two readings** (systemd's peak rose that minute, so a spike shorter than a minute still shows), and its limit dashed;
  - **CPU** (100% is one core): per minute, or the highest and the average per step;
  - **Requests** per step, stacked: answered, refused (4xx), failed (5xx); and **Response time**, average and slowest — only when its log reports requests;
  - **Warnings and errors** its log wrote per step.
- **The Requests tab:** the busiest addresses over the range, for every service or one: method, address (ids shown as `:id`), requests, failed, refused, the share not answered, average and slowest time.
- **The server (Home):** memory used, cache & buffers and the total; CPU.

Points come in steps that fit the range: a minute for an hour, 5 minutes for a day, 30 minutes for a week, 2 hours for a month. Each step keeps its **highest** memory and CPU, so a spike is never averaged away. One value axis per chart: memory, CPU, requests and times are never drawn against two scales.

**Requests are counted from the service's own log**: the line `@xeplr/logs` writes for every answered request, `← GET /reports/8fe1…/rows 200 73ms`, which every xeplr app writes. A service whose log has no such lines shows no request charts.

The range is in the URL (`?range=24h`; the hour is the default) and the Requests tab's service too (`?view=traffic&traffic=xeplr-bi-api.service`). The charts are read again every minute while the tab is visible; a read no longer wanted (another service, another range, the page left) is aborted, and the server cancels its query in Postgres.

Controllers: `useServiceHistory({ api, unit })`, `useServerHistory({ api, enabled })`, `useTraffic({ api, enabled })` → `{ range, setRange, ranges, data, loading, error, reload }` (and `unit`, `setUnit` for traffic). API: `history(unit, { from, to }, signal)`, `serverHistory(q, signal)`, `traffic({ unit, from, to, limit }, signal)`. The charts' options are `historyFormat.js` (`memoryChart`, `cpuChart`, `requestsChart`, `oldLogsWarning`, `timesChart`, `logChart`, `serverMemoryChart`, `serverCpuChart`, `highlights`, `trafficRows`), and the ready-made pieces `RangePicker`, `ServiceHistory`, `ServerHistory`, `TrafficView`. Colours come from the page's own `--xm-*` variables, so dark and light both follow; the two series colours pass the colour-blind and normal-vision checks on both. Time labels are spaced by each chart's width, never by a count of points, so narrow charts side by side do not overprint them.

**An app that logs only its refusals.** In production, `@xeplr/logs` older than 1.0.8 writes only refused (4xx) and failed (5xx) requests to the log, so monitor never counts the answered ones and the Requests chart reads as all refused. When a range holds requests and not one was answered, the service's history says so (`oldLogsWarning(h)`) and names the fix: update that app's `@xeplr/logs` to 1.0.8 or later.

## The server itself (`ServerPage`)

- **Memory, in GB:** total; used (what programs hold); cache & buffers (the kernel's, given back when a program needs it); free (not in use at all); **available** (what a new program could have without swapping — the number that says whether the server is short of memory); swap. One bar shows how it divides up: used (blue), cache & buffers (orange), free (the empty track), with a legend giving each in GB and percent.
- **Services:** each one added to the monitor, with its state, **memory** (and its share of the server's), its limit and how much of it is used, the most it has used, CPU now, processes and threads, restarts, running for, and how many things need a look. Its name opens it on the Monitor page: `<ServerPage api={monitor} monitorPath="/monitor" />` (the default). Someone whose roles do not include the services list still sees the server, and the reason the list is missing.
- **CPU:** in use now (from two readings), cores and model, load over 1, 5 and 15 minutes (more than the cores means work is waiting).
- **Disks:** each real filesystem once, with a bar, `X GB of Y GB used (N%) · Z GB free`. At 90% or more it says **Nearly full**, in words and in the warning colour.
- **Needs a look** (`serverConcerns`): less than 10% of memory available, half the swap in use, a disk 90% full, the 5-minute load over the cores.
- Not on Linux, the page says so instead of showing empty numbers.

The two bar colours are categorical slots 1 and 2 (blue, orange), checked for colour-blind and normal-vision separation on both the dark and the light surface (`--xm-series-1`, `--xm-series-2`, `--xm-track`); every value is also written next to its bar.

## Backup connections (`ConnectionsPage`)

The logins the backup jobs use, at the app's `/api/monitor/connections`:

```jsx
<Route path="/connections" element={<ConnectionsPage api={monitor} />} />   // title? design?
```

- **A database server** (Postgres or MySQL): host, port (5432 / 3306 by kind), user and password. The server only — each backup job chooses which of its databases to back up.
- **An Amazon S3 bucket:** bucket, region (ap-south-1 by default), folder (`backups` or inside it: the key's IAM policy writes only under `backups/`), access key ID and secret.
- **A Google Drive folder** (needs `@xeplr/backups` 0.3+): the folder's link, in a **shared drive** (a service account has no storage of its own, so a My Drive folder refuses it), and the service account's **key file** (.json), picked with a file input and read in the browser. The form shows only the address it signs in as.
- **Secrets go in and never come back.** The list shows "stored", S3 the key's hint (`AKIA…WXYZ`), Drive the service account's address. Editing one leaves the password or key blank: blank keeps the stored one, typing replaces it (an S3 key is both halves; a Drive key is a new file). The form's secrets are dropped from memory the moment it saves or closes, and never logged.
- **Test** asks the server: a database connects and counts its databases; an S3 key can only write, so the first backup is its test; Drive signs in and opens the folder, saying if it is in My Drive, not shared with the account, or read-only. **Remove** asks first, and the server refuses one a job still uses.
- Checked in the browser before sending (`validateDraft`): every field needed, a port 1–65535, an S3 bucket name (3–63 lowercase letters, digits, dots, hyphens), a region like `ap-south-1`, a Drive folder link or id, a service account key file. The server checks again.

API: `connections()`, `addConnection({ name, kind, details, secret })`, `editConnection(id, body)`, `removeConnection(id)`, `testConnection(id)`. The controller is `useBackupConnections({ api })`; the words, the form and its checks are `connectionsFormat.js`.

## What is open lives in the URL

`?service=xeplr-bi-api.service&tab=history&grep=timeout&level=warn&range=24h`, `?view=traffic&traffic=…`, or `?view=audit`, read and written with `@xeplr/ui-utils`' `useUrlParams`. A refresh, or a link sent to someone, opens the same service, log mode and filter. Opening a service or the audit log adds a history entry, so Back returns. Switching live and history, or typing a search, replaces it, so Back is not a keystroke undo.

## Look

Every class starts with `xeplr-monitor-`. The page is dark by default; `data-theme="light"` on `.xeplr-monitor`, or on an ancestor, switches it to light. Colours are CSS variables (`--xm-bg`, `--xm-panel`, `--xm-accent`, `--xm-good`, `--xm-bad`, …) on `.xeplr-monitor`, so a host can override them. The shared pieces' `--xeplr-*` tokens (text box, table) are set from these on `.xeplr-monitor`, so they follow the monitor's theme.

The monitor's defaults for plain `button`, `input` and `select` have zero specificity (`:where`), so the shared components' own classes always win over them.

The confirm and the snackbar are mounted on `<body>`, outside `.xeplr-monitor`, so they use their own dark defaults, or a host's `--xeplr-*` theme (`@xeplr/ui-account`) when one is loaded.

The page uses the full width. Below 760px the list sits above the selected service, and the tables scroll sideways inside their box.

## Development

```bash
npm install
npm test          # the pure rules
```

The page is checked in the real app: xeplr-monitor's `ui/` uses this package.
