import type {
  DeliveryPackage,
  PublishTarget,
  QualityPreset,
  ReadinessResult,
  RenderMetrics,
  RuntimeProfile,
  SplatAsset,
} from './types'

interface DeliveryInput {
  asset: SplatAsset
  profile: RuntimeProfile
  quality: QualityPreset
  publishTarget: PublishTarget
  metrics: RenderMetrics
  readiness: ReadinessResult
}

export function createDeliveryPackage(input: DeliveryInput): DeliveryPackage {
  const { asset, profile, quality, publishTarget, metrics, readiness } = input

  const checklist = [
    'Use a poster image before initializing PlayCanvas.',
    'Lazy-load the splat after user intent or viewport visibility.',
    'Pause or reduce rendering when the tab is hidden.',
    'Show fallback copy when WebGL2 is unavailable.',
    'Verify WebGPU and WebGL2 paths before publishing.',
  ]

  if (asset.format === 'ply') {
    checklist.unshift('Convert the source PLY to SOG before production delivery.')
  }

  if (profile.mobileSensitive) {
    checklist.push('Default mobile to Balanced or Low quality.')
  }

  const embedGuidance = [
    `Target: ${profile.label}`,
    `Default quality: ${quality}`,
    `Publish placement: ${publishTarget}`,
    readiness.status === 'ready'
      ? 'Embed can load after the poster without blocking the first paint.'
      : 'Do not load this splat as first-viewport blocking content.',
    'Keep a static image fallback for unsupported devices.',
  ]

  const fallbackCopy =
    readiness.status === 'ready'
      ? 'Interactive 3D scene available. Static preview shown on unsupported devices.'
      : 'This 3D scene is not optimized for your device. A static preview is shown instead.'

  return {
    checklist,
    embedGuidance,
    fallbackCopy,
    reportJson: JSON.stringify(
      {
        tool: 'SplatReady',
        generatedAt: new Date().toISOString(),
        asset: {
          id: asset.id,
          name: asset.name,
          sourceKind: asset.sourceKind,
          format: asset.format,
          sizeBytes: metrics.fileSizeBytes ?? asset.sizeBytes,
        },
        profile,
        quality,
        publishTarget,
        metrics,
        readiness,
      },
      null,
      2,
    ),
  }
}
