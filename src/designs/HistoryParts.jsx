// THE HISTORY ON SCREEN — presentation only: the range picker, the charts
// (@xeplr/ui-charts XeplrChart, fed ChartOptions from historyFormat.js), what
// happened in the range in words, and the busiest addresses as a table.
// Everything arrives as props (a useServiceHistory / useServerHistory /
// useTraffic controller).
//
// Charts draw on a canvas, which cannot read CSS variables, so their colours
// are read once from the page's own --xm-* variables: dark and light both
// follow the theme the rest of the page wears.
import { useEffect, useRef, useState } from 'react'
import { XeplrChart } from '@xeplr/ui-charts'
import { XeplrTable } from '@xeplr/ui-table'
import { DropdownPage } from '@xeplr/ui-utils'
import { memoryChart, cpuChart, requestsChart, oldLogsWarning, timesChart, logChart, serverMemoryChart, serverCpuChart, highlights, trafficRows } from '../historyFormat.js'

const VARS = { text: '--xm-muted', line: '--xm-line', muted: '--xm-off', s1: '--xm-series-1', s2: '--xm-series-2', bad: '--xm-bad', warn: '--xm-busy' }

/** The page's chart colours, read from its CSS variables. → [ref, colors] */
function useColors() {
  const ref = useRef(null)
  const [colors, setColors] = useState({})
  useEffect(() => {
    if (!ref.current || typeof getComputedStyle !== 'function') return
    const css = getComputedStyle(ref.current)
    const out = {}
    Object.keys(VARS).forEach((k) => { const v = css.getPropertyValue(VARS[k]).trim(); if (v) out[k] = v })
    setColors(out)
  }, [])
  return [ref, colors]
}

/** 1 hour · 24 hours · 7 days · 30 days. */
export function RangePicker({ h }) {
  return (
    <div className="xeplr-monitor-tabs xeplr-monitor-ranges" role="tablist" aria-label="Time range">
      {h.ranges.map((r) => <button key={r.key} type="button" role="tab" aria-selected={h.range === r.key} onClick={() => h.setRange(r.key)}>{r.label}</button>)}
    </div>
  )
}

function Chart({ title, note, options, height = 200 }) {
  const empty = !options.data.length
  return (
    <figure className="xeplr-monitor-chart">
      <figcaption><b>{title}</b>{note ? <span className="xeplr-monitor-muted"> · {note}</span> : null}</figcaption>
      {empty ? <p className="xeplr-monitor-muted xeplr-monitor-chart-empty">Nothing recorded in this range yet.</p> : <XeplrChart chartOptions={options} height={height} />}
    </figure>
  )
}

/** A chart with nothing to draw says so in words, rather than an empty axis. */
function Quiet({ title, text }) {
  return (
    <figure className="xeplr-monitor-chart">
      <figcaption><b>{title}</b></figcaption>
      <p className="xeplr-monitor-muted xeplr-monitor-chart-empty">{text}</p>
    </figure>
  )
}

function Highlights({ list }) {
  if (!list.length) return null
  return (
    <dl className="xeplr-monitor-facts xeplr-monitor-highlights">
      {list.map((x) => <div key={x.label} className="xeplr-monitor-fact"><dt>{x.label}</dt><dd>{x.value}{x.at ? <span className="xeplr-monitor-muted"> at {x.at}</span> : null}</dd></div>)}
    </dl>
  )
}

function Head({ h, title }) {
  return (
    <div className="xeplr-monitor-head">
      <b className="xeplr-monitor-grow">{title}</b>
      {h.loading ? <span className="xeplr-monitor-muted">Reading…</span> : null}
      <RangePicker h={h} />
    </div>
  )
}

/** One service over time: what happened, memory with its spikes, CPU, requests, response times, its log's warnings and errors. */
export function ServiceHistory({ h }) {
  const [ref, colors] = useColors()
  const d = h.data
  return (
    <section id="xeplr-monitor-history" className="xeplr-monitor-card" ref={ref}>
      <Head h={h} title="History" />
      {h.error ? <p className="xeplr-monitor-bad">{h.error}</p> : null}
      {!d ? <p className="xeplr-monitor-muted">{h.loading ? 'Reading…' : ''}</p> : (
        <>
          <Highlights list={highlights(d)} />
          <div className="xeplr-monitor-charts">
            <Chart title="Memory" note={'the highest each ' + stepWord(d.stepSeconds) + '; a dot where it went higher between readings'} options={memoryChart(d, colors)} />
            <Chart title="CPU" note="100% is one core" options={cpuChart(d, colors)} />
            {d.hits.length ? <Chart title="Requests" note={'per ' + stepWord(d.stepSeconds)} options={requestsChart(d, colors)} /> : null}
            {d.hits.length ? <Chart title="Response time" options={timesChart(d, colors)} /> : null}
            {d.logs.some((x) => x.warnings || x.errors)
              ? <Chart title="Warnings and errors in its log" note={'per ' + stepWord(d.stepSeconds)} options={logChart(d, colors)} />
              : <Quiet title="Warnings and errors in its log" text="None in this range." />}
          </div>
          {oldLogsWarning(d) ? <p className="xeplr-monitor-warning" role="note">{oldLogsWarning(d)}</p> : null}
          {!d.hits.length ? <p className="xeplr-monitor-muted xeplr-monitor-small">No requests in its log in this range. Requests are counted from lines like "← GET /orders 200 12ms", which every xeplr app writes.</p> : null}
        </>
      )}
    </section>
  )
}

/** The server over time: memory and CPU. */
export function ServerHistory({ h }) {
  const [ref, colors] = useColors()
  const d = h.data
  return (
    <section id="xeplr-monitor-server-history" className="xeplr-monitor-card" ref={ref}>
      <Head h={h} title="Over time" />
      {h.error ? <p className="xeplr-monitor-bad">{h.error}</p> : null}
      {d ? (
        <div className="xeplr-monitor-charts">
          <Chart title="Memory" note={'the highest each ' + stepWord(d.stepSeconds)} options={serverMemoryChart(d, colors)} />
          <Chart title="CPU" note="all cores together" options={serverCpuChart(d, colors)} />
        </div>
      ) : null}
    </section>
  )
}

function stepWord(seconds) {
  if (seconds <= 60) return 'minute'
  if (seconds < 3600) return (seconds / 60) + ' minutes'
  return (seconds / 3600) + (seconds === 3600 ? ' hour' : ' hours')
}

const TRAFFIC_COLUMNS = [
  { accessor: 'service', header: 'Service' },
  { accessor: 'method', header: 'Method' },
  { accessor: 'path', header: 'Address', cell: (x) => <code title={x.row.original.path}>{x.row.original.path}</code> },
  { accessor: 'hits', header: 'Requests', cell: (x) => x.row.original.hits.toLocaleString() },
  { accessor: 'failed', header: 'Failed (5xx)' },
  { accessor: 'refused', header: 'Refused (4xx)' },
  { accessor: 'errorShare', header: 'Not answered', cell: (x) => x.row.original.errorShare + '%' },
  { accessor: 'avgMs', header: 'Average', cell: (x) => (x.row.original.avgMs === null ? '—' : x.row.original.avgMs + ' ms') },
  { accessor: 'maxMs', header: 'Slowest', cell: (x) => (x.row.original.maxMs === null ? '—' : x.row.original.maxMs + ' ms') }
]

/** The busiest addresses over the range, for one service or all: requests, failures, times. */
export function TrafficView({ t, services }) {
  const options = [{ value: '', label: 'Every service' }].concat((services || []).map((s) => ({ value: s.unit, label: s.label })))
  const rows = trafficRows(t.data && t.data.addresses)
  return (
    <div className="xeplr-monitor-body is-one">
      <section id="xeplr-monitor-traffic" className="xeplr-monitor-card">
        <div className="xeplr-monitor-head">
          <div className="xeplr-monitor-grow">
            <h1 className="xeplr-monitor-h1">Requests</h1>
            <span className="xeplr-monitor-muted">What each service's log says it was asked, busiest first. Ids in an address show as :id.</span>
          </div>
          <div className="xeplr-monitor-level"><DropdownPage options={options} value={t.unit} searchable={false} onChange={(v) => t.setUnit(v || '')} /></div>
          <RangePicker h={t} />
        </div>
        {t.error ? <p className="xeplr-monitor-bad">{t.error}</p> : null}
        {!t.data ? <p className="xeplr-monitor-muted">{t.loading ? 'Reading…' : ''}</p> : (
          <div className="xeplr-monitor-tablebox">
            {rows.length ? (
              <XeplrTable
                data={rows}
                schema={{ 0: { key: 'traffic', columns: TRAFFIC_COLUMNS } }}
                pageSize={50}
                rowClassName={(r) => (r.failed ? 'xeplr-monitor-row-bad' : '')}
              />
            ) : <p className="xeplr-monitor-muted">No requests in this range. They are counted from lines like "← GET /orders 200 12ms" in a service's log, which every xeplr app writes.</p>}
          </div>
        )}
      </section>
    </div>
  )
}
