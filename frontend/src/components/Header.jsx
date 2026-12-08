import { Keyboard } from 'lucide-react'
import Logo from './Logo.jsx'
import StatusPill from './StatusPill.jsx'
import ThemeToggle from './ThemeToggle.jsx'

export default function Header({ mode, theme, onToggleTheme, onShowShortcuts }) {
  return (
    <header className="header">
      <div className="header__inner">
        <a className="brand" href="/" aria-label="TaskFlow home">
          <Logo />
          <span className="brand__name">TaskFlow</span>
        </a>
        <div className="header__actions">
          <span role="status" aria-live="polite">
            <StatusPill mode={mode} />
          </span>
          <button
            type="button"
            className="icon-btn hide-sm"
            onClick={onShowShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard size={18} aria-hidden="true" />
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  )
}
