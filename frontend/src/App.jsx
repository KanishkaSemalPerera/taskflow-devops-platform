import { CircleCheckBig, ClipboardList, ListTodo, SearchX } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import AddTaskForm from './components/AddTaskForm.jsx'
import DemoBanner from './components/DemoBanner.jsx'
import EmptyState from './components/EmptyState.jsx'
import FilterTabs from './components/FilterTabs.jsx'
import Header from './components/Header.jsx'
import InfraPanel from './components/InfraPanel.jsx'
import ProgressCard from './components/ProgressCard.jsx'
import SearchBox from './components/SearchBox.jsx'
import ShortcutsDialog from './components/ShortcutsDialog.jsx'
import SkeletonList from './components/SkeletonList.jsx'
import TaskList from './components/TaskList.jsx'
import ToastRegion from './components/ToastRegion.jsx'
import { useApiStatus } from './hooks/useApiStatus.js'
import { useNow } from './hooks/useNow.js'
import { useShortcuts } from './hooks/useShortcuts.js'
import { useTasks } from './hooks/useTasks.js'
import { useTheme } from './hooks/useTheme.js'
import { useToasts } from './hooks/useToasts.js'
import { filterTasks } from './lib/tasks.js'

function TaskEmptyState({ total, filter, query }) {
  if (total === 0) {
    return (
      <EmptyState icon={ClipboardList} title="No tasks yet">
        Add your first task above — press <kbd>n</kbd> to jump there.
      </EmptyState>
    )
  }
  if (query.trim()) {
    return (
      <EmptyState icon={SearchX} title="No matching tasks">
        Nothing matches “{query.trim()}”. Try a different search.
      </EmptyState>
    )
  }
  if (filter === 'active') {
    return (
      <EmptyState icon={CircleCheckBig} title="All done!">
        Every task is complete. Enjoy the moment.
      </EmptyState>
    )
  }
  return (
    <EmptyState icon={ListTodo} title="Nothing completed yet">
      Tick off a task and it will show up here.
    </EmptyState>
  )
}

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme()
  const { toasts, notify, dismiss } = useToasts()
  const status = useApiStatus(notify)
  const { tasks, loading, addTask, toggleTask, deleteTask, clearCompleted } = useTasks(status.mode, {
    notify,
    onUnreachable: status.markUnreachable,
  })
  const now = useNow()

  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const addRef = useRef(null)
  const searchRef = useRef(null)

  useShortcuts({
    n: () => addRef.current?.focus(),
    '/': () => searchRef.current?.focus(),
    '?': () => setHelpOpen(true),
  })

  const counts = useMemo(() => {
    const completed = tasks.filter((t) => t.done).length
    return { all: tasks.length, active: tasks.length - completed, completed }
  }, [tasks])
  const visible = useMemo(() => filterTasks(tasks, filter, query), [tasks, filter, query])

  return (
    <div className="app">
      <a className="skip-link" href="#new-task">
        Skip to add task
      </a>
      <Header
        mode={status.mode}
        theme={theme}
        onToggleTheme={toggleTheme}
        onShowShortcuts={() => setHelpOpen(true)}
      />

      <main className="layout">
        <div className="layout__main">
          <div className="page-title">
            <h1>My tasks</h1>
            <p className="meta">
              {loading ? 'Loading…' : `${counts.active} active · ${counts.completed} completed`}
            </p>
          </div>

          {status.mode === 'demo' && <DemoBanner onRetry={status.retry} />}

          <AddTaskForm inputRef={addRef} onAdd={addTask} disabled={loading} />

          <section className="card tasks" aria-labelledby="tasks-heading">
            <h2 id="tasks-heading" className="visually-hidden">
              Task list
            </h2>
            <div className="toolbar">
              <FilterTabs value={filter} counts={counts} onChange={setFilter} />
              <SearchBox inputRef={searchRef} value={query} onChange={setQuery} />
            </div>

            {loading ? (
              <SkeletonList />
            ) : visible.length === 0 ? (
              <TaskEmptyState total={tasks.length} filter={filter} query={query} />
            ) : (
              <TaskList tasks={visible} now={now} onToggle={toggleTask} onDelete={deleteTask} />
            )}

            <div className="tasks__footer">
              <span className="meta">
                {counts.active} {counts.active === 1 ? 'task' : 'tasks'} left
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={clearCompleted}
                disabled={loading || counts.completed === 0}
              >
                Clear completed
              </button>
            </div>
          </section>
        </div>

        <aside className="layout__side" aria-label="Status">
          <ProgressCard done={counts.completed} total={counts.all} />
          <InfraPanel
            mode={status.mode}
            info={status.info}
            pods={status.pods}
            latency={status.latency}
            refreshing={status.refreshing}
            onRefresh={status.refreshInfo}
          />
        </aside>
      </main>

      <ToastRegion toasts={toasts} onDismiss={dismiss} />
      <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
