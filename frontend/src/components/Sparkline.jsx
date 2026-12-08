// Tiny dependency-free SVG sparkline.
export default function Sparkline({ values, width = 160, height = 40, label }) {
  if (values.length < 2) {
    return (
      <svg className="sparkline sparkline--empty" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line x1="0" y1={height - 2} x2={width} y2={height - 2} />
      </svg>
    )
  }
  const pad = 3
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  const step = (width - pad * 2) / (values.length - 1)
  const points = values.map((v, i) => [pad + i * step, pad + (1 - (v - min) / span) * (height - pad * 2)])
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `M${points[0][0]},${height} L${line.replaceAll(' ', ' L')} L${points.at(-1)[0]},${height} Z`
  const [lx, ly] = points.at(-1)

  return (
    <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.25" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#spark-fill)" />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2.75" fill="currentColor" />
    </svg>
  )
}
