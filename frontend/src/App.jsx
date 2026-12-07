import { useCallback, useEffect, useRef, useState } from 'react'
import { api, isUnreachable } from './api.js'
import { demoStore } from './demoStore.js'

const POLL_MS = 15000

function StatusBadge({ mode }) {
  const label = { checking: 'Checking API…', online: 'API online', demo: 'API offline' }[mode]
  return (
    <span className={`badge badge--${mode}`} role="status" aria-live="polite">
      <span className="badge__dot" aria-hidden="true" />
      {label}
    </span>
  )
}

function TaskItem({ task, busy, onToggle, onDelete }) {
  return (
    <li className={`task${task.done ? ' task--done' : ''}`}>
      <label className="task__label">
        <input
          type="checkbox"
          className="task__check"
          checked={task.done}
          disabled={busy}
          onChange={() => onToggle(task)}
        />
        <span className="task__title">{task.title}</span>
      </label>
      <time className="task__date" dateTime={task.createdAt}>
        {new Date(task.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
      </time>
      <button
        type="button"
        className="icon-btn"
        disabled={busy}
        onClick={() => onDelete(task)}
        aria-label={`Delete "${task.title}"`}
        title="Delete"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </li>
  )
}

// Load tasks (and API info) for a mode; falls back to demo mode if the API is unreachable.
async function loadData(mode) {
  if (mode === 'online') {
    try {
      const [tasks, info] = await Promise.all([api.listTasks(), api.info().catch(() => null)])
      return { mode, tasks, info }
    } catch (err) {
      if (!isUnreachable(err)) throw err
    }
  }
  return { mode: 'demo', tasks: await demoStore.listTasks(), info: null }
}

export default function App() {
  const [mode, setMode] = useState('checking') // checking | online | demo
  const [info, setInfo] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyIds, setBusyIds] = useState(() => new Set())
  const [error, setError] = useState('')
  const modeRef = useRef(mode)

  const applyMode = useCallback(async (requested) => {
    modeRef.current = requested
    setMode(requested)
    setLoading(true)
    try {
      const result = await loadData(requested)
      modeRef.current = result.mode
      setMode(result.mode)
      setTasks(result.tasks)
      setInfo(result.info)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Probe the API on load and periodically; switch modes when reachability changes.
  useEffect(() => {
    let cancelled = false
    const probe = async () => {
      let reachable = true
      try {
        await api.health()
      } catch {
        reachable = false
      }
      const next = reachable ? 'online' : 'demo'
      if (!cancelled && next !== modeRef.current) await applyMode(next)
    }
    probe()
    const timer = setInterval(probe, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [applyMode])

  const store = mode === 'online' ? api : demoStore

  // Run a mutation; if the API drops mid-session, fall back to demo mode.
  const run = async (fn) => {
    try {
      setError('')
      return await fn(store)
    } catch (err) {
      if (mode === 'online' && isUnreachable(err)) {
        setError('Lost connection to the API — switched to demo mode.')
        await applyMode('demo')
      } else {
        setError(err.message)
      }
      return undefined
    }
  }

  const setBusy = (id, on) =>
    setBusyIds((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const addTask = async (e) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    setAdding(true)
    const task = await run((s) => s.createTask(trimmed))
    if (task) {
      setTasks((prev) => [task, ...prev])
      setTitle('')
    }
    setAdding(false)
  }

  const toggleTask = async (task) => {
    setBusy(task.id, true)
    const updated = await run((s) => s.updateTask(task.id, !task.done))
    if (updated) setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)))
    setBusy(task.id, false)
  }

  const deleteTask = async (task) => {
    setBusy(task.id, true)
    const result = await run(async (s) => {
      await s.deleteTask(task.id)
      return true
    })
    if (result) setTasks((prev) => prev.filter((t) => t.id !== task.id))
    setBusy(task.id, false)
  }

  const remaining = tasks.filter((t) => !t.done).length

  return (
    <div className="app">
      <header className="header">
        <div className="header__brand">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <h1>TaskFlow</h1>
        </div>
        <StatusBadge mode={mode} />
      </header>

      <main className="main">
        {mode === 'demo' && (
          <div className="banner" role="note">
            <strong>Demo mode</strong> — the API is unreachable, so tasks are saved in this browser only.
          </div>
        )}

        <section className="card">
          <form className="add-form" onSubmit={addTask}>
            <label htmlFor="new-task" className="visually-hidden">
              New task
            </label>
            <input
              id="new-task"
              className="add-form__input"
              type="text"
              placeholder="What needs to be done?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              autoComplete="off"
              disabled={mode === 'checking'}
            />
            <button className="btn" type="submit" disabled={adding || !title.trim() || mode === 'checking'}>
              {adding ? 'Adding…' : 'Add task'}
            </button>
          </form>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          {loading ? (
            <p className="empty">Loading tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="empty">No tasks yet. Add your first one above.</p>
          ) : (
            <>
              <ul className="task-list">
                {tasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    busy={busyIds.has(task.id)}
                    onToggle={toggleTask}
                    onDelete={deleteTask}
                  />
                ))}
              </ul>
              <p className="summary">
                {remaining} of {tasks.length} remaining
              </p>
            </>
          )}
        </section>
      </main>

      <footer className="footer">
        {mode === 'online' && info ? (
          <>
            <span>
              Version <code>{info.version}</code>
            </span>
            <span>
              Pod <code>{info.pod}</code>
            </span>
          </>
        ) : (
          <span>{mode === 'demo' ? 'Demo mode · data stored locally' : 'Connecting…'}</span>
        )}
      </footer>
    </div>
  )
}
