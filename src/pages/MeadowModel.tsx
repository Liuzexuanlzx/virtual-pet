import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { mountMeadowModel } from '../three/meadowModel'
import { mountAlpineModel } from '../three/alpineModel'
import { mountCoastModel } from '../three/coastModel'
import { useTranslation } from '../lib/i18n'
import type { DoodleScene } from '../lib/doodle-scenes'
import type { Animal } from '../lib/doodle'
import type { ParkMeal } from '../lib/doodle-ecosystem'
import { createDoodleResidents } from '../three/doodleResidents'

const mounts: Record<DoodleScene['id'], typeof mountMeadowModel> = {
  'meadow-model': mountMeadowModel,
  'alpine-model': mountAlpineModel,
  'coast-model': mountCoastModel,
}

const sceneAppearance = {
  meadow: { style: 'border-[#bfcfa7] bg-[radial-gradient(ellipse_at_53%_40%,#f7f1dc,#e2e7d6_68%,#d5dfce)]', label: 'Three-dimensional meadow with a windmill and pond' },
  alpine: { style: 'border-[#e4bfa9] bg-[radial-gradient(ellipse_at_58%_28%,#f4d6bc,#e2d3c5_66%,#cbc8c3)]', label: 'Three-dimensional mountain campsite beside a lake' },
  coast: { style: 'border-[#b1cecc] bg-[radial-gradient(ellipse_at_55%_30%,#f7f2da,#e3e9db_70%,#ceded2)]', label: 'Three-dimensional lighthouse coast with chalk cliffs and sea' },
} satisfies Record<DoodleScene['color'], { style: string; label: string }>

type Residents = { animals: Animal[]; still: boolean; onMeal: (event: ParkMeal) => boolean }

export default function MeadowModel({ scene, residents, compact = false }: { scene: DoodleScene; residents?: Residents; compact?: boolean }) {
  const tr = useTranslation()
  const mount = mounts[scene.id]
  const appearance = sceneAppearance[scene.color]
  const canvas = useRef<HTMLCanvasElement>(null)
  const model = useRef<ReturnType<typeof mountMeadowModel> | null>(null)
  const layer = useRef<ReturnType<typeof createDoodleResidents> | null>(null)
  const inputs = useRef({ residents, tr })
  const embedded = !!residents
  const [available, setAvailable] = useState(true)
  useEffect(() => {
    inputs.current = { residents, tr }
    if (!residents) return
    layer.current?.sync(residents.animals, tr, residents.onMeal)
    model.current?.redraw()
  }, [residents, tr])
  const still = residents?.still
  useEffect(() => {
    if (still !== undefined) model.current?.setMotion(!still)
  }, [still])
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = () => {
      model.current?.dispose()
      model.current = null
      layer.current = null
      try {
        model.current = mount(element, preference.matches || !!inputs.current.residents?.still, () => setAvailable(false),
          embedded ? (world, camera, layout) => {
            const population = createDoodleResidents(world, camera, layout)
            const { residents, tr } = inputs.current
            if (residents) population.sync(residents.animals, tr, residents.onMeal)
            layer.current = population
            return population
          } : undefined)
        setAvailable(true)
      } catch {
        setAvailable(false)
      }
    }
    const frame = requestAnimationFrame(start)
    if (!embedded) preference.addEventListener('change', start)
    element.addEventListener('webglcontextrestored', start)
    return () => {
      cancelAnimationFrame(frame)
      preference.removeEventListener('change', start)
      element.removeEventListener('webglcontextrestored', start)
      model.current?.dispose()
      model.current = null
      layer.current = null
    }
  }, [embedded, mount])
  return <section className="mx-auto max-w-6xl space-y-3" aria-labelledby={scene.id + '-heading'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {compact ? <span id={scene.id + '-heading'} className="sr-only">{tr(scene.title)}</span> : embedded
        ? <h2 id={scene.id + '-heading'} className="font-display text-2xl">{tr(scene.title)}</h2>
        : <h1 id={scene.id + '-heading'} className="font-display text-4xl md:text-5xl">{tr(scene.title)}</h1>}
      <button type="button" className="btn-ghost park-icon-button" aria-label="Reset view" title="Reset view"
        disabled={!available} onClick={() => model.current?.reset()}>
        <RotateCcw aria-hidden="true" size={18} />
      </button>
    </div>
    <div className={`relative aspect-[1.12] overflow-hidden rounded-3xl border sm:aspect-[1.65] ${appearance.style}`}>
      <canvas ref={canvas} role="img" aria-label={appearance.label}
        className="block size-full touch-none cursor-grab active:cursor-grabbing" />
      {!available && <p role="status" className="absolute inset-0 grid place-content-center p-4 text-center text-[#293a30]">WebGL is unavailable. Enable hardware acceleration or try another browser.</p>}
    </div>
    <p className="text-sm text-muted-foreground">Drag to rotate. Scroll or pinch to zoom.</p>
  </section>
}
