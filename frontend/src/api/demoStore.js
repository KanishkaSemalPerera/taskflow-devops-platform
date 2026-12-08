// localStorage-backed task store used when the API is unreachable ("Demo mode").
// Same function names and shapes as the API client.
import { byCreatedDesc, newId } from '../lib/tasks.js'

export const DEMO_KEY = 'taskflow.demo.tasks'

const SEED = [
  { title: 'Explore TaskFlow in demo mode', done: true },
  { title: 'Press “?” to see keyboard shortcuts', done: false },
  { title: 'Start the API to persist tasks in DynamoDB', done: false },
]

function read() {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // corrupted or unavailable storage: fall through to seed data
  }
  const now = Date.now()
  const seeded = SEED.map((t, i) => ({ id: newId(), ...t, createdAt: new Date(now - (i + 1) * 60_000).toISOString() }))
  write(seeded)
  return seeded
}

function write(tasks) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(tasks))
  } catch {
    // storage full or disabled: keep working in memory
  }
}

export const demoStore = {
  listTasks: async () => read().sort(byCreatedDesc),
  createTask: async (title) => {
    const task = { id: newId(), title, done: false, createdAt: new Date().toISOString() }
    write([task, ...read()])
    return task
  },
  updateTask: async (id, done) => {
    const tasks = read()
    const task = tasks.find((t) => t.id === id)
    if (!task) throw Object.assign(new Error('task not found'), { status: 404 })
    task.done = done
    write(tasks)
    return task
  },
  deleteTask: async (id) => {
    write(read().filter((t) => t.id !== id))
    return null
  },
}
