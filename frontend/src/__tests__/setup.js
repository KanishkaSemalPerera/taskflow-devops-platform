import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { latencyStore } from '../api/client.js'

beforeEach(() => {
  localStorage.clear()
  latencyStore.reset()
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes('reduced-motion'), // skip exit animations in tests
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
