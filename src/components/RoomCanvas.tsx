import { useEffect, useRef } from 'react'
import { RoomScene } from '../three/room'
import type { Mood } from '../three/pet'
import type { DecorItem, PetCustom, RoomTheme } from '../types/pet'
import type { FoodType } from '../three/feeding'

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
  onPet?: () => void
  onDecorMove?: (id: string, x: number, y: number) => void
  onDecorSelect?: (id: string | null) => void
  onDecorBlocked?: () => void
  className?: string
  label?: string
}

/** The 3D room: a little dollhouse diorama with the companion living inside. */
export default function RoomCanvas({ custom, room, mood = 'happy', reduced = false, feeding = null, sleeping = false, decorating = false, theme = 'cozy', wallColor = '#f2efe8', floorTone = 0, onPet, onDecorMove, onDecorSelect, onDecorBlocked, className, label }: Props) {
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
    } catch (error) {
      console.warn('The room preview could not start in this browser.', error)
      if (fallbackRef.current) fallbackRef.current.hidden = false
      return
    }
    scene.current = s
    const ro = new ResizeObserver(() => {
      const element = box.current
      if (!element) return
      const r = element.getBoundingClientRect()
      if (r.width > 2 && r.height > 2) s.resize(Math.round(r.width), Math.round(r.height))
    })
    ro.observe(box.current!)
    return () => { ro.disconnect(); s.dispose(); scene.current = null }
  }, [])

  useEffect(() => { scene.current?.setCustom(custom) }, [custom])
  useEffect(() => { scene.current?.setTheme(theme, wallColor, floorTone) }, [theme, wallColor, floorTone])
  useEffect(() => { scene.current?.setRoom(room) }, [room])
  useEffect(() => { scene.current?.setMood(mood) }, [mood])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => scene.current?.setReduced(reduced || preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [reduced])
  useEffect(() => { scene.current?.setFeeding(feeding) }, [feeding])
  useEffect(() => { scene.current?.setSleeping(sleeping) }, [sleeping])
  useEffect(() => { if (scene.current) scene.current.decorating = decorating }, [decorating])
  useEffect(() => { if (scene.current) scene.current.onPet = onPet ?? null }, [onPet])
  useEffect(() => { if (scene.current) scene.current.onDecorMove = onDecorMove ?? null }, [onDecorMove])
  useEffect(() => { if (scene.current) scene.current.onDecorSelect = onDecorSelect ?? null }, [onDecorSelect])
  useEffect(() => { if (scene.current) scene.current.onDecorBlocked = onDecorBlocked ?? null }, [onDecorBlocked])
  useEffect(() => { if (!decorating) scene.current?.select(null) }, [decorating])

  return (
    <div ref={box} className={className} role="img" aria-label={label ?? `${custom.name}'s little room`} data-testid="room-canvas" data-room-theme={theme} data-webgl-viewport="room">
      <div ref={fallbackRef} hidden className="absolute inset-0 grid place-items-center bg-[#e9e3d7] p-4 text-center text-[11px] text-[#52645c]">3D room unavailable on this browser.</div>
      <canvas ref={ref} className={`h-full w-full outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-5px] focus-visible:outline-neutral-800 ${decorating ? 'cursor-grab active:cursor-grabbing active:data-[decor-blocked]:cursor-not-allowed' : 'cursor-pointer'}`} />
    </div>
  )
}
