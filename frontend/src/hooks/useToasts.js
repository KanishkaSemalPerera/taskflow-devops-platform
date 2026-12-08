import { useCallback, useState } from 'react'
import { newId } from '../lib/tasks.js'

const MAX_VISIBLE = 4

// toast: { id, message, tone: 'success' | 'error' | 'info', duration, action?: { label, onClick } }
export function useToasts() {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])

  const notify = useCallback((toast) => {
    const id = newId()
    const duration = toast.duration ?? (toast.tone === 'error' ? 6000 : 3500)
    setToasts((prev) => [...prev, { tone: 'info', ...toast, id, duration }].slice(-MAX_VISIBLE))
    return id
  }, [])

  return { toasts, notify, dismiss }
}
