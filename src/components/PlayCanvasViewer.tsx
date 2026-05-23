import { useEffect, useRef, useState } from 'react'
import type * as PC from 'playcanvas'
import type { GraphicsBackend, QualityPreset, RenderMetrics, SplatAsset } from '../domain/types'

interface PlayCanvasViewerProps {
  asset: SplatAsset
  quality: QualityPreset
  onMetrics: (metrics: RenderMetrics) => void
}

const emptyMetrics = (backend: GraphicsBackend = 'unknown'): RenderMetrics => ({
  backend,
  warnings: [],
})

const pixelRatioByQuality: Record<QualityPreset, number> = {
  high: 2,
  balanced: 1.5,
  low: 1,
}

export function PlayCanvasViewer({ asset, quality, onMetrics }: PlayCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [message, setMessage] = useState('Preparing viewport')

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const activeCanvas = canvas
    let cleanup: (() => void) | undefined
    let destroyed = false

    const updateMetrics = (patch: Partial<RenderMetrics>) => {
      if (destroyed) return
      onMetrics({
        ...emptyMetrics(),
        fileSizeBytes: asset.sizeBytes ?? asset.file?.size,
        ...patch,
      })
    }

    if (asset.format === 'unknown') {
      queueMicrotask(() => setMessage('Unsupported asset format'))
      updateMetrics({
        backend: 'unsupported',
        error: 'Only .sog, .meta.json, and .ply are accepted in v1.',
      })
      return
    }

    if (asset.id === 'source-ply-placeholder' && !asset.url && !asset.file) {
      queueMicrotask(() => setMessage('PLY source placeholder selected'))
      updateMetrics({
        backend: detectBackendSupport(),
        loadTimeMs: 0,
        firstPreviewMs: 0,
        averageFps: 0,
        frameTimeMs: 0,
        frameTimeP95Ms: 0,
        warnings: ['PLY placeholder is inspectable for delivery scoring but has no preview payload.'],
      })
      return
    }

    async function initialize() {
      setMessage('Loading PlayCanvas runtime')
      const pc = await import('playcanvas')

      if (destroyed) {
        return
      }

      let app: PC.Application | null = null
      let objectUrl: string | undefined
      let frames = 0
      let fpsAccum = 0
      let frameSamples: number[] = []
      let lastMetricsAt = performance.now()
      const loadStartedAt = performance.now()
      let firstPreviewMs: number | undefined
      let loadError: string | undefined

      try {
        const mouse = new pc.Mouse(activeCanvas)
        const touch = 'ontouchstart' in window ? new pc.TouchDevice(activeCanvas) : undefined
        const keyboard = new pc.Keyboard(window)

        app = new pc.Application(activeCanvas, {
          mouse,
          touch,
          keyboard,
          graphicsDeviceOptions: {
            deviceTypes: [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2],
            antialias: quality !== 'low',
          },
        })

        app.graphicsDevice.maxPixelRatio = Math.min(
          window.devicePixelRatio || 1,
          pixelRatioByQuality[quality],
        )
        app.setCanvasFillMode(pc.FILLMODE_NONE)
        app.setCanvasResolution(pc.RESOLUTION_AUTO)
        app.scene.ambientLight = new pc.Color(0.42, 0.45, 0.47)

        const camera = new pc.Entity('SplatReady camera')
        camera.addComponent('camera', {
          clearColor: new pc.Color(0.07, 0.08, 0.08),
          fov: 48,
          nearClip: 0.01,
          farClip: 1000,
        })
        app.root.addChild(camera)

        const light = new pc.Entity('Inspection key light')
        light.addComponent('light', {
          type: 'directional',
          intensity: 1.35,
          color: new pc.Color(0.95, 0.97, 0.92),
        })
        light.setEulerAngles(45, 35, 0)
        app.root.addChild(light)

        const backend = app.graphicsDevice.deviceType as GraphicsBackend
        setMessage(`Loading ${asset.name}`)
        updateMetrics({ backend })

        const controls = createOrbitControls(pc, activeCanvas, camera)
        const resizeObserver = new ResizeObserver(() => {
          const rect = activeCanvas.parentElement?.getBoundingClientRect()
          if (rect && rect.width > 0 && rect.height > 0) {
            app?.resizeCanvas(Math.round(rect.width), Math.round(rect.height))
          }
        })
        resizeObserver.observe(activeCanvas)

        const url = asset.file ? URL.createObjectURL(asset.file) : asset.url
        objectUrl = asset.file ? url : undefined

        if (!url) {
          throw new Error('No preview URL is available for this asset.')
        }

        const filename = asset.file?.name ?? asset.url?.split('/').pop()?.split('?')[0] ?? asset.name

        app.assets.loadFromUrlAndFilename(url, filename, 'gsplat', (err, loadedAsset) => {
          if (destroyed || !app) return

          if (err || !loadedAsset) {
            const rawError = err as unknown
            loadError =
              rawError instanceof Error
                ? rawError.message
                : typeof rawError === 'string'
                  ? rawError
                  : 'PlayCanvas could not load this splat asset.'
            setMessage('Preview failed')
            updateMetrics({
              backend,
              error: loadError,
            })
            return
          }

          const splat = new pc.Entity('Splat asset')
          splat.addComponent('gsplat', {
            asset: loadedAsset,
            unified: true,
          })
          app.root.addChild(splat)
          firstPreviewMs = performance.now() - loadStartedAt
          setMessage('Preview ready')
          updateMetrics({
            backend,
            loadTimeMs: firstPreviewMs,
            firstPreviewMs,
          })
        })

        app.on('update', (dt: number) => {
          controls.update()

          const frameTimeMs = dt * 1000
          if (Number.isFinite(frameTimeMs) && frameTimeMs > 0) {
            frames += 1
            fpsAccum += 1 / dt
            frameSamples = [...frameSamples.slice(-119), frameTimeMs]
          }

          const now = performance.now()
          if (now - lastMetricsAt > 700 && frames > 0) {
            const sorted = [...frameSamples].sort((a, b) => a - b)
            const p95 = sorted[Math.max(0, Math.floor(sorted.length * 0.95) - 1)]

            updateMetrics({
              backend,
              loadTimeMs: firstPreviewMs,
              firstPreviewMs,
              averageFps: fpsAccum / frames,
              frameTimeMs,
              frameTimeP95Ms: p95,
              fileSizeBytes: asset.sizeBytes ?? asset.file?.size,
              gsplats: app?.stats.frame.gsplats,
              triangles: app?.stats.frame.triangles,
              error: loadError,
              warnings: document.hidden ? ['Rendering is paused or reduced while tab is hidden.'] : [],
            })

            lastMetricsAt = now
          }
        })

        const onVisibility = () => {
          if (!app) return
          app.timeScale = document.hidden ? 0 : 1
        }

        document.addEventListener('visibilitychange', onVisibility)
        app.start()

        cleanup = () => {
          document.removeEventListener('visibilitychange', onVisibility)
          resizeObserver.disconnect()
          controls.destroy()
          mouse.detach()
          keyboard.detach()
          touch?.detach()
          app?.destroy()
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl)
          }
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'PlayCanvas runtime could not start.'
        setMessage('Runtime unsupported')
        updateMetrics({
          backend: 'unsupported',
          error: reason,
        })
        app?.destroy()
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl)
        }
      }
    }

    void initialize()

    return () => {
      destroyed = true
      cleanup?.()
    }
  }, [asset, onMetrics, quality])

  return (
    <div className="viewer-shell">
      <canvas ref={canvasRef} aria-label="PlayCanvas Gaussian Splat preview" />
      <div className="viewer-status">
        <span />
        {message}
      </div>
      <div className="viewer-hint">Drag to orbit. Wheel to zoom. Shift-drag to pan.</div>
    </div>
  )
}

function detectBackendSupport(): GraphicsBackend {
  const canvas = document.createElement('canvas')
  if (navigator.gpu) return 'webgpu'
  if (canvas.getContext('webgl2')) return 'webgl2'
  return 'unsupported'
}

function createOrbitControls(
  pc: typeof import('playcanvas'),
  canvas: HTMLCanvasElement,
  camera: PC.Entity,
) {
  let yaw = -35
  let pitch = -10
  let distance = 2.7
  const target = new pc.Vec3(0, 0.05, 0)
  let pointerDown = false
  let panMode = false
  let lastX = 0
  let lastY = 0

  const update = () => {
    pitch = Math.max(-82, Math.min(82, pitch))
    distance = Math.max(0.35, Math.min(14, distance))

    const yawRad = yaw * pc.math.DEG_TO_RAD
    const pitchRad = pitch * pc.math.DEG_TO_RAD
    const x = target.x + Math.sin(yawRad) * Math.cos(pitchRad) * distance
    const y = target.y + Math.sin(pitchRad) * distance
    const z = target.z + Math.cos(yawRad) * Math.cos(pitchRad) * distance

    camera.setPosition(x, y, z)
    camera.lookAt(target)
  }

  const onPointerDown = (event: PointerEvent) => {
    pointerDown = true
    panMode = event.shiftKey
    lastX = event.clientX
    lastY = event.clientY
    canvas.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!pointerDown) return

    const dx = event.clientX - lastX
    const dy = event.clientY - lastY
    lastX = event.clientX
    lastY = event.clientY

    if (panMode || event.shiftKey) {
      target.x -= dx * 0.004 * distance
      target.y += dy * 0.004 * distance
    } else {
      yaw -= dx * 0.25
      pitch -= dy * 0.22
    }
  }

  const onPointerUp = (event: PointerEvent) => {
    pointerDown = false
    canvas.releasePointerCapture(event.pointerId)
  }

  const onWheel = (event: WheelEvent) => {
    event.preventDefault()
    distance *= event.deltaY > 0 ? 1.08 : 0.92
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  update()

  return {
    update,
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('wheel', onWheel)
    },
  }
}
