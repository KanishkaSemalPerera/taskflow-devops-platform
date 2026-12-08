import clsx from 'clsx'

const LABELS = { checking: 'Checking', online: 'Online', demo: 'Demo' }

export default function StatusPill({ mode, className }) {
  return (
    <span className={clsx('pill', `pill--${mode}`, className)}>
      <span className="pill__dot" aria-hidden="true" />
      <span className="visually-hidden">API status: </span>
      {LABELS[mode]}
    </span>
  )
}
