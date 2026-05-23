import type {
  PublishTarget,
  QualityPreset,
  ReadinessIssue,
  ReadinessResult,
  RenderMetrics,
  RuntimeProfile,
  SplatAsset,
} from './types'

const bytesToMb = (bytes?: number) => (bytes ? bytes / 1024 / 1024 : undefined)

function issue(
  severity: ReadinessIssue['severity'],
  code: string,
  label: string,
  detail: string,
): ReadinessIssue {
  return { severity, code, label, detail }
}

export function scoreReadiness(
  asset: SplatAsset,
  metrics: RenderMetrics,
  profile: RuntimeProfile,
  quality: QualityPreset,
  publishTarget: PublishTarget,
): ReadinessResult {
  const blockers: ReadinessIssue[] = []
  const warnings: ReadinessIssue[] = []
  const recommendations = new Set<string>()
  let score = 100

  const sizeMb = bytesToMb(metrics.fileSizeBytes ?? asset.sizeBytes)

  if (metrics.backend === 'unsupported') {
    blockers.push(
      issue(
        'blocker',
        'unsupported-runtime',
        'Unsupported browser runtime',
        'WebGL2 could not be created. Provide a static fallback instead of loading the splat.',
      ),
    )
    score -= 45
  }

  if (metrics.error) {
    blockers.push(issue('blocker', 'load-error', 'Preview failed', metrics.error))
    score -= 35
  }

  if (asset.format === 'unknown') {
    blockers.push(
      issue(
        'blocker',
        'unknown-format',
        'Unsupported asset format',
        'Only .sog, .meta.json, and .ply are accepted in v1.',
      ),
    )
    score -= 35
  }

  if (asset.format === 'ply') {
    warnings.push(
      issue(
        'warning',
        'source-format',
        'PLY is not a delivery format',
        'Treat PLY as source/interchange. Convert to SOG with SuperSplat or SplatTransform before production embed.',
      ),
    )
    recommendations.add('Convert PLY to SOG before web delivery.')
    score -= 22
  }

  if (sizeMb && sizeMb > profile.maxFileSizeMb * 1.6) {
    blockers.push(
      issue(
        'blocker',
        'file-size-hard-limit',
        'Too heavy for selected profile',
        `${sizeMb.toFixed(1)} MB exceeds the ${profile.label} hard budget.`,
      ),
    )
    score -= 30
  } else if (sizeMb && sizeMb > profile.maxFileSizeMb) {
    warnings.push(
      issue(
        'warning',
        'file-size-budget',
        'File size exceeds budget',
        `${sizeMb.toFixed(1)} MB is above the ${profile.maxFileSizeMb} MB target for ${profile.label}.`,
      ),
    )
    recommendations.add('Use SOG compression and keep the splat out of first viewport loading.')
    score -= 16
  }

  if (metrics.loadTimeMs && metrics.loadTimeMs > profile.maxLoadTimeMs) {
    warnings.push(
      issue(
        'warning',
        'load-time',
        'Load time exceeds target',
        `${Math.round(metrics.loadTimeMs)} ms is above the ${profile.maxLoadTimeMs} ms target.`,
      ),
    )
    recommendations.add('Lazy-load after user intent or viewport visibility.')
    score -= 12
  }

  if (metrics.averageFps && metrics.averageFps < profile.targetFps) {
    const severity = metrics.averageFps < profile.targetFps * 0.65 ? 'blocker' : 'warning'
    const target = severity === 'blocker' ? blockers : warnings
    target.push(
      issue(
        severity,
        'fps',
        'Frame rate below target',
        `${metrics.averageFps.toFixed(0)} FPS is below the ${profile.targetFps} FPS target.`,
      ),
    )
    recommendations.add('Lower the quality preset or reduce splat density before publishing.')
    score -= severity === 'blocker' ? 24 : 12
  }

  if (metrics.frameTimeP95Ms && metrics.frameTimeP95Ms > profile.maxFrameTimeMs) {
    warnings.push(
      issue(
        'warning',
        'frame-stability',
        'Frame time is unstable',
        `P95 frame time is ${metrics.frameTimeP95Ms.toFixed(1)} ms, above the ${profile.maxFrameTimeMs} ms target.`,
      ),
    )
    recommendations.add('Gate expensive rendering behind interaction and pause rendering when hidden.')
    score -= 10
  }

  if (profile.mobileSensitive && publishTarget === 'first-viewport') {
    warnings.push(
      issue(
        'warning',
        'first-viewport-mobile',
        'Risky first-viewport load',
        'Mobile-sensitive profiles should not block first paint with splat loading.',
      ),
    )
    recommendations.add('Use poster image before loading.')
    recommendations.add('Require user interaction before loading.')
    score -= 10
  }

  if (quality === 'high' && profile.mobileSensitive) {
    warnings.push(
      issue(
        'warning',
        'high-quality-mobile',
        'High quality is risky on mobile',
        'Use Balanced or Low as the default for mobile-sensitive targets.',
      ),
    )
    score -= 6
  }

  if (metrics.backend === 'webgl2') {
    recommendations.add('Keep WebGL2 fallback tested, even when WebGPU is available elsewhere.')
  }

  if (asset.format === 'sog' && !blockers.length) {
    recommendations.add('Prefer SOG for runtime delivery.')
  }

  score = Math.max(0, Math.min(100, Math.round(score)))

  const status = blockers.length
    ? 'blocked'
    : score >= 82 && warnings.length <= 1
      ? 'ready'
      : 'needs-optimization'

  return {
    status,
    score,
    blockers,
    warnings,
    recommendations: Array.from(recommendations),
    summary:
      status === 'ready'
        ? 'Ready for this delivery profile.'
        : status === 'blocked'
          ? 'Blocked until hard delivery risks are resolved.'
          : 'Usable with optimization and safer embed strategy.',
  }
}
