import clsx from 'clsx'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useEffect } from 'react'

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info }

export default function Toast({ toast, onDismiss }) {
  const { id, message, tone, duration, action } = toast
  const Icon = ICONS[tone] ?? Info

  useEffect(() => {
    const timer = setTimeout(() => onDismiss(id), duration)
    return () => clearTimeout(timer)
  }, [id, duration, onDismiss])

  return (
    <li className={clsx('toast', `toast--${tone}`)}>
      <Icon className="toast__icon" size={18} aria-hidden="true" />
      <span className="toast__msg">{message}</span>
      {action && (
        <button
          type="button"
          className="toast__action"
          onClick={() => {
            action.onClick()
            onDismiss(id)
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className="toast__close" onClick={() => onDismiss(id)} aria-label="Dismiss notification">
        <X size={14} aria-hidden="true" />
      </button>
      {action && <span className="toast__timer" style={{ animationDuration: `${duration}ms` }} aria-hidden="true" />}
    </li>
  )
}
