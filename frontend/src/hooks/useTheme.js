import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

export const THEME_KEY = 'taskflow.theme'
const QUERY = '(prefers-color-scheme: dark)'

function readStored() {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

function subscribeSystem(cb) {
  const mq = window.matchMedia?.(QUERY)
  mq?.addEventListener?.('change', cb)
  return () => mq?.removeEventListener?.('change', cb)
}

const getSystem = () => (window.matchMedia?.(QUERY).matches ? 'dark' : 'light')

// Follows the OS theme until the user picks one; the pick is remembered in localStorage.
export function useTheme() {
  const [stored, setStored] = useState(readStored)
  const system = useSyncExternalStore(subscribeSystem, getSystem, () => 'light')
  const theme = stored ?? system

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.style.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0d12' : '#ffffff')
  }, [theme])

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setStored(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // storage disabled: the choice lasts for this session only
    }
  }, [theme])

  return { theme, toggle }
}
