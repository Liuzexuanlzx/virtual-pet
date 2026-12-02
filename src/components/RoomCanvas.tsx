import { useEffect, useRef, useState } from 'react'
import { RoomScene } from '../three/room'
import type { Mood } from '../three/pet'
import type { DecorItem, PetCustom, RoomTheme } from '../types/pet'
import type { FoodType } from '../three/feeding'
import { CAPTURE_FRAME } from '../lib/photo'

interface Props {
  custom: PetCustom
  room: DecorItem[]
  mood?: Mood
  reduced?: boolean
  feeding?: FoodType | null
  sleeping?: boolean
  decorating?: boolean
  theme?: RoomTheme
  wallColor?: string
  floorTone?: number
  brightness?: number
  lightweight?: boolean
  onPet?: () => void
  onDecorMove?: (id: string, x: number, y: number) => void
  onDecorSelect?: (id: string | null) => void
  onDecorBlocked?: () => void
  className?: string
  label?: string
}

/** The 3D room: a little dollhouse diorama with the companion living inside. */
export default function RoomCanvas({ custom, room, mood = 'happy', reduced = false, feeding = null, sleeping = false, decorating = false, theme = 'cozy', wallColor = '#f2efe8', floorTone = 0, brightness = 1, lightweight = false, onPet, onDecorMove, onDecorSelect, onDecorBlocked, className, label }: Props) {
  const [attempt, retry] = useState(0)
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<RoomScene | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const fallbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let s: RoomScene
    try {
      s = new RoomScene(canvas)
      if (fallbackRef.current) fallbackRef.current.hidden = true
    } catch (error) {
      console.warn('The room preview could not start in this browser.', error)
      if (fallbackRef.current) fallbackRef.current.hidden = false
      return
    }
    scene.current = s
    const capture = (event: Event) => s.captureFrame((event as CustomEvent<(source: HTMLCanvasElement) => void>).detail)
    canvas.addEventListener(CAPTURE_FRAME, capture)
    const ro = new ResizeObserver(() => {
      const element = box.current
      if (!element) return
      const r = element.getBoundingClientRect()
      if (r.width > 2 && r.height > 2) s.resize(Math.round(r.width), Math.round(r.height))
    })
    ro.observe(box.current!)
    return () => { canvas.removeEventListener(CAPTURE_FRAME, capture); ro.disconnect(); s.dispose(); scene.current = null }
  }, [attempt])

  useEffect(() => {
    if (!scene.current) return
    if (fallbackRef.current) fallbackRef.current.hidden = true
    scene.current.setCustom(custom, () => { if (fallbackRef.current) fallbackRef.current.hidden = false })
  }, [custom, attempt])
  useEffect(() => { scene.current?.setTheme(theme, wallColor, floorTone) }, [theme, wallColor, floorTone, attempt])
  useEffect(() => { scene.current?.setRoom(room) }, [room, attempt])
  useEffect(() => { scene.current?.setMood(mood) }, [mood, attempt])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => scene.current?.setReduced(reduced || preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [reduced, attempt])
  useEffect(() => { scene.current?.setFeeding(feeding) }, [feeding, attempt])
  useEffect(() => { scene.current?.setSleeping(sleeping) }, [sleeping, attempt])
  useEffect(() => { scene.current?.setEnvironment(brightness, lightweight) }, [brightness, lightweight, attempt])
  useEffect(() => { if (scene.current) scene.current.decorating = decorating }, [decorating, attempt])
  useEffect(() => { if (scene.current) scene.current.onPet = onPet ?? null }, [onPet, attempt])
  useEffect(() => { if (scene.current) scene.current.onDecorMove = onDecorMove ?? null }, [onDecorMove, attempt])
  useEffect(() => { if (scene.current) scene.current.onDecorSelect = onDecorSelect ?? null }, [onDecorSelect, attempt])
  useEffect(() => { if (scene.current) scene.current.onDecorBlocked = onDecorBlocked ?? null }, [onDecorBlocked, attempt])
  useEffect(() => { if (!decorating) scene.current?.select(null) }, [decorating])

  return (
    <div ref={box} className={className} role="img" aria-label={label ?? `${custom.name}'s little room`} data-testid="room-canvas" data-room-theme={theme} data-webgl-viewport="room">
      <canvas key={attempt} ref={ref} className={`h-full w-full outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-5px] focus-visible:outline-neutral-800 ${decorating ? 'cursor-grab active:cursor-grabbing active:data-[decor-blocked]:cursor-not-allowed' : 'cursor-pointer'}`} />
      <div ref={fallbackRef} hidden className="absolute inset-0 z-10 bg-[#e9e3d7] p-4 text-center text-sm text-[#52645c]">
        <div className="grid h-full content-center justify-items-center gap-3">
          <img src={`/thumbs/${custom.species}.png`} loading="lazy" alt={custom.name} className="size-28 rounded-2xl object-cover" />
          <p role="status">The 3D room is unavailable.</p>
          <button className="btn-ghost" onClick={() => retry(value => value + 1)}>Retry 3D view</button>
        </div>
      </div>
    </div>
  )
}
