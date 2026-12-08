import { CloudOff, RotateCw } from 'lucide-react'

export default function DemoBanner({ onRetry }) {
  return (
    <div className="banner" role="note">
      <CloudOff className="banner__icon" size={20} aria-hidden="true" />
      <div className="banner__text">
        <strong>You're in demo mode.</strong> The API can't be reached right now, so tasks are saved in this
        browser. We'll reconnect automatically.
      </div>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
        <RotateCw size={14} aria-hidden="true" />
        Retry now
      </button>
    </div>
  )
}
