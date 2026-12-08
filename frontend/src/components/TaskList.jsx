import TaskItem from './TaskItem.jsx'

export default function TaskList({ tasks, now, onToggle, onDelete }) {
  return (
    <ul className="task-list" aria-label="Tasks">
      {tasks.map((task) => (
        <TaskItem key={task._key ?? task.id} task={task} now={now} onToggle={onToggle} onDelete={onDelete} />
      ))}
    </ul>
  )
}
