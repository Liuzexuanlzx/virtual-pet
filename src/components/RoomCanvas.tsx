import { useEffect, useRef } from 'react'
import { RoomScene } from '../three/room'
import type { Mood } from '../three/pet'
import type { DecorItem, PetCustom } from '../types/pet'
import type { FoodType } from '../three/feeding'

interface Props {
  custom: PetCustom
  room: DecorItem[]
  mood?: Mood
  reduced?: boolean
  feeding?: FoodType | null
  sleeping?: boolean
  decorating?: boolean
  onPet?: () => void
  onDecorMove?: (id: string, x: number, y: number) => void
  onDecorSelect?: (id: string | null) => void
  className?: string
  label?: string
}

/** The 3D room: a little dollhouse diorama with the companion living inside. */
export default function RoomCanvas({ custom, room, mood = 'happy', reduced = false, feeding = null, sleeping = false, decorating = false, onPet, onDecorMove, onDecorSelect, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<RoomScene | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const s = new RoomScene(canvas)
    scene.current = s
    const ro = new ResizeObserver(() => {
      const r = box.current!.getBoundingClientRect()
      if (r.width > 2 && r.height > 2) s.resize(Math.round(r.width), Math.round(r.height))
    })
    ro.observe(box.current!)
    return () => { ro.disconnect(); s.dispose(); scene.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { scene.current?.setCustom(custom) }, [custom])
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
  useEffect(() => { if (!decorating) scene.current?.select(null) }, [decorating])

  return (
    <div ref={box} className={className} role="img" aria-label={label ?? `${custom.name}'s little room`}>
      <canvas ref={ref} className={`h-full w-full outline-none ${decorating ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`} />
    </div>
  )
}
