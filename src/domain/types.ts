export type SplatFormat = 'sog' | 'ply' | 'unknown'

export type AssetSourceKind = 'sample' | 'upload' | 'remote'

export type ReadinessStatus = 'ready' | 'needs-optimization' | 'blocked' | 'unknown'

export type RuntimeProfileId =
  | 'desktop-embed'
  | 'mobile-product'
  | 'portfolio-demo'
  | 'fullscreen-immersive'

export type QualityPreset = 'high' | 'balanced' | 'low'

export type PublishTarget = 'first-viewport' | 'below-fold' | 'fullscreen' | 'internal-review'

export type GraphicsBackend = 'webgpu' | 'webgl2' | 'unsupported' | 'unknown'

export interface SplatAsset {
  id: string
  name: string
  sourceKind: AssetSourceKind
  format: SplatFormat
  sizeBytes?: number
  url?: string
  file?: File
  description?: string
}

export interface RuntimeProfile {
  id: RuntimeProfileId
  label: string
  description: string
  targetFps: number
  maxFileSizeMb: number
  maxLoadTimeMs: number
  maxFrameTimeMs: number
  mobileSensitive: boolean
}

export interface RenderMetrics {
  backend: GraphicsBackend
  loadTimeMs?: number
  firstPreviewMs?: number
  averageFps?: number
  frameTimeMs?: number
  frameTimeP95Ms?: number
  fileSizeBytes?: number
  gsplats?: number
  triangles?: number
  warnings: string[]
  error?: string
}

export interface ReadinessIssue {
  code: string
  label: string
  detail: string
  severity: 'blocker' | 'warning' | 'info'
}

export interface ReadinessResult {
  status: ReadinessStatus
  score: number
  blockers: ReadinessIssue[]
  warnings: ReadinessIssue[]
  recommendations: string[]
  summary: string
}

export interface DeliveryPackage {
  checklist: string[]
  embedGuidance: string[]
  fallbackCopy: string
  reportJson: string
}
