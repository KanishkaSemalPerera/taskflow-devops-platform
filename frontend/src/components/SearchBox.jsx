import { Search, X } from 'lucide-react'

export default function SearchBox({ inputRef, value, onChange }) {
  return (
    <div className="search">
      <Search className="search__icon" size={16} aria-hidden="true" />
      <label htmlFor="task-search" className="visually-hidden">
        Search tasks
      </label>
      <input
        id="task-search"
        ref={inputRef}
        className="search__input"
        type="search"
        placeholder="Search tasks"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onChange('')
            e.currentTarget.blur()
          }
        }}
        autoComplete="off"
      />
      {value ? (
        <button type="button" className="search__clear" onClick={() => onChange('')} aria-label="Clear search">
          <X size={14} aria-hidden="true" />
        </button>
      ) : (
        <kbd className="search__kbd" aria-hidden="true">
          /
        </kbd>
      )}
    </div>
  )
}
