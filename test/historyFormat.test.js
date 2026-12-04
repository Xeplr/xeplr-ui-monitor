// The history as charts (historyFormat.js): ranges, units, labels, what each
// chart draws, and every chart passed through @xeplr/ui-charts' own
// chartOptionsToOption — a key it cannot draw is a warning, and a warning
// here is a failure, so nothing on these charts is silently dropped.
import test from 'node:test'
import assert from 'node:assert'
import { createRequire } from 'node:module'
import {
  RANGES, rangeTimes, rangeKey, memoryUnit, timeLabel, memoryChart, cpuChart, requestsChart, timesChart, logChart,
  serverMemoryChart, serverCpuChart, highlights, trafficRows, timeline, oldLogsWarning
} from '../src/historyFormat.js'

const { chartOptionsToOption, echarts } = createRequire(import.meta.url)('@xeplr/ui-charts')

const MB = 1024 * 1024
const colors = { text: '#9aa2b1', line: '#2a2f3a', muted: '#6e7681', s1: '#3987e5', s2: '#d95926', bad: '#f85149', warn: '#d29922' }

// As GET /services/:unit/history answers.
const h = {
  stepSeconds: 60,
  samples: [
    { at: '2026-12-03T10:00:00.000Z', memoryMax: 100 * MB, memoryAvg: 100 * MB, spike: null, limit: 512 * MB, swap: 0, cpuMax: 5, cpuAvg: 5, tasks: 11, restarts: 2, down: 0 },
    { at: '2026-12-03T10:01:00.000Z', memoryMax: 120 * MB, memoryAvg: 120 * MB, spike: 400 * MB, limit: 512 * MB, swap: 0, cpuMax: 90, cpuAvg: 90, tasks: 11, restarts: 3, down: 1 }
  ],
  logs: [{ at: '2026-12-03T10:00:00.000Z', lines: 50, warnings: 2, errors: 1 }, { at: '2026-12-03T10:01:00.000Z', lines: 9, warnings: 0, errors: 4 }],
  hits: [{ at: '2026-12-03T10:00:00.000Z', hits: 42, failed: 2, refused: 3, avgMs: 20, maxMs: 90 }]
}

function drawable(co) {
  const out = chartOptionsToOption(co)
  assert.deepEqual(out.warnings, [], 'nothing on the chart is dropped')
  return out.option
}

test('ranges: four, an unknown key is the first, times for the API', () => {
  assert.deepEqual(RANGES.map((r) => r.key), ['1h', '24h', '7d', '30d'])
  assert.equal(rangeKey('7d'), '7d')
  assert.equal(rangeKey('2y'), '1h')
  const now = Date.parse('2026-12-03T12:00:00Z')
  assert.deepEqual(rangeTimes('24h', now), { from: '2026-12-02T12:00:00.000Z', to: '2026-12-03T12:00:00.000Z' })
  assert.equal(rangeTimes('nope', now).from, '2026-12-03T11:00:00.000Z')
})

test('memory in MB, or GB from 2 GB; a clock for a day, the date beyond', () => {
  assert.equal(memoryUnit(500 * MB).name, 'MB')
  assert.equal(memoryUnit(3 * 1024 * MB).name, 'GB')
  const at = new Date(2026, 11, 3, 9, 5).toISOString()
  assert.equal(timeLabel(at, 60), '09:05')
  assert.equal(timeLabel(at, 1800), '3 Dec 09:05')
})

test('memory: the highest each step, the spike as a dot, the limit dashed — one axis', () => {
  const co = memoryChart(h, colors)
  assert.equal(co.unit, 'MB')
  assert.deepEqual(co.data.map((r) => [r.memory, r.spike, r.limit]), [[100, null, 512], [120, 400, 512]])
  assert.deepEqual(co.axes.y.labels.map((l) => l.name), ['Memory', 'Spike between readings', 'Limit'])
  assert.equal(co.axes.y.labels[1].type, 'scatter')
  const option = drawable(co)
  assert.ok(!Array.isArray(option.yAxis) || option.yAxis.length === 1, 'one value axis, never two')
  // No limit, no spike: only the memory line, and no legend for one series.
  const plain = memoryChart({ stepSeconds: 60, samples: [{ at: h.samples[0].at, memoryMax: 10 * MB }] }, colors)
  assert.deepEqual(plain.axes.y.labels.map((l) => l.field), ['memory'])
  assert.equal(plain.legend.show, false)
})

test('CPU, requests, response time, the log — each its own chart, drawable', () => {
  const cpu = cpuChart(h, colors)
  assert.deepEqual(cpu.axes.y.labels.map((l) => l.name), ['CPU'], 'per minute: one value, no average beside it')
  assert.equal(cpuChart(Object.assign({}, h, { stepSeconds: 300 }), colors).axes.y.labels.length, 2)
  drawable(cpu)
  const req = requestsChart(h, colors)
  assert.deepEqual(req.data[0], { time: req.data[0].time, answered: 37, refused: 3, failed: 2 })
  assert.equal(req.chartType, 'stackedBar')
  drawable(req)
  assert.deepEqual(timesChart(h, colors).data[0].slowest, 90)
  drawable(timesChart(h, colors))
  assert.deepEqual(logChart(h, colors).data.map((r) => r.errors), [1, 4])
  drawable(logChart(h, colors))
  drawable(cpuChart({ stepSeconds: 60, samples: [] }, colors))
})

test('the server: memory used, cache and total; CPU', () => {
  const s = { stepSeconds: 300, samples: [{ at: h.samples[0].at, total: 8 * 1024 * MB, usedMax: 2 * 1024 * MB, usedAvg: 0, availableMin: 0, cache: 1024 * MB, swap: 0, cpuMax: 30, cpuAvg: 12, load: 0.5 }] }
  const mem = serverMemoryChart(s, colors)
  assert.equal(mem.unit, 'GB')
  assert.deepEqual([mem.data[0].used, mem.data[0].cache, mem.data[0].total], [2, 1, 8])
  drawable(mem)
  assert.deepEqual(serverCpuChart(s, colors).data[0].highest, 30)
  drawable(serverCpuChart(s, colors))
})

test('what happened, in words: the highest memory and CPU and when, restarts, down, errors, requests', () => {
  const list = highlights(h)
  const by = Object.fromEntries(list.map((x) => [x.label, x]))
  assert.equal(by['Most memory'].value, '400 MB', 'the spike counts')
  assert.ok(by['Most memory'].at)
  assert.equal(by['Most CPU'].value, '90%')
  assert.equal(by.Restarted.value, 'once')
  assert.equal(by['Not running'].value, '1 reading')
  assert.equal(by['Errors in its log'].value, '5')
  assert.equal(by.Requests.value, '42 · 2 failed')
  assert.deepEqual(highlights(null), [])
  const quiet = highlights({ samples: [], logs: [], hits: [] })
  assert.deepEqual(quiet, [{ label: 'Errors in its log', value: '0', at: null }])
})

test('one time axis for every chart of a section: a step one part lacks is empty, counts zero', () => {
  const x = { stepSeconds: 60, samples: [{ at: '2026-12-03T10:01:00.000Z', memoryMax: MB, cpuMax: 1 }], logs: [], hits: [{ at: '2026-12-03T10:00:00.000Z', hits: 3, failed: 0, refused: 3, avgMs: 4, maxMs: 9 }] }
  assert.deepEqual(timeline(x), ['2026-12-03T10:00:00.000Z', '2026-12-03T10:01:00.000Z'])
  assert.deepEqual(memoryChart(x, colors).data.map((r) => r.memory), [null, 1])
  assert.deepEqual(requestsChart(x, colors).data.map((r) => r.refused), [3, 0])
  assert.deepEqual(timesChart(x, colors).data.map((r) => r.slowest), [9, null])
  assert.deepEqual(logChart(x, colors).data.map((r) => r.errors), [0, 0])
  assert.equal(memoryChart(x, colors).marks.line.showSymbol, true, 'a short series shows its points')
  drawable(timesChart(x, colors))
})

test('the busiest addresses as rows', () => {
  const rows = trafficRows([{ unit: 'xeplr-bi-api.service', method: 'GET', path: '/reports/:id/rows', hits: 200, failed: 2, refused: 8, avgMs: 20, maxMs: 900 }])
  assert.deepEqual(rows[0], { id: 0, unit: 'xeplr-bi-api.service', service: 'xeplr-bi-api', method: 'GET', path: '/reports/:id/rows', hits: 200, failed: 2, refused: 8, errorShare: 5, avgMs: 20, maxMs: 900 })
  assert.deepEqual(trafficRows(null), [])
  assert.equal(trafficRows([{ unit: 'x', method: 'GET', path: '/', hits: 0, failed: 0, refused: 0, avgMs: null, maxMs: null }])[0].errorShare, 0)
})

test('an app writing only refused and failed requests is named; one answered request clears it', () => {
  const at = '2026-12-03T10:00:00.000Z'
  assert.equal(oldLogsWarning({ hits: [] }), null)
  assert.equal(oldLogsWarning(h), null)
  assert.match(oldLogsWarning({ hits: [{ at, hits: 20, failed: 1, refused: 19 }, { at: '2026-12-03T10:01:00.000Z', hits: 5, failed: 0, refused: 5 }] }), /@xeplr\/logs older than 1\.0\.8/)
  assert.equal(oldLogsWarning({ hits: [{ at, hits: 20, failed: 1, refused: 18 }] }), null)
})

// Drawn for real (ECharts on the server, SVG) at the width of one of three
// charts side by side: no two time labels overprint. A label is ~6 px a
// character at the 12 px axis font.
test('time labels never overprint in a narrow chart, whatever the number of points', () => {
  const start = Date.parse('2026-12-03T10:30:00Z')
  const many = (n, step) => Array.from({ length: n }, (_, i) => new Date(start + i * step * 1000).toISOString())
  const cases = [{ step: 60, n: 60 }, { step: 300, n: 288 }, { step: 1800, n: 48 }, { step: 3600, n: 24 * 7 }]
  cases.forEach(({ step, n }) => {
    const hh = { stepSeconds: step, samples: [], logs: [], hits: many(n, step).map((at) => ({ at, hits: 9, failed: 0, refused: 1, avgMs: 5, maxMs: 9 })) }
    const option = drawable(requestsChart(hh, colors))
    option.animation = false
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 380, height: 200 })
    chart.setOption(option)
    const svg = chart.renderToSVGString()
    chart.dispose()
    const labels = [...svg.matchAll(/<text[^>]*transform="translate\(([\d.]+) [\d.]+\)"[^>]*>([^<]*\d\d:\d\d)<\/text>/g)].map((m) => ({ x: Number(m[1]), text: m[2] }))
    assert.ok(labels.length >= 2, step + ' s steps: the axis has labels')
    for (let i = 1; i < labels.length; i++) {
      const room = (labels[i - 1].text.length + labels[i].text.length) / 2 * 6
      assert.ok(labels[i].x - labels[i - 1].x >= room, step + ' s steps: "' + labels[i - 1].text + '" and "' + labels[i].text + '" overprint')
    }
  })
})
