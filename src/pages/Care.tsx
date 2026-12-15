import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { Link } from 'react-router'
import {
  AppWindow,
  Apple,
  Armchair,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BedDouble,
  BookImage,
  BookMarked,
  Camera,
  Check,
  CircleDot,
  Cookie,
  Download,
  Fish,
  Flower2,
  Frame,
  Heart,
  Home,
  LampFloor,
  Laptop,
  Moon,
  Pin,
  RotateCcw,
  RotateCw,
  Sparkles,
  SquareDashed,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Undo2,
  Utensils,
  X,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import NudgeControls from '../components/NudgeControls'
import RoomCanvas from '../components/RoomCanvas'
import NamedPresets from '../components/NamedPresets'
import CottageAiMessenger from '../components/CottageAiMessenger'
import JourneyGuide from '../components/JourneyGuide'
import { savePreset } from '../lib/presets'
import { emitPetCareEvent } from '../lib/aiProvider'
import { saveScenePhoto } from '../lib/photo'
import { playSound } from '../lib/sound'
import { usePet } from '../lib/store'
import { isHungry } from '../lib/hunger'
import { recordRest, useCarePreferences, writeCarePreferences } from '../lib/care-preferences'
import { DECOR_CATALOG, DEFAULT_ROOM, FOODS } from '../types/pet'
import { FLOOR_THEMES, WALL_COLORS } from '../three/desktopRoom'
import { creamLabel, creamFree, visibleRoom, canRotateRoomDecor, isRoomDecorPositionFree } from '../three/room'
import { useWorldDiscovery } from '../world/useWorldDiscovery'
import { WORLD_ZONES } from '../world/worldData'
import type { DecorItem, DecorType } from '../types/pet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const FOOD_ICON = { fish: Fish, apple: Apple, biscuit: Cookie }
const DECOR_ICON: Record<DecorType, typeof Armchair> = {
  rug: SquareDashed,
  plant: Flower2,
  lamp: LampFloor,
  bed: BedDouble,
  cushion: Armchair,
  bowl: Utensils,
  ball: CircleDot,
  shelf: BookMarked,
  window: AppWindow,
  poster: Frame,
}
const FOOD_TINT = {
  fish: 'ui-gradient-sec',
  apple: 'ui-gradient-alt',
  biscuit: 'ui-gradient-cta',
} as const
type Food = (typeof FOODS)[number]

export default function Care() {
  const tr = useTranslation()
  const { state, update, feed, addDecor, moveDecor, removeDecor } = usePet()
  const preferences = useCarePreferences()
  const roomFrame = useRef<HTMLDivElement>(null)
  const [photoMode, setPhotoMode] = useState(false)
  const [localHour, setLocalHour] = useState(() => new Date().getHours())
  useEffect(() => {
    const timer = window.setInterval(() => setLocalHour(new Date().getHours()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const roomLight = preferences.roomLight === 'auto'
    ? (localHour < 6 || localHour >= 21 ? 'night' : localHour >= 17 ? 'dusk' : 'day')
    : preferences.roomLight
  const { discovered } = useWorldDiscovery()
  const [, refreshHunger] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => refreshHunger(value => value + 1), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  const hungry = isHungry(state.lastFedAt)
  const exhausted = state.energy <= 0
  const sleeping = state.sleeping || exhausted
  // Gently recover energy while curled up sleeping in the room
  useEffect(() => {
    if (!sleeping || state.energy >= 100) return
    const timer = window.setInterval(() => {
      update(s => {
        if (s.sleeping || s.energy <= 0) {
          s.energy = Math.min(100, s.energy + 2)
        }
        return s
      })
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [sleeping, state.energy, update])
  const toggleRest = () => {
    if (feedingBusy.current) return
    if (!sleeping) recordRest()
    setDecorating(prev => (prev ? false : prev))
    setSelectedDecor(prev => (prev !== null ? null : prev))
    setHearts(prev => (prev.length ? [] : prev))
    update(s => {
      if (s.sleeping || s.energy <= 0) {
        s.sleeping = false
        s.energy = Math.min(100, Math.max(35, s.energy + 25))
      } else {
        s.sleeping = true
      }
      return s
    })
    if (sleeping) emitPetCareEvent('wake')
  }
  const [foodOpen, setFoodOpen] = useState(false)
  const [eating, setEating] = useState<Food | null>(null)
  const feedingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const feedingBusy = useRef(false)
  useEffect(() => () => {
    if (feedingTimer.current) clearTimeout(feedingTimer.current)
  }, [])

  const startFeeding = (food: Food) => {
    if (feedingBusy.current || sleeping) return
    feedingBusy.current = true
    playSound(preferences.interactionSounds, state.quiet, 'feed')
    setFoodOpen(false)
    setDecorating(false)
    setEating(food)
    feedingTimer.current = setTimeout(() => {
      feed(food.gain)
      setEating(null)
      feedingBusy.current = false
      feedingTimer.current = null
      emitPetCareEvent('feed', food.name)
    }, 3000)
  }
  const [decorating, setDecorating] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [confirmRoomReset, setConfirmRoomReset] = useState(false)
  const [selectedDecor, setSelectedDecor] = useState<string | null>(null)
  const [wallPreview, setWallPreview] = useState<{ id: string; wall: 'left' | 'back' } | null>(null)
  const [decorHistory, setDecorHistory] = useState<DecorItem[][]>([])
  const cream = state.roomTheme === 'dollhouse'
  const pieces = visibleRoom(state.room,state.roomTheme)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    if (!blocked) return
    const timer = setTimeout(() => setBlocked(false), 1600)
    return () => clearTimeout(timer)
  },[blocked])
  const rememberRoom = () => setDecorHistory(history => [...history, structuredClone(state.room)])
  const addRoomItem = (type: DecorType) => {
    if (cream) {
      const id = 'd-' + crypto.randomUUID()
      const spots = [74, 26, 86, 14, 62, 38, 50]
      const free = spots.flatMap(y => spots.map(x => ({id,type,x,y}))).find(item => creamFree(pieces,item))
      if (!free) return showBlockedPlacement()
      rememberRoom()
      update(s => { s.room.push(free); return s })
      setSelectedDecor(id)
    } else { rememberRoom(); setSelectedDecor(addDecor(type)) }
    emitPetCareEvent('decor', `placed a new ${type}`)
  }
  const showBlockedPlacement = () => setBlocked(true)
  const moveRoomItem = (id: string, x: number, y: number) => {
    const item = pieces.find(item => item.id === id)
    const nextX = Math.max(2, Math.min(cream ? 98 : 92, x))
    const nextY = Math.max(2, Math.min(cream ? 98 : 92, y))
    if (!item || (item.x === nextX && item.y === nextY)) return
    if (!(cream ? creamFree : isRoomDecorPositionFree)(pieces, { ...item, x: nextX, y: nextY })) {
      showBlockedPlacement()
      return
    }
    rememberRoom()
    if (cream) {
      update(s => {
        const target = s.room.find(d => d.id === id)
        if (target) Object.assign(target, {x:nextX, y:nextY})
        else s.room.push({id, type:item.type, x:nextX, y:nextY})
        return s
      })
    } else moveDecor(id, nextX, nextY)
    playSound(preferences.interactionSounds, state.quiet, 'snap')
  }
  const rotateRoomItem = (item: DecorItem) => {
    const quarterTurns = (((item.quarterTurns ?? 0) + 1) % 4) || undefined
    if (cream && !creamFree(pieces,{...item,quarterTurns})) return showBlockedPlacement()
    rememberRoom()
    update(current => {
      const target = current.room.find(decor => decor.id === item.id)
      if (target) target.quarterTurns = quarterTurns
      else if (creamLabel(item.id)) current.room.push({ ...item, quarterTurns })
      return current
    })
  }
  const nudgeRoomItem = (id: string, dx: number, dy: number) => {
    const item = pieces.find(candidate => candidate.id === id)
    if (!item) return
    moveRoomItem(id, item.x + dx * 2, item.y + dy * 2)
  }
  const undoDecor = () => {
    const previous = decorHistory.at(-1)
    if (!previous) return
    update(s => { s.room = structuredClone(previous); return s })
    setDecorHistory(history => history.slice(0, -1))
    setSelectedDecor(null)
  }
  const resetRoom = () => {
    rememberRoom()
    update(s => { s.room = structuredClone(DEFAULT_ROOM); return s })
    setDecorating(true)
    setSelectedDecor(null)
    setConfirmRoomReset(false)
  }
  const [hearts, setHearts] = useState<number[]>([])

  const petIt = () => {
    playSound(preferences.interactionSounds, state.quiet, 'pet')
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    emitPetCareEvent('pet')
  }

  const selectedItem = pieces.find(r => r.id === selectedDecor)
  const previewWall = wallPreview && wallPreview.id === selectedDecor ? wallPreview : null
  const displayRoom = previewWall
    ? state.room.map(item => item.id === previewWall.id ? { ...item, wall: previewWall.wall } : item)
    : state.room
  const pieceName = (item: DecorItem) => creamLabel(item.id) ?? tr(DECOR_CATALOG.find(d => d.type === item.type)?.name ?? item.type)
  const selectedName = selectedItem ? pieceName(selectedItem) : ''
  const is25DRoom = state.roomTheme === 'dollhouse' || state.roomTheme === 'illustrated'
  const availableDecorCatalog = is25DRoom
    ? DECOR_CATALOG.filter(d => !['window', 'shelf', 'poster'].includes(d.type))
    : DECOR_CATALOG

  return (
    <div className="home-page space-y-4">
      {showGuide && (
        <JourneyGuide
          petName={state.custom.name}
          onboarding={state.onboarding}
          feedDisabled={sleeping || !!eating}
          review={showGuide && !!state.onboarding.completedAt}
          onFeed={() => setFoodOpen(true)}
          onDismiss={() => {
            setShowGuide(false)
            update(s => { s.onboarding.completedAt ??= Date.now(); return s })
          }}
        />
      )}
      {/* ——— Porchlit-inspired Full-Width Serene Cottage Stage ——— */}
      <div className="space-y-4">
        <section className="card-soft relative flex min-w-0 flex-col overflow-hidden rounded-[30px] border border-white/80 bg-[#f6efe7]" aria-label={`${state.custom.name}’s room`}>
          <CottageAiMessenger
            hideBubble={decorating || sleeping}
            pet={{
              custom: state.custom,
              fullness: state.fullness,
              energy: state.energy,
              sleeping,
              hungry,
              roomTheme: state.roomTheme,
              decorCount: state.room.length,
            }}
            stage={
              <div ref={roomFrame} className="cottage-stage relative isolate bg-[#f6efe7]">
                <RoomCanvas hungry={hungry} energy={state.energy} custom={state.custom} room={displayRoom} mood={state.energy < 25 ? 'sleepy' : 'happy'} reduced={state.motion || state.quiet}
                  brightness={roomLight === 'night' ? 0.48 : roomLight === 'dusk' ? 0.76 : 1} lightweight={state.renderQuality === 'performance'}
                  sleeping={sleeping} feeding={eating?.type} decorating={decorating} theme={state.roomTheme} wallColor={state.roomWallColor} floorTone={state.roomFloorTone} onPet={eating || sleeping ? undefined : petIt} onDecorMove={moveRoomItem} onDecorSelect={setSelectedDecor} onDecorBlocked={showBlockedPlacement}
                  className="absolute inset-0" label={`${state.custom.name}'s little room`} />
                {sleeping && <div className="pointer-events-none absolute left-1/2 top-[34%] z-20 -translate-x-1/2 rounded-full border border-white/55 bg-[#2a3346]/60 px-3.5 py-1 text-xs font-medium tracking-[.32em] text-white shadow-sm">z z Z</div>}
                {sleeping && (
                  <button
                    onClick={toggleRest}
                    aria-label="Wake gently"
                    title="Wake gently"
                    className="glass-btn absolute bottom-16 left-1/2 z-30 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full !backdrop-blur-none !bg-white/60"
                  >
                    <Sun size={17} strokeWidth={1.6} />
                  </button>
                )}
                {hearts.map(id => (
                  <span key={id} className="pointer-events-none absolute left-1/2 top-[26%] z-30 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both] text-[#d97d8a]">
                    <Heart size={30} fill="currentColor" strokeWidth={0} />
                  </span>
                ))}
                {/* Quiet literary floating corner chrome — pure icon Liquid Glass buttons */}
                <div className="room-top pointer-events-none absolute left-0 right-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2.5 p-4 md:p-5">
                  <div className="glass-pill flex items-center gap-2.5 rounded-full px-4 py-2">
                    <img src="/art/porchlit/pressed-flower.png" alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-85" />
                    <div className="flex items-baseline gap-2">
                      <h1 className="font-display text-[15px] font-medium leading-none tracking-[0.08em] text-foreground">{state.custom.name}</h1>
                      <span className="text-[11px] tracking-[0.04em] text-foreground/75">
                        · {exhausted && !state.sleeping ? 'Out of energy · napping indoors' : sleeping ? 'Dreaming softly' : decorating ? 'Arranging furniture' : hungry ? 'Tummy grumbling' : roomLight === 'night' ? 'Night lamp on' : roomLight === 'dusk' ? 'Golden dusk' : 'Quiet afternoon'}
                      </span>
                    </div>
                  </div>
                  <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => writeCarePreferences({ roomLight: roomLight === 'day' ? 'dusk' : roomLight === 'dusk' ? 'night' : 'day' })}
                      className="glass-btn grid h-10 w-10 place-items-center rounded-full"
                      aria-label={`Lighting: ${roomLight}`}
                      title={`Lighting · ${roomLight === 'night' ? 'Night' : roomLight === 'dusk' ? 'Dusk' : 'Day'}`}
                    >
                      {roomLight === 'night' ? <Moon size={16} strokeWidth={1.6} /> : roomLight === 'dusk' ? <Sunset size={16} strokeWidth={1.6} /> : <Sun size={16} strokeWidth={1.6} />}
                    </button>
                    <button
                      type="button"
                      disabled={!!eating || sleeping}
                      onClick={() => setFoodOpen(true)}
                      aria-label={eating ? 'Eating snack' : 'Offer a snack'}
                      title={eating ? 'Eating…' : 'Feed snack'}
                      className="glass-btn relative grid h-10 w-10 place-items-center rounded-full disabled:cursor-not-allowed disabled:[&_svg]:opacity-35"
                    >
                      <Fish size={16} strokeWidth={1.6} className={eating ? 'animate-pulse' : ''} />
                      {hungry && !sleeping && !eating && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#c96f4a] ring-2 ring-white/80" />}
                    </button>
                    <button
                      type="button"
                      disabled={!!eating}
                      onClick={toggleRest}
                      aria-label={sleeping ? 'Wake up' : 'Rest'}
                      title={sleeping ? 'Wake up' : 'Rest'}
                      className="glass-btn grid h-10 w-10 place-items-center rounded-full disabled:opacity-45"
                    >
                      {sleeping ? <Sun size={16} strokeWidth={1.6} /> : <Moon size={16} strokeWidth={1.6} />}
                    </button>
                    {decorating && (
                      <button onClick={undoDecor} disabled={decorHistory.length === 0}
                        aria-label="Undo last furniture move"
                        title={decorHistory.length ? 'Undo' : 'Nothing to undo'}
                        className="glass-btn grid h-10 w-10 place-items-center rounded-full disabled:opacity-40">
                        <Undo2 size={16} strokeWidth={1.6} />
                      </button>
                    )}
                    <button disabled={!!eating || sleeping} onClick={() => { setDecorating(d => !d); setSelectedDecor(null); setDecorHistory([]) }}
                      aria-label={decorating ? 'Done arranging' : 'Arrange furniture'}
                      title={decorating ? 'Done arranging' : 'Arrange furniture'}
                      className={`grid h-10 w-10 place-items-center rounded-full disabled:cursor-not-allowed disabled:[&_svg]:opacity-35 ${decorating ? 'glass-btn-dark' : 'glass-btn'}`}>
                      {decorating ? <Check size={16} strokeWidth={1.8} /> : <Armchair size={16} strokeWidth={1.6} />}
                    </button>
                    <Link
                      to="/world"
                      aria-label="Visit Sunny Meadow"
                      title="Visit Sunny Meadow"
                      className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full"
                    >
                      <Trees size={16} strokeWidth={1.6} />
                    </Link>
                  </div>
                </div>
                {/* Bottom-left icon-only camera pill & bottom-right Hunger / Energy progress bars */}
                {!decorating && (
                  <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-20 flex flex-wrap items-end justify-between gap-2">
                    <div className="pointer-events-auto flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMode(!photoMode)
                          setDecorating(false)
                          setSelectedDecor(null)
                          setWallPreview(null)
                        }}
                        aria-label={photoMode ? 'Exit photo mode' : 'Photo mode'}
                        title={photoMode ? 'Exit photo mode' : 'Photo mode'}
                        className="glass-btn grid h-10 w-10 place-items-center rounded-full"
                      >
                        {photoMode ? <X size={16} strokeWidth={1.6} /> : <Camera size={16} strokeWidth={1.6} />}
                      </button>
                      {photoMode && (
                        <button
                          type="button"
                          aria-label="Save photo"
                          title="Save photo"
                          className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full"
                          onClick={() => {
                            if (roomFrame.current) void saveScenePhoto(roomFrame.current, '#f6efe7', 'room').catch(() => toast.error('Scene is not ready yet.'))
                          }}
                        >
                          <Download size={16} strokeWidth={1.6} />
                        </button>
                      )}
                    </div>
                    <div
                      className="glass-pill pointer-events-auto w-[198px] rounded-[20px] px-3.5 py-2.5 sm:w-[216px]"
                      data-testid="cottage-vitals-bars"
                      aria-label="Companion hunger and energy"
                    >
                      <div className="space-y-2">
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[10.5px] tracking-[0.05em]">
                            <span className="flex items-center gap-1.5 font-medium text-foreground/85">
                              <Utensils size={11} strokeWidth={1.7} className={hungry ? 'text-[#c96f4a]' : 'text-[#9d7553]'} />
                              <span>Hunger</span>
                            </span>
                            <span className="font-mono text-[10.5px] tabular-nums text-foreground/75">{state.fullness}%</span>
                          </div>
                          <div className="h-[6px] w-full overflow-hidden rounded-full bg-black/[0.08] shadow-[inset_0_1px_2px_rgba(40,30,22,0.14)]">
                            <div
                              className="h-full rounded-full transition-[width] duration-500 ease-out"
                              style={{
                                width: `${Math.max(0, Math.min(100, state.fullness))}%`,
                                background: state.fullness < 30
                                  ? 'linear-gradient(90deg, #d87a58, #e69d73)'
                                  : 'linear-gradient(90deg, #d49664, #eab887)',
                              }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[10.5px] tracking-[0.05em]">
                            <span className="flex items-center gap-1.5 font-medium text-foreground/85">
                              <Zap size={11} strokeWidth={1.7} className={state.energy <= 20 ? 'text-[#7c8ca8]' : 'text-[#7a9c6d]'} />
                              <span>Energy</span>
                            </span>
                            <span className="font-mono text-[10.5px] tabular-nums text-foreground/75">{state.energy}%</span>
                          </div>
                          <div className="h-[6px] w-full overflow-hidden rounded-full bg-black/[0.08] shadow-[inset_0_1px_2px_rgba(40,30,22,0.14)]">
                            <div
                              className="h-full rounded-full transition-[width] duration-500 ease-out"
                              style={{
                                width: `${Math.max(0, Math.min(100, state.energy))}%`,
                                background: state.energy <= 20
                                  ? 'linear-gradient(90deg, #8b9bb5, #aebdd4)'
                                  : 'linear-gradient(90deg, #7ea374, #a9c69b)',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between border-t border-white/45 pt-1 text-[9.5px] tracking-[0.04em] text-foreground/70">
                        <span>{hungry ? 'Ready for a snack' : sleeping ? 'Resting quietly' : 'Cozy & content'}</span>
                        <span>{discovered.length}/{WORLD_ZONES.length} places</span>
                      </div>
                    </div>
                  </div>
                )}
                {decorating && blocked && <span className="absolute left-1/2 top-1/3 z-30 -translate-x-1/2 rounded-xl bg-[#fff3df] px-4 py-2 text-xs" role="status">Not enough space here</span>}
                {/* decor catalog */}
                {decorating && selectedItem && (
                  <div className="glass-pill absolute bottom-[72px] left-1/2 z-30 flex w-max max-w-[94%] -translate-x-1/2 flex-col items-center gap-2 rounded-full px-3.5 py-2 sm:flex-row">
                    <span className="text-xs font-medium text-foreground">{selectedName}</span>
                    <NudgeControls
                      label={selectedName}
                      onMove={(dx, dy) => nudgeRoomItem(selectedItem.id, dx, dy)}
                      onReset={() => {
                        const original = visibleRoom([],state.roomTheme).find(item => item.id === selectedItem.id)
                        moveRoomItem(selectedItem.id, original?.x ?? 50, original?.y ?? 50)
                      }}
                    />
                  </div>
                )}
                {decorating && (
                  <div className="glass-pill decor-strip absolute bottom-3 left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-full p-1.5">
                    {selectedItem && !creamLabel(selectedItem.id) && (
                      <button onClick={() => { rememberRoom(); removeDecor(selectedItem.id); setSelectedDecor(null) }}
                        aria-label={`Remove ${selectedName}`}
                        title="Remove selected"
                        className="glass-btn-dark grid h-9 w-9 shrink-0 place-items-center rounded-full">
                        <Trash2 size={14} strokeWidth={1.6} />
                      </button>
                    )}
                    {availableDecorCatalog.map(d => {
                      const Icon = DECOR_ICON[d.type] ?? Armchair
                      return (
                        <button key={d.type} onClick={() => addRoomItem(d.type)}
                          aria-label={`Add ${tr(d.name)}`}
                          title={`Add ${tr(d.name)}`}
                          className="glass-btn grid h-9 w-9 shrink-0 place-items-center rounded-full">
                          <Icon size={15} strokeWidth={1.6} />
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            }
          />
          <div role="status" aria-live="polite" className="sr-only">{sleeping ? `${state.custom.name} is sleeping. Use Wake up to wake your companion.` : eating ? `${state.custom.name} is eating ${eating.name.toLowerCase()}.` : ''}</div>
          {decorating && <div className="grid gap-3 p-4">
            <label className="flex flex-wrap items-center gap-2 text-sm">Furniture
              <select className="rounded border p-1" value={selectedItem?.id ?? ''} onChange={event => setSelectedDecor(event.target.value || null)}>
                <option value="">Select an item</option>
                {pieces.map((item, index) => <option key={item.id} value={item.id}>{pieceName(item)} {index + 1}</option>)}
              </select>
            </label>
            {selectedItem && <div className="flex flex-wrap gap-2" role="group" aria-label="Move selected furniture">
              <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Move left" title="Left" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x - 3, selectedItem.y)}><ArrowLeft size={15} /></button>
              <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Move right" title="Right" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x + 3, selectedItem.y)}><ArrowRight size={15} /></button>
              <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Move back" title="Back" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x, selectedItem.y - 3)}><ArrowUp size={15} /></button>
              <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Move forward" title="Forward" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x, selectedItem.y + 3)}><ArrowDown size={15} /></button>
              {canRotateRoomDecor(selectedItem.type) && <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Rotate furniture" title="Rotate" onClick={() => rotateRoomItem(selectedItem)}><RotateCw size={15} /></button>}
              {['shelf', 'window', 'poster'].includes(selectedItem.type) && <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Preview wall snap" title="Preview wall snap" onClick={() => {
                setWallPreview({ id: selectedItem.id, wall: (previewWall?.wall ?? selectedItem.wall) === 'left' ? 'back' : 'left' })
              }}><Pin size={15} /></button>}
              {previewWall && <>
                <button className="glass-btn-dark grid h-9 w-9 place-items-center rounded-full" aria-label="Snap to wall" title="Snap to wall" onClick={() => {
                  rememberRoom()
                  update(saved => ({ ...saved, room: saved.room.map(item => item.id === previewWall.id ? { ...item, wall: previewWall.wall } : item) }))
                  setWallPreview(null)
                }}><Check size={15} /></button>
                <button className="glass-btn grid h-9 w-9 place-items-center rounded-full" aria-label="Cancel preview" title="Cancel" onClick={() => setWallPreview(null)}><X size={15} /></button>
              </>}
            </div>}
            <NamedPresets title={tr("Room layouts")} presets={state.layouts} value={state.room}
              onSave={preset => update(saved => ({ ...saved, layouts: savePreset(saved.layouts, preset) }))}
              onLoad={room => { rememberRoom(); setSelectedDecor(null); setWallPreview(null); update(saved => ({ ...saved, room })) }} />
          </div>}          <details className="ui-shell-header group mt-auto border-t border-white/70" data-testid="room-style-panel">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-2.5 text-[11.5px] tracking-[0.06em] text-muted-foreground transition hover:text-foreground">
              <span>Room Style · {state.roomTheme === 'dollhouse' ? 'French Cream' : state.roomTheme === 'illustrated' ? 'Storybook' : state.roomTheme === 'cottage' ? 'Attic Cottage' : state.roomTheme === 'studio' ? 'Desk Corner' : 'Timber Cabin'}</span>
              <span className="text-[9px] text-muted-foreground/70 transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <div className="grid gap-3 px-5 pb-4 sm:grid-cols-[auto_1fr] sm:items-start">
              <div>
                <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Lighting
                  <select className="rounded-lg border bg-white/70 px-2 py-1 text-foreground" value={preferences.roomLight} onChange={event => writeCarePreferences({ roomLight: event.target.value as typeof preferences.roomLight })}>
                    <option value="auto">Auto</option><option value="day">Day</option><option value="dusk">Dusk</option><option value="night">Night</option>
                  </select>
                </label>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-[11px] tracking-[0.08em] text-muted-foreground">Switch Room</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {([
                    ['dollhouse', 'French Cream', Home],
                    ['illustrated', 'Storybook', BookImage],
                    ['cottage', 'Attic Cottage', Sparkles],
                    ['cozy', 'Timber Cabin', Trees],
                    ['studio', 'Desk Corner', Laptop],
                  ] as const).map(([theme, label, ThemeIcon]) => (
                    <button key={theme} type="button"
                      aria-label={label}
                      title={label}
                      onClick={() => { setDecorating(false); setSelectedDecor(null); update(s => { s.roomTheme = theme; return s }); emitPetCareEvent('decor', `switched room to ${label}`) }}
                      className={`grid h-9 w-9 place-items-center rounded-full ${state.roomTheme === theme ? 'glass-btn-dark' : 'glass-btn'}`}>
                      <ThemeIcon size={15} strokeWidth={1.6} />
                    </button>
                  ))}
                  <button type="button" aria-label="Reset Layout" title="Reset Layout" className="glass-btn ml-1 grid h-9 w-9 place-items-center rounded-full" onClick={() => setConfirmRoomReset(true)}>
                    <RotateCcw size={15} strokeWidth={1.6} />
                  </button>
                </div>
              </div>
              {(state.roomTheme === 'cottage' || state.roomTheme === 'studio') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Wall Color</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {WALL_COLORS.map((color, index) => (
                        <button key={color} type="button" aria-label={`Wall color ${index + 1}`} title={`Wall color ${index + 1}`} onClick={() => update(s => { s.roomWallColor = color; return s })}
                          className={`h-7 w-7 rounded-full border-2 shadow-sm transition ${state.roomWallColor === color ? 'border-primary scale-110 ring-2 ring-primary/30' : 'border-white hover:scale-105'}`} style={{ backgroundColor: color }} />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Floor Tone</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {FLOOR_THEMES.map(([base], index) => (
                        <button key={base} type="button" aria-label={`Floor tone ${index + 1}`} title={`Floor tone ${index + 1}`} onClick={() => update(s => { s.roomFloorTone = index; return s })}
                          className={`h-7 w-7 rounded-full border-2 shadow-sm transition ${state.roomFloorTone === index ? 'border-primary scale-110 ring-2 ring-primary/30' : 'border-white hover:scale-105'}`} style={{ backgroundColor: base }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </details>
        </section>
      </div>

      <Dialog open={confirmRoomReset} onOpenChange={setConfirmRoomReset}>
        <DialogContent className="cottage-glass-dialog rounded-[1.5rem] sm:max-w-[380px]">
          <DialogHeader><DialogTitle className="font-display text-[22px] italic">Reset room layout?</DialogTitle></DialogHeader>
          <DialogDescription>Furniture will return to its starting layout. You can undo this.</DialogDescription>
          <div className="flex justify-end gap-2.5">
            <button type="button" className="glass-btn grid h-10 w-10 place-items-center rounded-full" aria-label="Keep current layout" title="Keep" onClick={() => setConfirmRoomReset(false)}><X size={16} /></button>
            <button type="button" className="glass-btn-dark grid h-10 w-10 place-items-center rounded-full" aria-label="Reset layout" title="Reset" onClick={resetRoom}><Check size={16} /></button>
          </div>
        </DialogContent>
      </Dialog>
      {/* ——— sheer glass food dialog ——— */}
      <Dialog open={foodOpen} onOpenChange={setFoodOpen}>
        <DialogContent className="cottage-glass-dialog rounded-[26px] sm:max-w-[360px]">
          <DialogHeader>
            <DialogTitle className="font-display text-center text-[20px]">Offer a snack</DialogTitle>
          </DialogHeader>
          <DialogDescription className="sr-only">Choose a snack to feed your companion.</DialogDescription>
          <div className="mt-3 flex items-center justify-center gap-4 pb-1">
            {FOODS.map(f => {
              const Icon = FOOD_ICON[f.type]
              const label = preferences.foodNames[f.type] || f.name
              return (
                <button key={f.type}
                  aria-label={`Feed ${label}`}
                  title={`${label} (+${f.gain})`}
                  className="glass-btn grid h-16 w-16 place-items-center rounded-full"
                  onClick={() => startFeeding(f)}>
                  <span className={`grid h-11 w-11 place-items-center rounded-full ${FOOD_TINT[f.type]}`}><Icon size={20} strokeWidth={1.6} /></span>
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
