export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/+$/, '')

const TIMEOUT_MS = 4000

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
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
  return err.status === undefined || err.status >= 500
}

export const api = {
  health: () => request('/health'),
  info: () => request('/api/info'),
  listTasks: () => request('/api/tasks'),
  createTask: (title) => request('/api/tasks', { method: 'POST', body: { title } }),
  updateTask: (id, done) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { done } }),
  deleteTask: (id) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
