export const MAX_TITLE = 120

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export const byCreatedDesc = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt))

export function filterTasks(tasks, filter, query) {
  const q = query.trim().toLowerCase()
  return tasks.filter((t) => {
    if (filter === 'active' && t.done) return false
    if (filter === 'completed' && !t.done) return false
    return !q || t.title.toLowerCase().includes(q)
  })
}

const MIN = 60 * 1000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

export function relativeTime(iso, now) {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const diff = Math.max(0, now - then)
  if (diff < 45 * 1000) return 'just now'
  if (diff < HOUR) return `${Math.max(1, Math.round(diff / MIN))} min ago`
  if (diff < DAY) return `${Math.round(diff / HOUR)} h ago`
  if (diff < 2 * DAY) return 'yesterday'
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} days ago`
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// Commit SHAs are shown short; anything else (e.g. "1.0.0", "dev") as-is.
export function shortVersion(version) {
  if (!version) return ''
  return /^[0-9a-f]{8,40}$/i.test(version) ? version.slice(0, 7) : version
}
