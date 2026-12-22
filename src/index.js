// @xeplr/ui-monitor — the Monitor page of a xeplr app (xeplr-monitor): see the
// server's services and how each is doing, start / stop / restart / kill them,
// read their logs live — and the Server page: the machine's memory in GB, CPU,
// disks and uptime — and the Backup connections page: the database servers
// and S3 bucket the backup jobs use. Sign-in is the app's (@xeplr/ui-account). Model,
// controllers, designs and the ready-made pages, each usable on its own.
export { createMonitorApi, query } from './monitorApi.js'
export { stateOf, resultText, bytes, ago, clock, keeps, appended, needsConfirm, confirmText, percent, memoryText, processState, concerns, threadKind, durationText, busyWith, LONG_REQUEST_MS, spanTimes, LEVELS } from './monitorFormat.js'
export { gb, share, uptimeText, memoryParts, diskState, serverConcerns } from './serverFormat.js'
export { useMonitorSettings } from './useMonitorSettings.js'
export { useServerStats } from './useServerStats.js'
export { useMonitorServices } from './useMonitorServices.js'
export { useServiceLogs } from './useServiceLogs.js'
export { useServiceDoing } from './useServiceDoing.js'
export { useBackupConnections } from './useBackupConnections.js'
export { useServiceHistory, useServerHistory, useTraffic } from './useHistory.js'
export { RANGES, DEFAULT_RANGE, rangeTimes, rangeKey, timeline, memoryUnit, timeLabel, memoryChart, cpuChart, requestsChart, oldLogsWarning, timesChart, logChart, serverMemoryChart, serverCpuChart, highlights, trafficRows } from './historyFormat.js'
export { RangePicker, ServiceHistory, ServerHistory, TrafficView } from './designs/HistoryParts.jsx'
export { KINDS, S3_ROOT, DEFAULT_REGION, isDatabase, kindLabel, whereText, whoText, blankDraft, draftOf, withKind, validateDraft, bodyOf } from './connectionsFormat.js'
export { SCREEN_RULES, SERVER_RULES, CONNECTION_RULES } from './validateDesign.js'
export { MonitorScreen } from './designs/MonitorScreen.jsx'
export { ServerScreen } from './designs/ServerScreen.jsx'
export { ConnectionsScreen } from './designs/ConnectionsScreen.jsx'
export { MonitorPage, ServerPage, ConnectionsPage } from './pages.jsx'
