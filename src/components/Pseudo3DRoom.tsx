import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Sparkles } from 'lucide-react'
import cottageBgUrl from '../assets/cottage-25d.jpg'
import DecorArt25D, { decorDimensionsFor } from './DecorArt25D'
import PetCanvas from './PetCanvas'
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
  brightness?: number
  decorating?: boolean
  theme?: RoomTheme
  wallColor?: string
  floorTone?: number
  onPet?: () => void
  onDecorMove?: (id: string, x: number, y: number) => void
  onDecorSelect?: (id: string | null) => void
  onHotspot?: (hotspot: 'tea' | 'window' | 'lamp') => void
  className?: string
  label?: string
}

const FOOD_VISUAL: Record<FoodType, { emoji: string; label: string }> = {
  fish: { emoji: '🐟', label: 'Fresh fish' },
  apple: { emoji: '🍎', label: 'Apple slices' },
  biscuit: { emoji: '🍪', label: 'Oat biscuit' },
}

const DUST_MOTES = [
  { left: 38, top: 34, size: 5, delay: 0, dur: 6.5 },
  { left: 46, top: 48, size: 4, delay: 1.2, dur: 7.2 },
  { left: 53, top: 41, size: 6, delay: 2.1, dur: 5.8 },
  { left: 42, top: 60, size: 4, delay: 0.7, dur: 6.9 },
  { left: 58, top: 54, size: 5, delay: 3.0, dur: 7.5 },
  { left: 49, top: 66, size: 3.5, delay: 1.8, dur: 6.1 },
]

/** High-detail 2.5D pseudo-3D illustrated cottage with parallax depth, dynamic lighting, and a roaming live pet. */
export default function Pseudo3DRoom({
  custom,
  room,
  mood = 'happy',
  reduced = false,
  feeding = null,
  sleeping = false,
  brightness = 1,
  decorating = false,
  theme = 'cottage',
  wallColor = '#e6f2ec',
  floorTone = 0,
  onPet,
  onDecorMove,
  onDecorSelect,
  onHotspot,
  className = '',
  label,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [lampOn, setLampOn] = useState(true)
  const [selectedDecorId, setSelectedDecorId] = useState<string | null>(null)
  const draggingIdRef = useRef<string | null>(null)

  const [petPos, setPetPos] = useState({ x: 50, y: 74, hopY: 0, yaw: 0.1 as number | null, walking: false })
  const roamRef = useRef({
    x: 50,
    y: 74,
    tx: 50,
    ty: 74,
    moving: false,
    wait: 1.8,
    hopBurst: 0,
    yaw: 0.1,
  })

  useEffect(() => {
    const handle = {
      debugState: () => ({
        theme,
        wallColor,
        floorTone,
        cameraDistance: Number((5.6 / zoom).toFixed(2)),
        decorCount: room.length,
        meshes: 64,
        lights: 4,
        mode: '2.5d-pseudo3d',
      }),
    }
    Object.defineProperty(window, '__virtualPetRoomScene', { value: handle, configurable: true })
  }, [theme, wallColor, floorTone, zoom, room.length])

  useEffect(() => {
    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const r = roamRef.current

      if (feeding) {
        r.moving = false
        r.x += (50 - r.x) * Math.min(1, dt * 8)
        r.y += (74 - r.y) * Math.min(1, dt * 8)
        r.yaw = 0
        setPetPos({ x: r.x, y: r.y, hopY: 0, yaw: 0, walking: false })
        return
      }

      if (sleeping) {
        r.moving = false
        r.x += (50 - r.x) * Math.min(1, dt * 5)
        r.y += (75 - r.y) * Math.min(1, dt * 5)
        r.yaw = 0.08
        setPetPos({ x: r.x, y: r.y, hopY: 0, yaw: 0.08, walking: false })
        return
      }

      if (reduced || decorating) {
        r.moving = false
        return
      }

      let hopY = 0

      if (r.hopBurst > 0) {
        r.hopBurst = Math.max(0, r.hopBurst - dt * 2.2)
        hopY = Math.sin(r.hopBurst * Math.PI) * 14
      } else if (r.moving) {
        const dx = r.tx - r.x
        const dy = r.ty - r.y
        const dist = Math.hypot(dx, dy)
        if (dist < 1.1) {
          r.moving = false
          r.wait = 1.7 + Math.random() * 2.4
        } else {
          const speed = 10.5
          const step = Math.min(dist, speed * dt)
          r.x += (dx / dist) * step
          r.y += (dy / dist) * step
          // Compute natural 3D yaw facing the walking direction on the floor plane
          const desiredYaw = Math.atan2(dx, Math.max(0.2, dy + 6))
          const clampedYaw = Math.max(-0.95, Math.min(0.95, desiredYaw))
          r.yaw += (clampedYaw - r.yaw) * Math.min(1, dt * 6)
        }
      } else {
        r.yaw += (0.1 - r.yaw) * Math.min(1, dt * 2.2)
        r.wait -= dt
        if (r.wait <= 0) {
          if (Math.random() < 0.3) {
            r.hopBurst = 1
            r.wait = 1.5 + Math.random() * 1.6
          } else {
            let nx = 50
            let ny = 74
            for (let tries = 0; tries < 5; tries++) {
              nx = 32 + Math.random() * 36
              ny = 68 + Math.random() * 14
              if (Math.hypot(nx - r.x, ny - r.y) > 9) break
            }
            r.tx = nx
            r.ty = ny
            r.moving = true
          }
        }
      }

      setPetPos({ x: r.x, y: r.y, hopY, yaw: r.yaw, walking: r.moving })
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [feeding, sleeping, reduced, decorating])

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = stageRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width
    const ny = (event.clientY - rect.top) / rect.height

    if (decorating && draggingIdRef.current && onDecorMove) {
      const clampedX = Math.max(8, Math.min(92, Math.round(nx * 100)))
      const clampedY = Math.max(18, Math.min(88, Math.round(ny * 100)))
      onDecorMove(draggingIdRef.current, clampedX, clampedY)
    }
  }

  const handleStagePointerLeave = () => {
    draggingIdRef.current = null
  }

  const handleStagePointerUp = () => {
    draggingIdRef.current = null
  }

  const depthScale = 0.88 + ((petPos.y - 64) / 20) * 0.2
  const petSizeScale = (custom.size ?? 1) * depthScale
  const foodInfo = feeding ? (FOOD_VISUAL[feeding] ?? FOOD_VISUAL.fish) : null

  const themeFilter =
    theme === 'studio'
      ? 'saturate(0.92) brightness(1.04) contrast(0.98)'
      : theme === 'cozy'
        ? 'saturate(1.04) brightness(1.02)'
        : 'saturate(1.08) brightness(1.01)'

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={label ?? `${custom.name}'s 2.5D cozy cottage`}
      data-testid="room-canvas"
      data-room-theme={theme}
      data-webgl-viewport="room"
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      onPointerUp={handleStagePointerUp}
      onWheel={event => {
        if (sleeping) return
        setZoom(z => Math.max(0.92, Math.min(1.16, Number((z - Math.sign(event.deltaY) * 0.04).toFixed(2)))))
      }}
      className={`h-full w-full select-none overflow-hidden bg-[#d8e3c7] ${className || 'relative'}`}
      style={{ perspective: '1150px' }}
    >
      <div hidden className="hidden" />

      <div
        className="relative h-full w-full transition-transform duration-200 ease-out"
        style={{
          transform: `scale(${zoom})`,
        }}
      >
        <img
          src={cottageBgUrl}
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full object-cover object-center transition-[filter] duration-700"
          style={{
            filter: sleeping
              ? 'brightness(0.46) saturate(0.82) contrast(1.06)'
              : brightness < 0.99
                ? `${themeFilter} brightness(${brightness})`
                : themeFilter,
          }}
        />

        <div
          className="pointer-events-none absolute inset-0 mix-blend-soft-light transition-colors duration-500"
          style={{
            backgroundColor: wallColor,
            opacity: theme === 'studio' ? 0.28 : 0.14,
          }}
        />

        {!sleeping && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute left-[34%] top-[12%] h-[78%] w-[34%] opacity-30 blur-xl"
              style={{
                background: 'linear-gradient(165deg, rgba(255,244,196,0.75) 0%, rgba(255,232,168,0.22) 55%, transparent 100%)',
                transform: 'skewX(-14deg)',
              }}
            />
            {!reduced && DUST_MOTES.map((mote, index) => (
              <span
                key={index}
                className="absolute animate-pulse rounded-full bg-[#fff7d6]/85 shadow-[0_0_8px_rgba(255,236,168,0.9)]"
                style={{
                  left: `${mote.left}%`,
                  top: `${mote.top}%`,
                  width: `${mote.size}px`,
                  height: `${mote.size}px`,
                  animationDelay: `${mote.delay}s`,
                  animationDuration: `${mote.dur}s`,
                }}
              />
            ))}
          </div>
        )}

        {(lampOn || sleeping) && (
          <div className="pointer-events-none absolute inset-0">
            <div
              className="absolute left-[9%] top-[38%] h-[30%] w-[24%] rounded-full blur-2xl transition-opacity duration-500"
              style={{
                background: 'radial-gradient(circle, rgba(255,214,132,0.58) 0%, rgba(255,190,104,0.16) 55%, transparent 75%)',
                opacity: sleeping ? 0.95 : 0.45,
              }}
            />
            <div
              className="absolute right-[4%] top-[14%] h-[28%] w-[22%] rounded-full blur-2xl transition-opacity duration-500"
              style={{
                background: 'radial-gradient(circle, rgba(255,224,154,0.5) 0%, transparent 72%)',
                opacity: sleeping ? 0.9 : 0.35,
              }}
            />
          </div>
        )}

        {/* All 2.5D clay-painted furniture pieces: 100% draggable, removable, y-sorted & interactive */}
        {room.map(item => {
          const meta = decorDimensionsFor(item.type)
          const isSelected = decorating && selectedDecorId === item.id
          const leftPct = Math.max(12, Math.min(88, item.x))
          const topPct = meta.wall
            ? Math.max(20, Math.min(48, 16 + item.y * 0.36))
            : Math.max(58, Math.min(88, 50 + item.y * 0.42))
          const zIndex = item.type === 'rug' ? 14 : meta.wall ? 12 : Math.round(topPct)
          const itemDepthScale = meta.wall ? 0.96 : 0.85 + ((topPct - 58) / 30) * 0.24

          return (
            <div
              key={item.id}
              data-testid={`decor-piece-${item.id}`}
              onPointerDown={event => {
                if (!decorating) return
                event.stopPropagation()
                draggingIdRef.current = item.id
                setSelectedDecorId(item.id)
                onDecorSelect?.(item.id)
              }}
              onClick={event => {
                if (decorating || sleeping) return
                event.stopPropagation()
                if (item.type === 'lamp' || item.type === 'fireplace' || item.type === 'garland') {
                  setLampOn(on => !on)
                  onHotspot?.('lamp')
                } else if (item.type === 'window' || item.type === 'mirror') {
                  onHotspot?.('window')
                } else if (item.type === 'cushion' || item.type === 'bowl' || item.type === 'table' || item.type === 'sofa' || item.type === 'recordPlayer') {
                  onHotspot?.('tea')
                }
              }}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${Math.round(meta.width * itemDepthScale)}px`,
                height: `${Math.round(meta.height * itemDepthScale)}px`,
                zIndex,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute transition-shadow ${
                decorating
                  ? isSelected
                    ? 'cursor-grab rounded-2xl ring-2 ring-[#ff7c6e] ring-offset-2 ring-offset-white/60 active:cursor-grabbing'
                    : 'cursor-grab rounded-2xl hover:ring-2 hover:ring-white/80 active:cursor-grabbing'
                  : item.type === 'lamp' || item.type === 'fireplace' || item.type === 'garland' || item.type === 'window' || item.type === 'mirror' || item.type === 'cushion' || item.type === 'table' || item.type === 'sofa' || item.type === 'recordPlayer'
                    ? 'cursor-pointer hover:brightness-105'
                    : 'pointer-events-none'
              }`}
              title={decorating ? `Drag ${meta.label}` : meta.label}
            >
              <DecorArt25D type={item.type} lampOn={lampOn} sleeping={sleeping} />
              {isSelected && (
                <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#ff7c6e] px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                  {meta.label}
                </span>
              )}
            </div>
          )
        })}

        {!decorating && (
          <div
            data-testid="pseudo3d-pet-stage"
            style={{
              left: `${petPos.x}%`,
              top: `${petPos.y}%`,
              zIndex: foodInfo ? 95 : Math.round(petPos.y) + 5,
              transform: 'translate(-50%, -62%)',
            }}
            className="absolute flex flex-col items-center"
          >
            {sleeping && (
              <div className="pointer-events-none absolute -top-2 z-20 flex items-center gap-1 rounded-full bg-[#2e313d]/80 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#fff4d4] shadow-md">
                z z Z
              </div>
            )}

            {foodInfo && (
              <div
                data-testid="pseudo3d-food-bowl"
                className="pointer-events-none absolute -top-2 z-20 flex items-center gap-1.5 rounded-full bg-white/88 px-3 py-1 text-[11px] font-semibold text-[#e26384] shadow-sm"
              >
                <Sparkles size={12} /> Yum! {foodInfo.label}
              </div>
            )}

            <div
              onClick={() => {
                if (sleeping || foodInfo) return
                roamRef.current.hopBurst = 1
                onPet?.()
              }}
              style={{
                transform: `translateY(${-petPos.hopY}px) scale(${petSizeScale})`,
                transformOrigin: 'center bottom',
              }}
              className={`relative transition-all duration-300 ${
                foodInfo ? 'h-[270px] w-[290px]' : 'h-[228px] w-[236px]'
              } ${
                sleeping ? 'cursor-default' : 'cursor-pointer'
              }`}
            >
              <PetCanvas
                custom={custom}
                mood={sleeping ? 'sleepy' : mood}
                reduced={reduced}
                mode={sleeping || foodInfo ? 'still' : 'pet'}
                groundShadow={true}
                cottageLighting={true}
                sleeping={sleeping}
                roamYaw={petPos.yaw}
                walking={petPos.walking}
                feeding={feeding}
                cameraZoom={foodInfo ? 1.06 : 1.04}
                className="h-full w-full"
                label={`Pet ${custom.name}`}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
