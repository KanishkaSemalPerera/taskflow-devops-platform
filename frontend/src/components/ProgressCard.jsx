export default function ProgressCard({ done, total }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <section className="card progress" aria-labelledby="progress-heading">
      <div className="progress__top">
        <h2 id="progress-heading" className="section-label">
          Progress
        </h2>
        <span className="progress__pct">{pct}%</span>
      </div>
      <p className="progress__text">
        <strong>{done}</strong> of <strong>{total}</strong> done
      </p>
      <div
        className="progress__track"
        role="progressbar"
        aria-label="Tasks completed"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="progress__bar" style={{ width: `${pct}%` }} />
      </div>
    </section>
  )
}
