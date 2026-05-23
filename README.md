# SplatReady

SplatReady is a PlayCanvas Gaussian Splat web-delivery gate. It helps a 3D or frontend delivery engineer answer one practical question before publishing:

> Can this `.sog` or `.ply` splat be safely embedded into a real website?

Live demo: https://bruno-yu.github.io/splatready/

The tool sits after capture/editing workflows such as SuperSplat. It does not generate splats, edit splats, convert PLY to SOG, or host assets. It validates the browser delivery risk and generates an implementation-ready delivery package.

![SplatReady desktop screenshot](docs/splatready-desktop.png)

## Why This Exists

Gaussian Splat scenes can look production-ready inside an editor while still being risky on a web page: large source files, slow loading, WebGL fallback gaps, frame-time spikes, and mobile first-viewport cost. SplatReady turns those risks into a visible readiness result: `Ready`, `Needs optimization`, or `Blocked`.

## Workflow

1. Start with a `.ply` source asset from a capture or training workflow.
2. Clean and optimize it in a tool such as SuperSplat.
3. Convert or export to `.sog` for runtime delivery.
4. Open SplatReady and load the `.sog`, `.ply`, or remote URL.
5. Pick a delivery profile: desktop embed, mobile product/page, portfolio/demo page, or fullscreen immersive.
6. Review measured metrics, warnings, recommendations, and the generated delivery package.

## Capabilities

- PlayCanvas-powered splat preview with lazy-loaded runtime chunk.
- Built-in `.sog` sample for reliable demos.
- Local upload and remote URL intake for `.sog`, `.meta.json`, and `.ply`.
- Runtime backend detection for WebGPU/WebGL2 paths.
- Metrics for file size, load time, first preview time, FPS, frame-time stability, splat count, and triangle count.
- Transparent readiness scoring per target profile.
- Delivery package with checklist, embed strategy, fallback copy, JSON copy, and JSON download.
- Responsive product UI for desktop and mobile inspection.

## Architecture

- `src/components/PlayCanvasViewer.tsx`: PlayCanvas runtime island, dynamic `import('playcanvas')`, canvas lifecycle, gsplat loading, camera controls, metrics sampling.
- `src/domain/scoring.ts`: deterministic scoring rules for blockers, warnings, and recommendations.
- `src/domain/delivery.ts`: checklist, embed guidance, fallback copy, and JSON report generation.
- `src/domain/profiles.ts`: delivery profile thresholds.
- `src/domain/samples.ts`: demo-safe sample assets and format detection.

The app shell is intentionally available before the 3D runtime loads. The production build splits PlayCanvas into a separate lazy chunk, keeping the main UI bundle smaller while preserving the heavier rendering runtime for the viewport.

## Performance Decisions

- Prefer `.sog` for runtime delivery; warn on `.ply` as source/interchange.
- Lazy-load PlayCanvas only when the viewer mounts.
- Cap device pixel ratio by quality preset.
- Pause or reduce rendering when the tab is hidden.
- Recommend poster fallback and interaction-gated loading for mobile-sensitive profiles.
- Keep WebGL2 fallback visible even when WebGPU is available elsewhere.

## Validation

```bash
npm install
npm run build
npm run dev -- --host 127.0.0.1
```

Browser smoke test results captured during implementation:

- Desktop: sample `Toy Cat SOG` reached `Preview ready`.
- Mobile viewport: no horizontal overflow at 390px width.
- Build: TypeScript and Vite production build pass.

Vite still warns that the PlayCanvas runtime chunk is larger than 500 KB. This is expected for the 3D engine payload and is intentionally isolated from the main app shell through dynamic import.
