import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api, latencyStore } from '../api/client.js'

export const POLL_MS = 15000
const MAX_PODS = 5

/**
 * Tracks whether the API is reachable: 'checking' | 'online' | 'demo'.
 * Probes /health on mount and every 15 s, fetches /api/info when online,
 * and remembers the last few distinct pod names that answered.
 */
export function useApiStatus(notify) {
  const [mode, setMode] = useState('checking')
  const [info, setInfo] = useState(null)
  const [pods, setPods] = useState([])
  const [refreshing, setRefreshing] = useState(false)
  const latency = useSyncExternalStore(latencyStore.subscribe, latencyStore.getSnapshot)
  const modeRef = useRef('checking')

  const changeMode = useCallback(
    (next) => {
      const prev = modeRef.current
      if (prev === next) return
      modeRef.current = next
      setMode(next)
      if (prev === 'online' && next === 'demo') {
        notify({ tone: 'error', message: 'Lost connection to the API — switched to demo mode.' })
      } else if (prev === 'demo' && next === 'online') {
        notify({ tone: 'success', message: 'Back online — connected to the API.' })
      }
    },
    [notify],
  )

  const fetchInfo = useCallback(async () => {
    try {
      const next = await api.info()
      setInfo(next)
      if (next?.pod) setPods((prev) => [next.pod, ...prev.filter((p) => p !== next.pod)].slice(0, MAX_PODS))
      return next
    } catch {
      return null
    }
  }, [])

  const probe = useCallback(async () => {
    let reachable = true
    try {
      await api.health()
    } catch {
      reachable = false
    }
    const wasOnline = modeRef.current === 'online'
    changeMode(reachable ? 'online' : 'demo')
    if (reachable && !wasOnline) await fetchInfo()
  }, [changeMode, fetchInfo])

  useEffect(() => {
    probe()
    const timer = setInterval(probe, POLL_MS)
    return () => clearInterval(timer)
  }, [probe])

  const refreshInfo = useCallback(async () => {
    setRefreshing(true)
    const next = await fetchInfo()
    if (!next) await probe()
    setRefreshing(false)
  }, [fetchInfo, probe])

  // Called when a task request fails because the API went away mid-session.
  const markUnreachable = useCallback(() => changeMode('demo'), [changeMode])

  return { mode, info, pods, latency, refreshing, refreshInfo, retry: probe, markUnreachable }
}
