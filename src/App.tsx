import {
  Activity,
  AlertTriangle,
  Check,
  Clipboard,
  Download,
  Gauge,
  Link,
  MonitorSmartphone,
  Upload,
  XCircle,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import './App.css'
import { PlayCanvasViewer } from './components/PlayCanvasViewer'
import { createDeliveryPackage } from './domain/delivery'
import { getRuntimeProfile, runtimeProfiles } from './domain/profiles'
import { sampleAssets } from './domain/samples'
import { scoreReadiness } from './domain/scoring'
import type {
  PublishTarget,
  QualityPreset,
  ReadinessStatus,
  RenderMetrics,
  RuntimeProfileId,
  SplatAsset,
} from './domain/types'
import { detectSplatFormat } from './domain/samples'

const qualityPresets: QualityPreset[] = ['high', 'balanced', 'low']
const publishTargets: { id: PublishTarget; label: string }[] = [
  { id: 'first-viewport', label: 'First viewport' },
  { id: 'below-fold', label: 'Below fold' },
  { id: 'fullscreen', label: 'Fullscreen' },
  { id: 'internal-review', label: 'Internal review' },
]

const initialMetrics: RenderMetrics = {
  backend: 'unknown',
  warnings: [],
  fileSizeBytes: sampleAssets[0].sizeBytes,
}

function App() {
  const [asset, setAsset] = useState<SplatAsset>(sampleAssets[0])
  const [remoteUrl, setRemoteUrl] = useState('')
  const [profileId, setProfileId] = useState<RuntimeProfileId>('mobile-product')
  const [quality, setQuality] = useState<QualityPreset>('balanced')
  const [publishTarget, setPublishTarget] = useState<PublishTarget>('below-fold')
  const [metrics, setMetrics] = useState<RenderMetrics>(initialMetrics)
  const [copyState, setCopyState] = useState('Copy JSON')

  const profile = getRuntimeProfile(profileId)
  const readiness = useMemo(
    () => scoreReadiness(asset, metrics, profile, quality, publishTarget),
    [asset, metrics, profile, quality, publishTarget],
  )
  const deliveryPackage = useMemo(
    () => createDeliveryPackage({ asset, profile, quality, publishTarget, metrics, readiness }),
    [asset, metrics, profile, quality, publishTarget, readiness],
  )

  const handleMetrics = useCallback((nextMetrics: RenderMetrics) => {
    setMetrics(nextMetrics)
  }, [])

  const handleSample = (sampleId: string) => {
    const nextAsset = sampleAssets.find((sample) => sample.id === sampleId) ?? sampleAssets[0]
    setAsset(nextAsset)
    setMetrics({
      ...initialMetrics,
      fileSizeBytes: nextAsset.sizeBytes,
    })
  }

  const handleUpload = (file?: File) => {
    if (!file) return

    const format = detectSplatFormat(file.name)
    setAsset({
      id: `upload-${file.name}-${file.lastModified}`,
      name: file.name,
      sourceKind: 'upload',
      format,
      file,
      sizeBytes: file.size,
      description: 'Local file selected for browser-only validation.',
    })
    setMetrics({
      backend: 'unknown',
      warnings: format === 'unknown' ? ['Unsupported file extension.'] : [],
      fileSizeBytes: file.size,
    })
  }

  const handleRemoteUrl = () => {
    const trimmed = remoteUrl.trim()
    if (!trimmed) return

    const format = detectSplatFormat(trimmed)
    setAsset({
      id: `remote-${trimmed}`,
      name: trimmed.split('/').pop()?.split('?')[0] || 'Remote splat',
      sourceKind: 'remote',
      format,
      url: trimmed,
      description: 'Remote asset loaded in the browser. CORS must allow PlayCanvas access.',
    })
    setMetrics({
      backend: 'unknown',
      warnings: format === 'unknown' ? ['Unsupported remote URL extension.'] : [],
    })
  }

  const copyReport = async () => {
    await navigator.clipboard.writeText(deliveryPackage.reportJson)
    setCopyState('Copied')
    window.setTimeout(() => setCopyState('Copy JSON'), 1200)
  }

  const downloadReport = () => {
    const blob = new Blob([deliveryPackage.reportJson], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `splatready-${asset.name.replace(/\W+/g, '-').toLowerCase()}-report.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <section className="top-strip" aria-label="Application summary">
        <div>
          <p className="eyebrow">SplatReady</p>
          <h1>Web delivery gate for PlayCanvas splats</h1>
        </div>
        <div className={`gate-chip ${readiness.status}`}>
          {statusIcon(readiness.status)}
          <span>{statusLabel(readiness.status)}</span>
          <strong>{readiness.score}</strong>
        </div>
      </section>

      <section className="workspace">
        <aside className="rail setup-rail" aria-label="Asset and target setup">
          <PanelHeader icon={<Upload size={17} />} title="Asset intake" />

          <label className="field">
            <span>Built-in sample</span>
            <select value={asset.sourceKind === 'sample' ? asset.id : ''} onChange={(event) => handleSample(event.target.value)}>
              <option value="" disabled>
                Custom asset selected
              </option>
              {sampleAssets.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.name}
                </option>
              ))}
            </select>
          </label>

          <label className="upload-drop">
            <input
              type="file"
              accept=".sog,.ply,.json"
              onChange={(event) => handleUpload(event.target.files?.[0])}
            />
            <Upload size={18} />
            <span>Upload .sog or .ply</span>
          </label>

          <div className="url-row">
            <input
              value={remoteUrl}
              type="url"
              placeholder="https://.../scene.sog"
              onChange={(event) => setRemoteUrl(event.target.value)}
            />
            <button type="button" className="icon-button" onClick={handleRemoteUrl} aria-label="Load remote URL">
              <Link size={17} />
            </button>
          </div>

          <div className="asset-card">
            <div>
              <span className="mono-label">{asset.format.toUpperCase()}</span>
              <strong>{asset.name}</strong>
            </div>
            <p>{asset.description ?? 'Selected asset for browser delivery validation.'}</p>
            <dl>
              <div>
                <dt>Source</dt>
                <dd>{asset.sourceKind}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{formatBytes(asset.sizeBytes ?? metrics.fileSizeBytes)}</dd>
              </div>
            </dl>
          </div>

          <PanelHeader icon={<MonitorSmartphone size={17} />} title="Target profile" />

          <label className="field">
            <span>Runtime profile</span>
            <select
              value={profileId}
              onChange={(event) => setProfileId(event.target.value as RuntimeProfileId)}
            >
              {runtimeProfiles.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.label}
                </option>
              ))}
            </select>
          </label>
          <p className="profile-note">{profile.description}</p>

          <div className="segmented" aria-label="Quality preset">
            {qualityPresets.map((preset) => (
              <button
                type="button"
                key={preset}
                className={quality === preset ? 'active' : ''}
                onClick={() => setQuality(preset)}
              >
                {preset}
              </button>
            ))}
          </div>

          <label className="field">
            <span>Publish placement</span>
            <select
              value={publishTarget}
              onChange={(event) => setPublishTarget(event.target.value as PublishTarget)}
            >
              {publishTargets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.label}
                </option>
              ))}
            </select>
          </label>
        </aside>

        <section className="viewer-panel" aria-label="PlayCanvas preview">
          <div className="viewport-toolbar">
            <div>
              <span className="mono-label">Runtime</span>
              <strong>{metrics.backend.toUpperCase()}</strong>
            </div>
            <div>
              <span className="mono-label">FPS</span>
              <strong>{formatNumber(metrics.averageFps, 0)}</strong>
            </div>
            <div>
              <span className="mono-label">Load</span>
              <strong>{formatMs(metrics.loadTimeMs)}</strong>
            </div>
          </div>
          <PlayCanvasViewer asset={asset} quality={quality} onMetrics={handleMetrics} />
        </section>

        <aside className="rail readiness-rail" aria-label="Readiness result">
          <PanelHeader icon={<Gauge size={17} />} title="Readiness gate" />
          <div className={`score-card ${readiness.status}`}>
            <span>{statusLabel(readiness.status)}</span>
            <strong>{readiness.score}</strong>
            <p>{readiness.summary}</p>
          </div>

          <MetricGrid metrics={metrics} />

          <IssueList title="Blockers" issues={readiness.blockers} empty="No hard blockers." />
          <IssueList title="Warnings" issues={readiness.warnings} empty="No active warnings." />

          <section className="recommendations">
            <h2>Recommendations</h2>
            <ul>
              {readiness.recommendations.map((recommendation) => (
                <li key={recommendation}>
                  <Check size={14} />
                  {recommendation}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </section>

      <section className="delivery-drawer" aria-label="Delivery package">
        <div className="drawer-section">
          <h2>Publish checklist</h2>
          <ul>
            {deliveryPackage.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="drawer-section">
          <h2>Embed strategy</h2>
          <ul>
            {deliveryPackage.embedGuidance.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="drawer-section report-section">
          <h2>Report</h2>
          <p>{deliveryPackage.fallbackCopy}</p>
          <div className="report-actions">
            <button type="button" onClick={copyReport}>
              <Clipboard size={16} />
              {copyState}
            </button>
            <button type="button" onClick={downloadReport}>
              <Download size={16} />
              Download
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}

function PanelHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="panel-header">
      {icon}
      <h2>{title}</h2>
    </div>
  )
}

function MetricGrid({ metrics }: { metrics: RenderMetrics }) {
  const metricItems = [
    ['Backend', metrics.backend.toUpperCase()],
    ['File size', formatBytes(metrics.fileSizeBytes)],
    ['Load time', formatMs(metrics.loadTimeMs)],
    ['Preview', formatMs(metrics.firstPreviewMs)],
    ['Avg FPS', formatNumber(metrics.averageFps, 0)],
    ['P95 frame', formatMs(metrics.frameTimeP95Ms)],
    ['Splats', formatNumber(metrics.gsplats, 0)],
    ['Triangles', formatNumber(metrics.triangles, 0)],
  ]

  return (
    <dl className="metric-grid">
      {metricItems.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function IssueList({
  title,
  issues,
  empty,
}: {
  title: string
  issues: { code: string; label: string; detail: string; severity: string }[]
  empty: string
}) {
  return (
    <section className="issue-list">
      <h2>{title}</h2>
      {issues.length ? (
        <ul>
          {issues.map((issue) => (
            <li key={issue.code} className={issue.severity}>
              {issue.severity === 'blocker' ? <XCircle size={15} /> : <AlertTriangle size={15} />}
              <span>
                <strong>{issue.label}</strong>
                {issue.detail}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">{empty}</p>
      )}
    </section>
  )
}

function statusIcon(status: ReadinessStatus) {
  if (status === 'ready') return <Check size={16} />
  if (status === 'blocked') return <XCircle size={16} />
  if (status === 'needs-optimization') return <AlertTriangle size={16} />
  return <Activity size={16} />
}

function statusLabel(status: ReadinessStatus) {
  if (status === 'ready') return 'Ready'
  if (status === 'blocked') return 'Blocked'
  if (status === 'needs-optimization') return 'Needs optimization'
  return 'Unknown'
}

function formatBytes(bytes?: number) {
  if (!bytes) return 'Pending'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatMs(value?: number) {
  if (!value && value !== 0) return 'Pending'
  return `${Math.round(value)} ms`
}

function formatNumber(value?: number, digits = 1) {
  if (!value && value !== 0) return 'Pending'
  return value.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export default App
