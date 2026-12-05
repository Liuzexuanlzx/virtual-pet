import { useEffect, useRef, useState } from 'react'
import { PetScene, type Mood, type PetGesture, type PetPreview } from '../three/pet'
import type { FoodType } from '../three/feeding'
import type { AccessoryPos, AccessorySlot, PetCustom } from '../types/pet'

interface Props {
  custom: PetCustom
  mood?: Mood
  reduced?: boolean
  /** still: display only · pet: click to pet + drag to rotate · spin: drag to rotate · accessory: drag moves the accessory */
  mode?: 'still' | 'pet' | 'spin' | 'accessory'
  onPet?: () => void
  onPetGesture?: (gesture: PetGesture, alternate: boolean) => void
  preview?: { kind: PetPreview }
  onAccessoryMove?: (pos: AccessoryPos, slot?: AccessorySlot) => void
  activeAccessorySlot?: AccessorySlot | null
  cameraZoom?: number
  groundShadow?: boolean
  onCameraZoomChange?: (zoom: number) => void
  feeding?: FoodType | null
  cottageLighting?: boolean
  sleeping?: boolean
  roamYaw?: number | null
  walking?: boolean
  className?: string
  label?: string
}

/** A live 3D pet viewport. Rebuilds the model when its custom profile changes. */
export default function PetCanvas({
  custom,
  mood = 'happy',
  reduced = false,
  mode = 'pet',
  onPet,
  onPetGesture,
  preview,
  onAccessoryMove,
  activeAccessorySlot = null,
  cameraZoom = 1,
  groundShadow = true,
  onCameraZoomChange,
  feeding = null,
  cottageLighting = false,
  sleeping = false,
  roamYaw = null,
  walking = false,
  className,
  label,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<PetScene | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const fallbackRef = useRef<HTMLDivElement>(null)
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const interactive = mode !== 'still'

  // The scene owns its initial interactive mode; later mode changes are handled below.
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let s: PetScene
    try {
      s = new PetScene(canvas, interactive, groundShadow)
    } catch (error) {
      console.warn('The pet preview could not start in this browser.', error)
      if (fallbackRef.current) fallbackRef.current.hidden = false
      return
    }
    scene.current = s
    const host = canvas.ownerDocument.defaultView as (Window & typeof globalThis) | null
    const ro = new (host?.ResizeObserver ?? ResizeObserver)(() => {
      const element = box.current
      if (!element) return
      const w = element.clientWidth
      const h = element.clientHeight
      if (w > 2 && h > 2) s.resize(Math.round(w), Math.round(h))
    })
    ro.observe(box.current!)
    const visibility = new (host?.IntersectionObserver ?? IntersectionObserver)(entries => {
      s.setVisible(entries[entries.length - 1].isIntersecting)
    })
    visibility.observe(canvas)
    return () => { visibility.disconnect(); ro.disconnect(); s.dispose(); scene.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { scene.current?.setCustom(custom) }, [custom])
  useEffect(() => { scene.current?.setActiveAccessorySlot(activeAccessorySlot ?? null) }, [activeAccessorySlot])
  useEffect(() => {
    if (activeAccessorySlot && custom.accessories?.[activeAccessorySlot]) {
      scene.current?.setAccessoryPosition(custom.accessories[activeAccessorySlot]!.pos, activeAccessorySlot)
    } else {
      scene.current?.setAccessoryPosition(custom.accessoryPos)
    }
  }, [custom.accessoryPos, custom.accessories, activeAccessorySlot])
  useEffect(() => { scene.current?.setMood(mood) }, [mood])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setSystemReduced(preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])
  useEffect(() => { scene.current?.setReduced(reduced || systemReduced) }, [reduced, systemReduced])
  useEffect(() => { if (scene.current) scene.current.mode = mode }, [mode])
  useEffect(() => { if (scene.current) scene.current.onPet = onPet ?? null }, [onPet])
  useEffect(() => { if (scene.current) scene.current.onPetGesture = onPetGesture ?? null }, [onPetGesture])
  useEffect(() => { if (preview) scene.current?.previewFeedback(preview.kind) }, [preview])
  useEffect(() => { scene.current?.setFeeding(feeding) }, [feeding])
  useEffect(() => { if (scene.current) scene.current.onAccessoryMove = onAccessoryMove ?? null }, [onAccessoryMove])
  useEffect(() => { scene.current?.setCameraZoom(cameraZoom) }, [cameraZoom])
  useEffect(() => { scene.current?.setCottageLighting(cottageLighting, sleeping) }, [cottageLighting, sleeping])
  useEffect(() => { scene.current?.setRoamState(roamYaw, walking) }, [roamYaw, walking])
  useEffect(() => { scene.current?.setFeeding(feeding ?? null) }, [feeding])

  const zoomWheel = onCameraZoomChange ? (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const next = cameraZoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)
    onCameraZoomChange(Math.max(0.65, Math.min(2, next)))
  } : undefined

  return (
    <div ref={box} className={className} role={mode === 'pet' ? 'button' : 'img'} aria-label={label ?? `${custom.name}, a ${custom.species.toLowerCase()} companion`} tabIndex={mode === 'pet' ? 0 : -1} data-webgl-viewport="pet"
      onWheel={zoomWheel}
      onKeyDown={mode === 'pet' ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); scene.current?.pet() } } : undefined}>
      <div ref={fallbackRef} hidden className="absolute inset-0 grid place-items-center bg-[#e9e3d7] p-4 text-center text-[11px] text-[#52645c]">3D preview unavailable on this browser.</div>
      <canvas ref={ref} className={`h-full w-full outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-5px] focus-visible:outline-neutral-800`} />
    </div>
  )
}
