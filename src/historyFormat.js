// THE HISTORY, AS CHARTS — the model: what the monitor recorded each minute
// (xeplr-monitor's lib/stats.js) turned into @xeplr/ui-charts ChartOptions,
// and the few words that say what happened in the range. No React.
//
// One value axis per chart, always: memory, CPU, requests, response times
// and log lines each get their own chart rather than sharing one with two
// scales. Colours come in from the design (`colors`, read from the page's
// own --xm-* variables), so the charts follow dark and light like the rest.
//
//   RANGES                       the ranges a person picks: 1 hour … 30 days
//   timeline(h)                  every step in the history: the time axis a section's charts share
//   rangeTimes(key, now)         → { from, to } (ISO) for the API
//   memoryChart(h, colors)       memory per step (the highest), spikes between readings, the limit
//   cpuChart(h, colors)          CPU per step: the highest and the average
//   requestsChart(h, colors)     requests per step: answered, refused (4xx), failed (5xx)
//   timesChart(h, colors)        response time per step: average and slowest
//   logChart(h, colors)          warnings and errors per step
//   serverMemoryChart(h, colors) the server's memory used, cache, and total
//   serverCpuChart(h, colors)    the server's CPU
//   highlights(h)                → [{ label, value, at }]: the highest memory and CPU and when, restarts, errors, requests
//   trafficRows(addresses)       → table rows for the busiest addresses

export const RANGES = [
  { key: '1h', label: '1 hour', ms: 3600e3 },
  { key: '24h', label: '24 hours', ms: 24 * 3600e3 },
  { key: '7d', label: '7 days', ms: 7 * 24 * 3600e3 },
  { key: '30d', label: '30 days', ms: 30 * 24 * 3600e3 }
]
export const DEFAULT_RANGE = '1h'

/** A range key → the times the API takes. An unknown key is the default. */
export function rangeTimes(key, now = Date.now()) {
  const r = RANGES.find((x) => x.key === key) || RANGES[0]
  return { from: new Date(now - r.ms).toISOString(), to: new Date(now).toISOString() }
}

export function rangeKey(key) { return RANGES.some((x) => x.key === key) ? key : DEFAULT_RANGE }

const MB = 1024 * 1024
const GB = 1024 * MB

/** The unit memory is drawn in: GB from 2 GB up, else MB. */
export function memoryUnit(maxBytes) {
  return maxBytes >= 2 * GB ? { div: GB, name: 'GB', digits: 2 } : { div: MB, name: 'MB', digits: 0 }
}

function scaled(v, unit) {
  if (v === null || v === undefined) return null
  const f = Math.pow(10, unit.digits)
  return Math.round((v / unit.div) * f) / f
}

const pad = (n) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A point's time on the axis: the clock for a day or less, with the date beyond. */
export function timeLabel(at, stepSeconds) {
  const d = new Date(at)
  const clock = pad(d.getHours()) + ':' + pad(d.getMinutes())
  return stepSeconds >= 1800 ? d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + clock : clock
}

/**
 * Every step any part of the history has, in order — the one time axis all
 * of a section's charts share, so 12:50 is in the same place on each.
 */
export function timeline(h) {
  const seen = new Set()
  ;['samples', 'logs', 'hits'].forEach((k) => ((h && h[k]) || []).forEach((x) => seen.add(x.at)))
  return Array.from(seen).sort()
}

/** The rows of one part by step, along the shared time axis: `fill(row|undefined)` makes each row. */
function along(h, part, fill) {
  const by = new Map(((h && h[part]) || []).map((x) => [x.at, x]))
  return timeline(h).map((at) => Object.assign({ time: timeLabel(at, h.stepSeconds) }, fill(by.get(at))))
}

/**
 * The look every chart shares: thin lines without markers, recessive grid
 * and axes in the page's muted ink, a legend at the top when there are two
 * or more series, one value axis.
 */
function base({ rows, series, chartType = 'line', colors = {}, unit = '', min }) {
  const c = Object.assign({ text: '#9aa2b1', line: '#2a2f3a' }, colors)
  return {
    chartType,
    data: rows,
    axes: {
      // No fixed label interval: ECharts spaces the time labels by the chart's
      // WIDTH, so three charts side by side never overprint them (one counted
      // from the points did: '3 Dec 1630Dec 19…').
      x: { labels: ['time'], line: { color: c.line }, grid: { show: false }, ticks: { color: c.text } },
      y: {
        labels: series,
        line: { show: false },
        grid: { show: true, color: c.line },
        ticks: { color: c.text, formatter: unit ? (v) => v + ' ' + unit : undefined },
        scale: min === undefined ? undefined : false
      }
    },
    legend: { show: series.length > 1, positioning: { position: 'top-left' }, font: { color: c.text, size: '12px' } },
    tooltip: { show: true },
    // Markers only on a short series: one or two points without them draw nothing.
    marks: { line: { width: '2px', showSymbol: rows.length <= 30, symbolSize: 6 }, scatter: { symbolSize: 8 } },
    chartArea: { margin: { top: series.length > 1 ? '34px' : '12px', right: '12px', bottom: '8px', left: '8px' } }
  }
}

/** One service's memory: the highest in each step, a dot where it spiked between readings, its limit dashed. */
export function memoryChart(h, colors = {}) {
  const samples = (h && h.samples) || []
  const most = Math.max(0, ...samples.map((s) => Math.max(s.memoryMax || 0, s.spike || 0, s.limit || 0)))
  const unit = memoryUnit(most)
  const hasLimit = samples.some((s) => s.limit)
  const hasSpike = samples.some((s) => s.spike)
  const rows = along(h, 'samples', (s) => ({ memory: s ? scaled(s.memoryMax, unit) : null, spike: s ? scaled(s.spike, unit) : null, limit: s ? scaled(s.limit, unit) : null }))
  const series = [{ field: 'memory', name: 'Memory', color: colors.s1 }]
  if (hasSpike) series.push({ field: 'spike', name: 'Spike between readings', type: 'scatter', color: colors.s2 })
  if (hasLimit) series.push({ field: 'limit', name: 'Limit', color: colors.muted, line: { style: 'dashed', width: '1px' } })
  return Object.assign(base({ rows, series, colors, unit: unit.name, min: 0 }), { unit: unit.name })
}

/** One service's CPU: the highest in each step and the average (100% = one core). */
export function cpuChart(h, colors = {}) {
  const samples = (h && h.samples) || []
  const rows = along(h, 'samples', (s) => ({ highest: s ? s.cpuMax : null, average: s ? s.cpuAvg : null }))
  const series = h && h.stepSeconds > 60
    ? [{ field: 'highest', name: 'Highest', color: colors.s1 }, { field: 'average', name: 'Average', color: colors.s2 }]
    : [{ field: 'highest', name: 'CPU', color: colors.s1 }]
  return base({ rows, series, colors, unit: '%', min: 0 })
}

/** Requests in each step, stacked: answered, refused (4xx), failed (5xx). */
export function requestsChart(h, colors = {}) {
  const rows = along(h, 'hits', (x) => (x ? { answered: x.hits - x.failed - x.refused, refused: x.refused, failed: x.failed } : { answered: 0, refused: 0, failed: 0 }))
  return base({
    rows,
    chartType: 'stackedBar',
    colors,
    series: [
      { field: 'answered', name: 'Answered', color: colors.s1 },
      { field: 'refused', name: 'Refused (4xx)', color: colors.warn },
      { field: 'failed', name: 'Failed (5xx)', color: colors.bad }
    ]
  })
}

/**
 * Requests were counted, and not one was answered: what an app writes when
 * its @xeplr/logs is older than 1.0.8 — in production those wrote only their
 * refused and failed requests to the log, so the answered ones never reach
 * the count and the chart reads as if everything were refused. → words, or null.
 */
export function oldLogsWarning(h) {
  const all = ((h && h.hits) || []).reduce((t, x) => ({ hits: t.hits + x.hits, notAnswered: t.notAnswered + x.failed + x.refused }), { hits: 0, notAnswered: 0 })
  if (!all.hits || all.notAnswered < all.hits) return null
  return 'Not one answered request in this range, only refused and failed ones. An app on @xeplr/logs older than 1.0.8 writes only those to its log, so its answered requests are not counted here. Update its @xeplr/logs to 1.0.8 or later.'
}

/** Response time in each step: the average and the slowest, in ms. */
export function timesChart(h, colors = {}) {
  const rows = along(h, 'hits', (x) => ({ average: x ? x.avgMs : null, slowest: x ? x.maxMs : null }))
  return base({ rows, colors, unit: 'ms', min: 0, series: [{ field: 'average', name: 'Average', color: colors.s1 }, { field: 'slowest', name: 'Slowest', color: colors.s2 }] })
}

/** Warnings and errors its log wrote in each step. */
export function logChart(h, colors = {}) {
  const rows = along(h, 'logs', (x) => ({ warnings: x ? x.warnings : 0, errors: x ? x.errors : 0 }))
  return base({ rows, chartType: 'stackedBar', colors, series: [{ field: 'warnings', name: 'Warnings', color: colors.warn }, { field: 'errors', name: 'Errors', color: colors.bad }] })
}

/** The server's memory: used (the highest in each step), cache, and all there is, dashed. */
export function serverMemoryChart(h, colors = {}) {
  const samples = (h && h.samples) || []
  const unit = memoryUnit(Math.max(0, ...samples.map((s) => s.total || 0)))
  const rows = along(h, 'samples', (s) => ({ used: s ? scaled(s.usedMax, unit) : null, cache: s ? scaled(s.cache, unit) : null, total: s ? scaled(s.total, unit) : null }))
  return Object.assign(base({
    rows, colors, unit: unit.name, min: 0,
    series: [
      { field: 'used', name: 'Used', color: colors.s1 },
      { field: 'cache', name: 'Cache & buffers', color: colors.s2 },
      { field: 'total', name: 'Total', color: colors.muted, line: { style: 'dashed', width: '1px' } }
    ]
  }), { unit: unit.name })
}

/** The server's CPU, all cores together: the highest in each step and the average. */
export function serverCpuChart(h, colors = {}) {
  return cpuChart({ samples: ((h && h.samples) || []).map((s) => ({ at: s.at, cpuMax: s.cpuMax, cpuAvg: s.cpuAvg })), stepSeconds: h && h.stepSeconds }, colors)
}

function when(at) {
  const d = new Date(at)
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function highest(list, pick) {
  let best = null
  list.forEach((x) => { const v = pick(x); if (v !== null && v !== undefined && (!best || v > best.v)) best = { v, at: x.at } })
  return best
}

/** Bytes as people read them. */
function size(b) { return b >= GB ? (b / GB).toFixed(2) + ' GB' : Math.round(b / MB) + ' MB' }

/**
 * What happened in the range, in words: when memory and CPU were highest,
 * how often it restarted or was down, how many errors and requests.
 */
export function highlights(h) {
  if (!h) return []
  const samples = h.samples || []
  const out = []
  const mem = highest(samples, (s) => Math.max(s.memoryMax || 0, s.spike || 0) || null)
  if (mem) out.push({ label: 'Most memory', value: size(mem.v), at: when(mem.at) })
  const cpu = highest(samples, (s) => s.cpuMax)
  if (cpu) out.push({ label: 'Most CPU', value: cpu.v + '%', at: when(cpu.at) })
  const restarts = samples.filter((s) => s.restarts !== null && s.restarts !== undefined)
  if (restarts.length) {
    const n = Math.max(0, restarts[restarts.length - 1].restarts - restarts[0].restarts)
    out.push({ label: 'Restarted', value: n === 1 ? 'once' : n + ' times', at: null })
  }
  const down = samples.reduce((a, s) => a + (s.down || 0), 0)
  if (down) out.push({ label: 'Not running', value: down + ' reading' + (down === 1 ? '' : 's'), at: null })
  const logs = h.logs || []
  const errors = logs.reduce((a, x) => a + x.errors, 0)
  out.push({ label: 'Errors in its log', value: String(errors), at: errors ? when(highest(logs, (x) => x.errors).at) : null })
  const hits = h.hits || []
  if (hits.length) {
    const all = hits.reduce((a, x) => a + x.hits, 0)
    const failed = hits.reduce((a, x) => a + x.failed, 0)
    out.push({ label: 'Requests', value: all.toLocaleString() + (failed ? ' · ' + failed + ' failed' : ''), at: null })
  }
  return out
}

/** The busiest addresses as table rows: share failed and refused, times in ms. */
export function trafficRows(addresses) {
  return (addresses || []).map((a, i) => ({
    id: i,
    unit: a.unit,
    service: String(a.unit || '').replace(/\.service$/, ''),
    method: a.method,
    path: a.path,
    hits: a.hits,
    failed: a.failed,
    refused: a.refused,
    errorShare: a.hits ? Math.round(((a.failed + a.refused) / a.hits) * 1000) / 10 : 0,
    avgMs: a.avgMs,
    maxMs: a.maxMs
  }))
}
