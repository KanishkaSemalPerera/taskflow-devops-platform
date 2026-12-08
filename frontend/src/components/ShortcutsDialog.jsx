import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

const SHORTCUTS = [
  ['n', 'New task'],
  ['/', 'Search tasks'],
  ['?', 'Show this help'],
  ['Esc', 'Close dialog / clear search'],
]

export default function ShortcutsDialog({ open, onClose }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (dialog.showModal) dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="shortcuts-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // backdrop click
      }}
    >
      <div className="dialog__body">
        <div className="dialog__head">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" autoFocus>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <dl className="shortcuts">
          {SHORTCUTS.map(([key, label]) => (
            <div key={key} className="shortcuts__row">
              <dt>{label}</dt>
              <dd>
                <kbd>{key}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  )
}
