import clsx from 'clsx'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { MAX_TITLE } from '../lib/tasks.js'

export default function AddTaskForm({ inputRef, onAdd, disabled }) {
  const [title, setTitle] = useState('')
  const trimmed = title.trim()
  const nearLimit = title.length >= MAX_TITLE - 20

  const submit = async (e) => {
    e.preventDefault()
    if (!trimmed || disabled) return
    setTitle('')
    const ok = await onAdd(trimmed)
    if (!ok) setTitle((current) => current || trimmed) // give the text back if the add failed
  }

  return (
    <form className="card add-form" onSubmit={submit}>
      <label htmlFor="new-task" className="visually-hidden">
        New task
      </label>
      <div className="add-form__field">
        <Plus className="add-form__icon" size={20} aria-hidden="true" />
        <input
          id="new-task"
          ref={inputRef}
          className="add-form__input"
          type="text"
          placeholder="What needs to be done?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={MAX_TITLE}
          autoComplete="off"
          aria-describedby="new-task-count"
        />
        <span id="new-task-count" className={clsx('add-form__count', nearLimit && 'is-near')} aria-live="polite">
          <span className="visually-hidden">Characters used: </span>
          {title.length}/{MAX_TITLE}
        </span>
      </div>
      <button className="btn btn--primary" type="submit" disabled={!trimmed || disabled}>
        Add task
      </button>
    </form>
  )
}
