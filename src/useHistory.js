// THE HISTORY BEHIND THE CHARTS — the controllers: one service's history,
// the server's, and the busiest addresses, each for the range picked (in the
// URL: ?range=1h|24h|7d|30d, replaced, not pushed). Read again every minute
// while the tab is visible — the monitor records a reading each minute. A
// read that is no longer wanted (another service, another range, the page
// left) is aborted, and the server then cancels its query in Postgres. No JSX.
//
//   useServiceHistory({ api, unit })    → { range, setRange, ranges, data, loading, error, reload }
//   useServerHistory({ api })           → the same, for the server
//   useTraffic({ api, enabled })        → the same + { unit, setUnit } (?traffic=<unit>, blank: every service)
import { useCallback, useEffect, useRef, useState } from 'react'
import { useUrlParams } from '@xeplr/ui-utils/src/url/useUrlState.js'
import { RANGES, rangeKey, rangeTimes } from './historyFormat.js'

const REFRESH_MS = 60000

/** Load `read(times, signal)` for the URL's range while `enabled`; again each minute; abort what is not wanted. */
function useRanged(read, enabled, key) {
  const url = useUrlParams()
  const range = rangeKey(url.get('range'))
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const live = useRef(null)
  const setUrl = url.set
  const setRange = useCallback((r) => setUrl({ range: r === RANGES[0].key ? null : r }, { replace: true }), [setUrl])

  const load = useCallback(() => {
    if (!enabled) return
    if (live.current) live.current.abort()
    const ac = new AbortController()
    live.current = ac
    setLoading(true)
    read(rangeTimes(range), ac.signal)
      .then((d) => { if (!ac.signal.aborted) { setData(d); setError(null) } })
      .catch((e) => { if (!ac.signal.aborted) setError(e.message) })
      .finally(() => { if (!ac.signal.aborted) setLoading(false) })
  }, [enabled, read, range])

  useEffect(() => {
    setData(null)
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, REFRESH_MS)
    return () => { clearInterval(t); if (live.current) live.current.abort() }
  }, [load, key])

  return { range, setRange, ranges: RANGES, data, loading, error, reload: load }
}

export function useServiceHistory({ api, unit }) {
  const read = useCallback((t, signal) => api.history(unit, t, signal), [api, unit])
  return useRanged(read, Boolean(unit), unit)
}

export function useServerHistory({ api, enabled = true }) {
  const read = useCallback((t, signal) => api.serverHistory(t, signal), [api])
  return useRanged(read, enabled, 'server')
}

export function useTraffic({ api, enabled = true }) {
  const url = useUrlParams()
  const unit = url.get('traffic') || ''
  const setUrl = url.set
  const setUnit = useCallback((u) => setUrl({ traffic: u || null }, { replace: true }), [setUrl])
  const read = useCallback((t, signal) => api.traffic(Object.assign({ unit: unit || undefined, limit: 300 }, t), signal), [api, unit])
  return Object.assign(useRanged(read, enabled, unit), { unit, setUnit })
}
