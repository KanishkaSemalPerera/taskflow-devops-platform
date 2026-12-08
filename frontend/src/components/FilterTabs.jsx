import clsx from 'clsx'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
]

export default function FilterTabs({ value, counts, onChange }) {
  return (
    <div className="segmented" role="group" aria-label="Filter tasks">
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          className={clsx('segmented__btn', value === f.id && 'is-active')}
          aria-pressed={value === f.id}
          onClick={() => onChange(f.id)}
        >
          {f.label}
          <span className="segmented__count">{counts[f.id]}</span>
        </button>
      ))}
    </div>
  )
}
