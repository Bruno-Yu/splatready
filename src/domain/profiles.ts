import type { RuntimeProfile, RuntimeProfileId } from './types'

export const runtimeProfiles: RuntimeProfile[] = [
  {
    id: 'desktop-embed',
    label: 'Desktop embed',
    description: 'Article, product, or case-study embed on modern desktop browsers.',
    targetFps: 55,
    maxFileSizeMb: 45,
    maxLoadTimeMs: 2400,
    maxFrameTimeMs: 20,
    mobileSensitive: false,
  },
  {
    id: 'mobile-product',
    label: 'Mobile product/page',
    description: 'Mobile commerce or campaign page where first interaction matters.',
    targetFps: 45,
    maxFileSizeMb: 18,
    maxLoadTimeMs: 1800,
    maxFrameTimeMs: 26,
    mobileSensitive: true,
  },
  {
    id: 'portfolio-demo',
    label: 'Portfolio/demo page',
    description: 'Technical showcase with room for explicit loading and fallback states.',
    targetFps: 50,
    maxFileSizeMb: 32,
    maxLoadTimeMs: 2600,
    maxFrameTimeMs: 23,
    mobileSensitive: true,
  },
  {
    id: 'fullscreen-immersive',
    label: 'Fullscreen immersive',
    description: 'Dedicated experience where users expect a heavier 3D scene.',
    targetFps: 50,
    maxFileSizeMb: 70,
    maxLoadTimeMs: 4200,
    maxFrameTimeMs: 24,
    mobileSensitive: false,
  },
]

export function getRuntimeProfile(id: RuntimeProfileId): RuntimeProfile {
  return runtimeProfiles.find((profile) => profile.id === id) ?? runtimeProfiles[0]
}
