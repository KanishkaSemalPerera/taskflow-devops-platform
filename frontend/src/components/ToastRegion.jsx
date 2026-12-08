import Toast from './Toast.jsx'

export default function ToastRegion({ toasts, onDismiss }) {
  return (
    <section className="toasts" aria-label="Notifications">
      <ol className="toasts__list" role="status" aria-live="polite" aria-relevant="additions text">
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onDismiss={onDismiss} />
        ))}
      </ol>
    </section>
  )
}
