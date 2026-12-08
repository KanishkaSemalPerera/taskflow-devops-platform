import { vi } from 'vitest'

const json = (status, body) => ({ ok: status < 400, status, json: async () => body })

/**
 * Stubs global fetch with an in-memory taskflow-api.
 * `fail` lets a test make one method + path fail: fail.set('PATCH', 500).
 */
export function installFakeApi(initial = []) {
  const db = initial.map((t) => ({ ...t }))
  const fail = new Map()
  let seq = 0

  const fetch = vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET'
    const path = new URL(url).pathname
    if (fail.has(method)) return json(fail.get(method), { error: 'boom' })

    if (path === '/health') return json(200, { status: 'ok' })
    if (path === '/api/info') return json(200, { app: 'taskflow-api', version: 'abcdef1234567', pod: 'api-7f9c-x1', environment: 'test' })
    if (path === '/api/tasks' && method === 'GET') return json(200, [...db])
    if (path === '/api/tasks' && method === 'POST') {
      const { title } = JSON.parse(init.body)
      const task = { id: `srv-${++seq}`, title, done: false, createdAt: new Date().toISOString() }
      db.unshift(task)
      return json(201, task)
    }
    const id = decodeURIComponent(path.split('/').pop())
    const task = db.find((t) => t.id === id)
    if (method === 'PATCH') {
      if (!task) return json(404, { error: 'task not found' })
      task.done = JSON.parse(init.body).done
      return json(200, task)
    }
    if (method === 'DELETE') {
      db.splice(db.indexOf(task), 1)
      return { ok: true, status: 204, json: async () => null }
    }
    return json(404, { error: 'not found' })
  })

  vi.stubGlobal('fetch', fetch)

  const calls = (method, pathPart = '') =>
    fetch.mock.calls.filter(([url, init = {}]) => (init.method ?? 'GET') === method && url.includes(pathPart))

  return { db, fetch, fail, calls }
}

export const sampleTasks = () => [
  { id: 't1', title: 'Write Terraform module', done: false, createdAt: '2026-12-08T10:00:00.000Z' },
  { id: 't2', title: 'Configure Jenkins pipeline', done: true, createdAt: '2026-12-08T09:00:00.000Z' },
  { id: 't3', title: 'Deploy to Kubernetes', done: false, createdAt: '2026-12-08T08:00:00.000Z' },
]
