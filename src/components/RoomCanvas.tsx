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
  hungry?: boolean
  sleeping?: boolean
  energy?: number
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
export default function RoomCanvas({ custom, room, mood = 'happy', reduced = false, feeding = null, hungry = false, sleeping = false, energy = 100, decorating = false, theme = 'cozy', wallColor = '#f2efe8', floorTone = 0, brightness = 1, lightweight = false, onPet, onDecorMove, onDecorSelect, onDecorBlocked, className, label }: Props) {
  const [attempt, retry] = useState(0)
  const [parallax, setParallax] = useState({ x: 0, y: 0 })
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<RoomScene | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const fallbackRef = useRef<HTMLDivElement>(null)
  const initialThemeRef = useRef({ theme, wallColor, floorTone })
  initialThemeRef.current = { theme, wallColor, floorTone }
  const isDollhouse = theme === 'dollhouse'
  const isIllustrated = theme === 'illustrated'
  const renderKey = `${attempt}-${isIllustrated ? '25d' : '3d'}`

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let s: RoomScene
    try {
      s = new RoomScene(canvas, initialThemeRef.current)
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
  }, [attempt, isIllustrated])

  const customKey = JSON.stringify(custom)
  const roomKey = JSON.stringify(room)
  const lastCustomKey = useRef('')
  const lastRoomKey = useRef('')
  const latestCustom = useRef(custom)
  const latestRoom = useRef(room)
  latestCustom.current = custom
  latestRoom.current = room

  useEffect(() => {
    lastCustomKey.current = ''
    lastRoomKey.current = ''
  }, [attempt, isIllustrated])

  useEffect(() => {
    if (!scene.current) return
    if (lastCustomKey.current === customKey) return
    lastCustomKey.current = customKey
    if (fallbackRef.current) fallbackRef.current.hidden = true
    scene.current.setCustom(latestCustom.current, () => { if (fallbackRef.current) fallbackRef.current.hidden = false })
  }, [customKey, attempt, isIllustrated])
  useEffect(() => { scene.current?.setTheme(theme, wallColor, floorTone) }, [theme, wallColor, floorTone, attempt, isIllustrated])
  useEffect(() => {
    if (!scene.current) return
    if (lastRoomKey.current === roomKey) return
    lastRoomKey.current = roomKey
    scene.current.setRoom(latestRoom.current)
  }, [roomKey, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.hungry = hungry }, [hungry, attempt, isIllustrated])
  useEffect(() => { scene.current?.setMood(mood) }, [mood, attempt, isIllustrated])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => scene.current?.setReduced(reduced || preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [reduced, attempt, isIllustrated])
  useEffect(() => { scene.current?.setFeeding(feeding) }, [feeding, attempt, isIllustrated])
  useEffect(() => { scene.current?.setSleeping(sleeping) }, [sleeping, attempt, isIllustrated])
  useEffect(() => { scene.current?.setEnergy(energy) }, [energy, attempt, isIllustrated])
  useEffect(() => { scene.current?.setEnvironment(brightness, lightweight) }, [brightness, lightweight, theme, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.decorating = decorating }, [decorating, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.onPet = onPet ?? null }, [onPet, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.onDecorMove = onDecorMove ?? null }, [onDecorMove, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.onDecorSelect = onDecorSelect ?? null }, [onDecorSelect, attempt, isIllustrated])
  useEffect(() => { if (scene.current) scene.current.onDecorBlocked = onDecorBlocked ?? null }, [onDecorBlocked, attempt, isIllustrated])
  useEffect(() => { if (!decorating) scene.current?.select(null) }, [decorating])

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isIllustrated || reduced) return
    const rect = box.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    setParallax({ x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) })
  }

  const handlePointerLeave = () => {
    if (isIllustrated) setParallax({ x: 0, y: 0 })
  }

  const effectiveBrightness = sleeping ? brightness * 0.58 : brightness
  const nightFilter = effectiveBrightness < 0.6
    ? 'brightness(0.68) saturate(0.86) hue-rotate(-8deg)'
    : effectiveBrightness < 0.85
      ? 'brightness(0.9) sepia(0.16) saturate(1.08)'
      : 'brightness(1.0) saturate(1.02)'

  return (
    <div
      ref={box}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`${className ?? ''} overflow-hidden ${isDollhouse ? 'bg-[#f6efe7]' : ''}`}
      role="img"
      aria-label={label ?? `${custom.name}'s little room`}
      data-testid="room-canvas"
      data-room-theme={theme}
      data-webgl-viewport="room"
      style={{ perspective: isIllustrated ? '1000px' : undefined }}
    >
      {isIllustrated && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 transition-transform duration-300 ease-out will-change-transform"
          style={{
            transform: `translate3d(${(-parallax.x * 8).toFixed(1)}px, ${(-parallax.y * 5).toFixed(1)}px, 0) rotateY(${(parallax.x * 1.2).toFixed(2)}deg) rotateX(${(-parallax.y * 0.9).toFixed(2)}deg) scale(${isDollhouse ? '1.03' : '1.05'})`,
          }}
        >
          <img
            src={isDollhouse ? '/rooms/french-cream-dollhouse.jpg' : '/rooms/cozy-25d-room.jpg'}
            alt=""
            className={`h-full w-full transition-[filter] duration-700 ${isDollhouse ? 'object-cover object-[50%_54%]' : 'object-cover object-[50%_72%]'}`}
            style={{ filter: nightFilter }}
          />
          {/* Porchlit 2D sunbeam overlay — keep mounted and fade opacity so Day/Dusk/Night never snaps */}
          <img
            src="/art/porchlit/sunbeam.webp"
            alt=""
            className={`pointer-events-none absolute -top-10 h-[85%] w-[62%] object-cover mix-blend-screen transition-opacity duration-500 ${isDollhouse ? 'right-[8%]' : 'left-[2%]'} ${brightness >= 0.6 && !sleeping ? (isDollhouse ? 'opacity-35' : 'opacity-40') : 'opacity-0'}`}
          />
          {/* Delicate 2D blush butterfly accent drifting near the sunlit window */}
          <img
            src="/art/porchlit/butterfly-blush-open.webp"
            alt=""
            className={`pointer-events-none absolute h-7 w-7 drop-shadow-sm transition-opacity duration-500 ${isDollhouse ? 'right-[24%] top-[26%]' : 'left-[22%] top-[28%]'} ${reduced ? '' : 'animate-bounce'} ${brightness >= 0.6 && !sleeping ? 'opacity-80' : 'opacity-0'}`}
            style={{ animationDuration: '4.5s' }}
          />
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${effectiveBrightness < 0.6 ? 'opacity-100' : 'opacity-0'}`}
            style={{
              background: isDollhouse
                ? 'radial-gradient(circle at 44% 36%, rgba(255, 220, 158, 0.38) 0%, rgba(255, 206, 130, 0.12) 22%, rgba(28, 34, 56, 0.34) 72%)'
                : 'radial-gradient(circle at 79% 46%, rgba(255, 222, 150, 0.34) 0%, rgba(255, 206, 120, 0.08) 22%, rgba(24, 34, 58, 0.36) 72%)',
            }}
          />
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${effectiveBrightness >= 0.6 && effectiveBrightness < 0.85 ? 'opacity-100' : 'opacity-0'}`}
            style={{
              background: 'linear-gradient(125deg, rgba(255, 196, 122, 0.22) 0%, rgba(255, 168, 118, 0.08) 55%, rgba(120, 88, 118, 0.12) 100%)',
            }}
          />
        </div>
      )}
      <canvas key={renderKey} ref={ref} style={{ transform: 'translateZ(0)' }} className={`relative z-10 h-full w-full outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-5px] focus-visible:outline-neutral-800 ${decorating ? 'cursor-grab active:cursor-grabbing active:data-[decor-blocked]:cursor-not-allowed' : 'cursor-pointer'}`} />
      <div ref={fallbackRef} hidden className="absolute inset-0 z-20 bg-[#e9e3d7] p-4 text-center text-sm text-[#52645c]">
        <div className="grid h-full content-center justify-items-center gap-3">
          <img src={`/thumbs/${custom.species}.png`} loading="lazy" alt={custom.name} className="size-28 rounded-2xl object-cover" />
          <p role="status">The cottage preview could not load right now.</p>
          <button className="btn-ghost" onClick={() => retry(value => value + 1)}>Try again</button>
        </div>
      </div>
    </div>
  )
}
