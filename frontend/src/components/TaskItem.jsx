import clsx from 'clsx'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { relativeTime } from '../lib/tasks.js'

const EXIT_MS = 180

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export default function TaskItem({ task, now, onToggle, onDelete }) {
  const [leaving, setLeaving] = useState(false)
  const checkId = `task-${task._key ?? task.id}`

  const remove = () => {
    if (leaving) return
    setLeaving(true)
    setTimeout(() => onDelete(task), reducedMotion() ? 0 : EXIT_MS)
  }

  return (
    <li className={clsx('task', task.done && 'is-done', task.pending && 'is-pending', leaving && 'is-leaving')}>
      <input
        id={checkId}
        type="checkbox"
        className="checkbox"
        checked={task.done}
        disabled={task.pending || leaving}
        onChange={() => onToggle(task)}
      />
      <label htmlFor={checkId} className="task__title">
        {task.title}
      </label>
      <time className="task__time" dateTime={task.createdAt} title={new Date(task.createdAt).toLocaleString()}>
        {task.pending ? 'saving…' : relativeTime(task.createdAt, now)}
      </time>
      <button
        type="button"
        className="icon-btn icon-btn--danger task__delete"
        onClick={remove}
        disabled={task.pending || leaving}
        aria-label={`Delete "${task.title}"`}
        title="Delete"
      >
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </li>
  )
}
