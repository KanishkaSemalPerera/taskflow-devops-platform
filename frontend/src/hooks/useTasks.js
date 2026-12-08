import { useCallback, useEffect, useRef, useState } from 'react'
import { api, isUnreachable } from '../api/client.js'
import { demoStore } from '../api/demoStore.js'
import { byCreatedDesc, newId } from '../lib/tasks.js'

export const UNDO_MS = 5000

const storeFor = (mode) => (mode === 'online' ? api : demoStore)

/**
 * Task list for the current mode with optimistic add / toggle / delete.
 * Deletes wait UNDO_MS before the request is sent so they can be undone.
 * A failed request rolls the change back and shows an error toast; if the
 * API turned out to be unreachable, onUnreachable() switches to demo mode.
 */
export function useTasks(mode, { notify, onUnreachable }) {
  // `mode` records which store these tasks came from; loading until it matches.
  const [state, setState] = useState({ mode: null, tasks: [] })
  const pendingDeletes = useRef(new Map()) // batchId -> { tasks, timer, commit }

  const loading = mode === 'checking' || state.mode !== mode

  // Only apply an update if the list still belongs to the mode the request was made in.
  const update = useCallback((forMode, fn) => {
    setState((s) => (s.mode === forMode ? { ...s, tasks: fn(s.tasks) } : s))
  }, [])

  const fail = useCallback(
    (err, forMode, what) => {
      if (forMode === 'online' && isUnreachable(err)) {
        notify({ tone: 'error', message: `Couldn't reach the API, so the task wasn't ${what}.` })
        onUnreachable()
      } else {
        notify({ tone: 'error', message: `Task not ${what}: ${err.message}` })
      }
    },
    [notify, onUnreachable],
  )

  useEffect(() => {
    if (mode === 'checking') return undefined
    let cancelled = false
    const hidden = new Set([...pendingDeletes.current.values()].flatMap((b) => b.tasks.map((t) => t.id)))
    storeFor(mode)
      .listTasks()
      .then(
        (tasks) => {
          if (!cancelled) setState({ mode, tasks: tasks.filter((t) => !hidden.has(t.id)) })
        },
        (err) => {
          if (cancelled) return
          if (mode === 'online' && isUnreachable(err)) {
            onUnreachable()
          } else {
            notify({ tone: 'error', message: `Couldn't load tasks: ${err.message}` })
            setState({ mode, tasks: [] })
          }
        },
      )
    return () => {
      cancelled = true
    }
  }, [mode, notify, onUnreachable])

  const addTask = useCallback(
    async (title) => {
      if (loading) return false
      const forMode = mode
      const key = `temp-${newId()}`
      const temp = { id: key, _key: key, title, done: false, createdAt: new Date().toISOString(), pending: true }
      update(forMode, (ts) => [temp, ...ts])
      try {
        const created = await storeFor(forMode).createTask(title)
        update(forMode, (ts) => ts.map((t) => (t.id === key ? { ...created, _key: key } : t)))
        notify({ tone: 'success', message: 'Task added' })
        return true
      } catch (err) {
        update(forMode, (ts) => ts.filter((t) => t.id !== key))
        fail(err, forMode, 'added')
        return false
      }
    },
    [loading, mode, update, notify, fail],
  )

  const toggleTask = useCallback(
    async (task) => {
      if (task.pending) return
      const forMode = mode
      const done = !task.done
      const set = (value) => update(forMode, (ts) => ts.map((t) => (t.id === task.id ? { ...t, done: value } : t)))
      set(done)
      try {
        await storeFor(forMode).updateTask(task.id, done)
      } catch (err) {
        set(!done)
        fail(err, forMode, 'updated')
      }
    },
    [mode, update, fail],
  )

  const undo = useCallback(
    (batchId, forMode) => {
      const batch = pendingDeletes.current.get(batchId)
      if (!batch || batch.committing) return
      clearTimeout(batch.timer)
      pendingDeletes.current.delete(batchId)
      update(forMode, (ts) => [...ts, ...batch.tasks].sort(byCreatedDesc))
    },
    [update],
  )

  const scheduleDelete = useCallback(
    (tasks, message) => {
      const targets = tasks.filter((t) => !t.pending)
      if (targets.length === 0) return
      const forMode = mode
      const store = storeFor(forMode)
      const ids = new Set(targets.map((t) => t.id))
      const batchId = newId()
      update(forMode, (ts) => ts.filter((t) => !ids.has(t.id)))

      const commit = async () => {
        if (batch.committing) return
        batch.committing = true
        clearTimeout(batch.timer)
        const results = await Promise.allSettled(targets.map((t) => store.deleteTask(t.id)))
        pendingDeletes.current.delete(batchId)
        const failed = targets.filter((_, i) => results[i].status === 'rejected')
        if (failed.length) {
          update(forMode, (ts) => [...ts, ...failed].sort(byCreatedDesc))
          fail(results.find((r) => r.status === 'rejected').reason, forMode, 'deleted')
        }
      }
      const batch = { tasks: targets, commit, timer: setTimeout(commit, UNDO_MS) }
      pendingDeletes.current.set(batchId, batch)

      notify({
        tone: 'info',
        message,
        duration: UNDO_MS,
        action: { label: 'Undo', onClick: () => undo(batchId, forMode) },
      })
    },
    [mode, update, notify, fail, undo],
  )

  const deleteTask = useCallback((task) => scheduleDelete([task], 'Task deleted'), [scheduleDelete])

  const clearCompleted = useCallback(() => {
    const done = state.tasks.filter((t) => t.done)
    scheduleDelete(done, `Cleared ${done.length} completed ${done.length === 1 ? 'task' : 'tasks'}`)
  }, [state.tasks, scheduleDelete])

  // Send any deletes still in their undo window when the page is closed or the app unmounts.
  useEffect(() => {
    const pending = pendingDeletes.current
    const flush = () => [...pending.values()].forEach((b) => b.commit())
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  return {
    tasks: loading ? [] : state.tasks,
    loading,
    addTask,
    toggleTask,
    deleteTask,
    clearCompleted,
  }
}
