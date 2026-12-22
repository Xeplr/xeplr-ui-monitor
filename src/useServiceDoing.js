import { useEffect, useState } from 'react'

// WHAT THE OPEN SERVICE IS DOING — its busiest threads and the requests it is
// still running (GET /services/:unit/doing), read every POLL_MS while the page
// is visible. CPU per thread needs two readings, so the first answer may show
// none; the next one does. A read still out when the service changes or the
// page closes is abandoned (AbortController), never applied to the wrong one.
const POLL_MS = 5000

/** → { doing } — null until the first answer, or while no running service is open. */
export function useServiceDoing({ api, unit, active }) {
  const [doing, setDoing] = useState(null)
  useEffect(() => {
    setDoing(null)
    if (!unit || !active) return undefined
    let ctl = null
    let gone = false
    const read = () => {
      if (document.hidden || ctl) return
      ctl = new AbortController()
      api.doing(unit, ctl.signal)
        .then((d) => { if (!gone) setDoing(d) })
        .catch(() => { /* the next read tries again; the page already shows the service's state */ })
        .finally(() => { ctl = null })
    }
    read()
    const t = setInterval(read, POLL_MS)
    return () => { gone = true; clearInterval(t); if (ctl) ctl.abort() }
  }, [api, unit, active])
  return { doing }
}
