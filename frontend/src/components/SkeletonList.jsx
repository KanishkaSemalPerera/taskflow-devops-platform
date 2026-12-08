export default function SkeletonList({ rows = 4 }) {
  return (
    <ul className="task-list" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="task task--skeleton" aria-hidden="true">
          <span className="skeleton skeleton--box" />
          <span className="skeleton skeleton--line" style={{ width: `${70 - i * 12}%` }} />
          <span className="skeleton skeleton--meta" />
        </li>
      ))}
    </ul>
  )
}
