export default function EmptyState({ icon, title, children }) {
  const Icon = icon
  return (
    <div className="empty" role="status">
      <div className="empty__icon">
        <Icon size={28} aria-hidden="true" />
      </div>
      <p className="empty__title">{title}</p>
      {children && <p className="empty__text">{children}</p>}
    </div>
  )
}
