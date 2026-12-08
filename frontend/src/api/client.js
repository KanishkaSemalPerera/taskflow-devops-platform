// Thin fetch wrapper for taskflow-api: timeout, JSON errors and latency measurement.
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/+$/, '')

const TIMEOUT_MS = 4000
const MAX_SAMPLES = 20

// --- Latency store (read with useSyncExternalStore) -------------------------------------------
let samples = []
const listeners = new Set()

function recordLatency(ms) {
  samples = [...samples, Math.round(ms)].slice(-MAX_SAMPLES)
  listeners.forEach((fn) => fn())
}

export const latencyStore = {
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  getSnapshot: () => samples,
  reset() {
    samples = []
    listeners.forEach((fn) => fn())
  },
}

// --- Requests -----------------------------------------------------------------------------------
async function request(path, { method = 'GET', body, keepalive = false } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const started = performance.now()
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      keepalive,
    })
  } catch (err) {
    throw new Error(err?.name === 'AbortError' ? 'Request timed out' : 'Network error', { cause: err })
  } finally {
    clearTimeout(timer)
  }
  // Any HTTP response (even an error) is a real round trip worth charting.
  recordLatency(performance.now() - started)

  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      message = (await res.json()).error || message
    } catch {
      // non-JSON error body
    }
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.status === 204 ? null : res.json()
}

// True when the API cannot be reached at all (network error / timeout / 5xx),
// as opposed to a normal client error such as 400 or 404.
export function isUnreachable(err) {
  return err?.status === undefined || err.status >= 500
}

export const api = {
  health: () => request('/health'),
  info: () => request('/api/info'),
  listTasks: () => request('/api/tasks'),
  createTask: (title) => request('/api/tasks', { method: 'POST', body: { title } }),
  updateTask: (id, done) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { done } }),
  // keepalive lets a pending (undo-window) delete still go out if the tab is closing.
  deleteTask: (id) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true }),
}
