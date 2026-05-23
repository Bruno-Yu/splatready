import type { SplatAsset } from './types'

export const sampleAssets: SplatAsset[] = [
  {
    id: 'toy-cat-sog',
    name: 'Toy Cat SOG',
    sourceKind: 'sample',
    format: 'sog',
    sizeBytes: 717_644,
    url: 'https://developer.playcanvas.com/assets/toy-cat.sog',
    description: 'Small PlayCanvas-hosted SOG sample for reliable smoke testing.',
  },
  {
    id: 'source-ply-placeholder',
    name: 'Source PLY placeholder',
    sourceKind: 'sample',
    format: 'ply',
    sizeBytes: 96_000_000,
    description:
      'A simulated source/interchange asset used to show why PLY should be converted before delivery.',
  },
]

export function detectSplatFormat(nameOrUrl: string) {
  const lower = nameOrUrl.toLowerCase().split('?')[0]

  if (lower.endsWith('.sog') || lower.endsWith('.meta.json')) {
    return 'sog' as const
  }

  if (lower.endsWith('.ply')) {
    return 'ply' as const
  }

  return 'unknown' as const
}
