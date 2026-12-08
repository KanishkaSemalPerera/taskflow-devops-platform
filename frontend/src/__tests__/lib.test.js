import { describe, expect, it } from 'vitest'
import { filterTasks, relativeTime, shortVersion } from '../lib/tasks.js'

describe('lib/tasks', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  it('formats relative times', () => {
    expect(relativeTime('2026-12-08T11:59:50Z', now)).toBe('just now')
    expect(relativeTime('2026-12-08T11:58:00Z', now)).toBe('2 min ago')
    expect(relativeTime('2026-12-08T09:00:00Z', now)).toBe('3 h ago')
    expect(relativeTime('2026-12-07T10:00:00Z', now)).toBe('yesterday')
    expect(relativeTime('2026-12-05T10:00:00Z', now)).toBe('3 days ago')
  })

  it('shortens commit SHAs only', () => {
    expect(shortVersion('1c8ee55a9b0c')).toBe('1c8ee55')
    expect(shortVersion('1.0.0')).toBe('1.0.0')
  })

  it('filters by status and title', () => {
    const tasks = [
      { title: 'Alpha', done: false },
      { title: 'Beta', done: true },
    ]
    expect(filterTasks(tasks, 'active', '')).toEqual([tasks[0]])
    expect(filterTasks(tasks, 'completed', '')).toEqual([tasks[1]])
    expect(filterTasks(tasks, 'all', 'BET')).toEqual([tasks[1]])
  })
})
