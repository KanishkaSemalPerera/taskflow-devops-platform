import clsx from 'clsx'
import { Activity, Boxes, GitCommitHorizontal, Globe, Layers, RefreshCw, Server } from 'lucide-react'
import { API_URL } from '../api/client.js'
import { shortVersion } from '../lib/tasks.js'
import Sparkline from './Sparkline.jsx'
import StatusPill from './StatusPill.jsx'

function Row({ icon, label, children }) {
  const Icon = icon
  return (
    <div className="infra__row">
      <dt>
        <Icon size={15} aria-hidden="true" />
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  )
}

const apiHost = (() => {
  try {
    return new URL(API_URL).host
  } catch {
    return API_URL
  }
})()

export default function InfraPanel({ mode, info, pods, latency, refreshing, onRefresh }) {
  const online = mode === 'online'
  const last = latency.at(-1)
  const avg = latency.length ? Math.round(latency.reduce((a, b) => a + b, 0) / latency.length) : null
  const dash = <span className="muted">—</span>

  return (
    <section className="card infra" aria-labelledby="infra-heading">
      <div className="infra__head">
        <h2 id="infra-heading" className="infra__title">
          <Server size={18} aria-hidden="true" />
          Infrastructure
        </h2>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={onRefresh}
          disabled={refreshing || mode === 'checking'}
          aria-label="Refresh API info"
        >
          <RefreshCw size={14} className={clsx(refreshing && 'spin')} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <dl className="infra__list">
        <Row icon={Activity} label="API status">
          <StatusPill mode={mode} />
        </Row>
        <Row icon={GitCommitHorizontal} label="Version">
          {online && info?.version ? (
            <code className="code" title={info.version}>
              {shortVersion(info.version)}
            </code>
          ) : (
            dash
          )}
        </Row>
        <Row icon={Boxes} label="Pod">
          {online && info?.pod ? <code className="code code--wrap">{info.pod}</code> : dash}
        </Row>
        <Row icon={Layers} label="Environment">
          {online && info ? <span className="tag">{info.environment || 'unknown'}</span> : dash}
        </Row>
        <Row icon={Globe} label="Endpoint">
          <code className="code code--wrap">{apiHost}</code>
        </Row>
      </dl>

      <div className="infra__latency">
        <div>
          <p className="section-label">Latency</p>
          <p className="infra__metric">
            {last === undefined ? '—' : last}
            <span className="infra__unit"> ms</span>
          </p>
          <p className="meta">{avg === null ? 'No requests yet' : `avg ${avg} ms · last ${latency.length}`}</p>
        </div>
        <Sparkline
          values={latency}
          label={latency.length ? `Latency of the last ${latency.length} API calls, from ${Math.min(...latency)} to ${Math.max(...latency)} ms` : ''}
        />
      </div>

      <div className="infra__pods">
        <p className="section-label">Load balanced across</p>
        {online && pods.length ? (
          <ul className="pod-list">
            {pods.map((pod, i) => (
              <li key={pod} className={clsx('pod', i === 0 && 'is-current')} title={i === 0 ? 'Answered the last request' : undefined}>
                <span className="pod__dot" aria-hidden="true" />
                {pod}
                {i === 0 && <span className="visually-hidden"> (current)</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="meta">{online ? 'Waiting for /api/info…' : 'Not connected — showing demo data.'}</p>
        )}
      </div>

      <p className="infra__footer">
        Deployed via GitHub Actions → Jenkins → Kubernetes · Frontend on Cloudflare
      </p>
    </section>
  )
}
