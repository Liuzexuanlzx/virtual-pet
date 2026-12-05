import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { Link } from 'react-router'
import { Apple, ArrowUpRight, Bone, Camera, Check, Cookie, Fish, Globe2, Heart, Moon, Pencil, Sparkles, Sun, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'
import NudgeControls from '../components/NudgeControls'
import NamedPresets from '../components/NamedPresets'
import Pseudo3DRoom from '../components/Pseudo3DRoom'
import CottageAiMessenger from '../components/CottageAiMessenger'
import { savePreset } from '../lib/presets'
import { emitPetCareEvent } from '../lib/aiProvider'
import { saveScenePhoto } from '../lib/photo'
import { playSound } from '../lib/sound'
import { rememberMoment } from '../lib/memoryEngine'
import { usePet } from '../lib/store'
import { isHungry } from '../lib/hunger'
import { recordRest, useCarePreferences, writeCarePreferences } from '../lib/care-preferences'
import { DECOR_CATALOG, DEFAULT_ROOM, FOODS, RETENTION_KEEPSAKES } from '../types/pet'
import { derivePetWellbeing } from '../world/petWellbeing'
import { FLOOR_THEMES, WALL_COLORS } from '../three/desktopRoom'
import { canRotateRoomDecor, isRoomDecorPositionFree } from '../three/room'
import { useWorldDiscovery } from '../world/useWorldDiscovery'
import { WORLD_ZONES } from '../world/worldData'
import type { DecorCategory, DecorItem, DecorType } from '../types/pet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const FOOD_ICON = { fish: Fish, apple: Apple, biscuit: Cookie }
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
  const wellbeing = derivePetWellbeing(state)
  const { discovered, nextZone, progress } = useWorldDiscovery()
  const [, refreshHunger] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => refreshHunger(value => value + 1), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  const hungry = isHungry(state.lastFedAt)
  const keepsakes = RETENTION_KEEPSAKES.filter(item => state.retention.keepsakes.includes(item.id))
  const sleeping = state.sleeping
  const toggleRest = () => {
    if (feedingBusy.current) return
    if (!sleeping) recordRest()
    setDecorating(false)
    setSelectedDecor(null)
    setHearts([])
    update(s => {
      if (s.sleeping) { s.sleeping = false; s.energy = Math.min(100, s.energy + 20) }
      else s.sleeping = true
      return s
    })
    toast(sleeping ? `${state.custom.name} is awake. Good morning!` : `${state.custom.name} is settling down. Sleep well.`)
    emitPetCareEvent(sleeping ? 'wake' : 'rest')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const [foodOpen, setFoodOpen] = useState(false)
  const [decorCategory, setDecorCategory] = useState<DecorCategory>('all')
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
    const before = state.fullness
    setFoodOpen(false)
    setDecorating(false)
    setEating(food)
    // On narrow screens the Feed button is below the room. Bring the meal into view.
    window.scrollTo({ top: 0, behavior: 'instant' })
    feedingTimer.current = setTimeout(() => {
      feed(food.gain)
      setEating(null)
      feedingBusy.current = false
      feedingTimer.current = null
      toast(`${state.custom.name} enjoyed the ${food.name.toLowerCase()}. Fullness ${before}% → ${Math.min(100, before + food.gain)}%.`)
      rememberMoment({
        text: `Shared ${food.name.toLowerCase()} together in the sunlit cottage.`,
        category: 'cozy',
        weight: 3,
        source: 'care',
      })
      emitPetCareEvent('feed', food.name)
    }, 3000)
  }

  const handleHotspot = (hotspot: 'tea' | 'window' | 'lamp') => {
    if (hotspot === 'tea') {
      toast(`${state.custom.name} poured a warm cup of herbal tea by the armchair.`)
      rememberMoment({
        text: `Enjoyed a cozy afternoon tea break with ${state.custom.name} by the cottage window.`,
        category: 'cozy',
        weight: 3.4,
        source: 'care',
      })
      emitPetCareEvent('proactive', 'We just started a cozy tea break together in the cottage.')
    } else if (hotspot === 'window') {
      toast('Soft breeze drifts in from Sunny Meadow outside the arched window.')
      emitPetCareEvent('proactive', 'Your owner peeked out the cottage window toward Sunny Meadow.')
    } else {
      toast('Toggled the warm ceramic bedside lamp.')
    }
  }
  const [decorating, setDecorating] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [confirmRoomReset, setConfirmRoomReset] = useState(false)
  const [selectedDecor, setSelectedDecor] = useState<string | null>(null)
  const [wallPreview, setWallPreview] = useState<{ id: string; wall: 'left' | 'back' } | null>(null)
  const [decorHistory, setDecorHistory] = useState<DecorItem[][]>([])
  const rememberRoom = () => setDecorHistory(history => [...history, structuredClone(state.room)])
  const addRoomItem = (type: DecorType) => {
    rememberRoom()
    setSelectedDecor(addDecor(type))
    emitPetCareEvent('decor', `placed a new ${type}`)
  }
  const showBlockedPlacement = () => toast('That spot overlaps another item. Try a little more space.')
  const moveRoomItem = (id: string, x: number, y: number) => {
    const item = state.room.find(item => item.id === id)
    const nextX = Math.max(2, Math.min(92, x))
    const nextY = Math.max(2, Math.min(92, y))
    if (!item || (item.x === nextX && item.y === nextY)) return
    if (!isRoomDecorPositionFree(state.room, { ...item, x: nextX, y: nextY })) {
      showBlockedPlacement()
      return
    }
    rememberRoom()
    moveDecor(id, nextX, nextY)
  }
  const rotateRoomItem = (item: DecorItem) => {
    rememberRoom()
    update(current => {
      const target = current.room.find(decor => decor.id === item.id)
      if (target) target.quarterTurns = (((target.quarterTurns ?? 0) + 1) % 4) || undefined
      return current
    })
  }
  const nudgeRoomItem = (id: string, dx: number, dy: number) => {
    const item = state.room.find(candidate => candidate.id === id)
    if (!item) return
    moveRoomItem(id, item.x + dx * 2, item.y + dy * 2)
  }
  const undoDecor = () => {
    const previous = decorHistory.at(-1)
    if (!previous) return
    update(s => { s.room = structuredClone(previous); return s })
    setDecorHistory(history => history.slice(0, -1))
    setSelectedDecor(null)
    toast('Last room change undone.')
  }
  const resetRoom = () => {
    rememberRoom()
    update(s => { s.room = structuredClone(DEFAULT_ROOM); return s })
    setDecorating(true)
    setSelectedDecor(null)
    setConfirmRoomReset(false)
    toast('The original furniture layout has been restored.')
  }
  const [hearts, setHearts] = useState<number[]>([])
  const full = state.fullness >= 80

  const petIt = () => {
    playSound(preferences.interactionSounds, state.quiet, 'pet')
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    toast(`${state.custom.name} is happy to see you.`)
    emitPetCareEvent('pet')
  }

  const selectedItem = state.room.find(r => r.id === selectedDecor)
  const previewWall = wallPreview && wallPreview.id === selectedDecor ? wallPreview : null
  const displayRoom = previewWall
    ? state.room.map(item => item.id === previewWall.id ? { ...item, wall: previewWall.wall } : item)
    : state.room
  const selectedName = selectedItem ? DECOR_CATALOG.find(d => d.type === selectedItem.type)?.name ?? selectedItem.type : ''
  const onboardingSteps = [
    { key: 'fed', label: `Feed ${state.custom.name}`, done: state.onboarding.fed },
    { key: 'enteredWorld', label: 'Enter the meadow', done: state.onboarding.enteredWorld },
    { key: 'discovered', label: 'Find one field note', done: state.onboarding.discovered },
    { key: 'social', label: 'Share one social moment', done: state.onboarding.social },
  ] as const
  const onboardingDone = onboardingSteps.filter(step => step.done).length
  const nextOnboardingIndex = onboardingSteps.findIndex(step => !step.done)
  const nextOnboardingStep = nextOnboardingIndex >= 0 ? onboardingSteps[nextOnboardingIndex] : null
  const onboardingStepNode = (step: (typeof onboardingSteps)[number], index: number) => {
    const content = (
      <>
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold ${step.done ? 'ui-gradient-sec' : 'neu-inset text-muted-foreground'}`}>
          {step.done ? <Check size={12} /> : index + 1}
        </span>
        <span className="truncate text-[11.5px] font-semibold">{step.label}</span>
        {!step.done && <ArrowUpRight size={13} className="ml-auto shrink-0 text-muted-foreground" />}
      </>
    )
    return step.key === 'fed' ? (
      <button key={step.key} type="button" disabled={step.done || sleeping || !!eating} onClick={() => setFoodOpen(true)}
        className={`flex min-h-[44px] items-center gap-2 rounded-full px-3 text-left transition md:min-h-[40px] ${step.done ? 'neu-inset opacity-80' : 'neu-card hover:-translate-y-0.5 disabled:opacity-60'}`}>
        {content}
      </button>
    ) : (
      <Link key={step.key} to="/world" className={`flex min-h-[44px] items-center gap-2 rounded-full px-3 text-left transition md:min-h-[40px] ${step.done ? 'neu-inset opacity-80' : 'neu-card hover:-translate-y-0.5'}`}>
        {content}
      </Link>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="kicker mb-2">{tr("The everyday, a little softer")}</p>
          <h1 className="font-display text-[24px] leading-tight md:text-[28px]">{tr("A little pause.")} {tr("A little")} {state.custom.name}.</h1>
          <p className="mt-1 text-[12px] text-muted-foreground">{tr("A small moment of care can make the day feel different.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="ui-accent-pill hidden items-center gap-2 rounded-full px-3.5 py-2 text-[11px] font-semibold sm:inline-flex">
            <Sparkles size={13} /> {discovered.length}/{WORLD_ZONES.length} field notes
          </span>
          {state.onboarding.completedAt && (
            <button type="button" className="btn-ghost" aria-expanded={showGuide} aria-controls="first-session-guide" onClick={() => setShowGuide(open => !open)}>
              {showGuide ? 'Hide starter guide' : 'Review starter guide'}
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/doodle-park" className="btn-ghost"><Pencil size={14} /> {tr("Doodle Park")} <ArrowUpRight size={13} /></Link>
        <Link to="/park-date" className="btn-ghost">{tr("Park activities")} <ArrowUpRight size={13} /></Link>
      </div>
      {/* ——— First-screen Hero: 3D Cottage + Compact Care Panel immediately visible ——— */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
        {/* ——— the room (8 cols, immediate focal centerpiece) ——— */}
        <section className="card-soft relative flex min-w-0 flex-col overflow-hidden lg:col-span-8" aria-label={`${state.custom.name}’s room`}>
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
              <div ref={roomFrame} className="relative h-[min(520px,calc(100dvh-210px))] min-h-[380px] bg-[#d8e3c7]">
                <Pseudo3DRoom
                  custom={state.custom}
                  room={displayRoom}
                  mood={state.energy < 25 ? 'sleepy' : 'happy'}
                  reduced={state.motion || state.quiet}
                  sleeping={sleeping}
                  brightness={roomLight === 'night' ? 0.56 : roomLight === 'dusk' ? 0.82 : 1}
                  feeding={eating?.type}
                  decorating={decorating}
                  theme={state.roomTheme}
                  wallColor={state.roomWallColor}
                  floorTone={state.roomFloorTone}
                  onPet={eating || sleeping ? undefined : petIt}
                  onDecorMove={moveRoomItem}
                  onDecorSelect={setSelectedDecor}
                  onHotspot={handleHotspot}
                  className="absolute inset-0"
                  label={`${state.custom.name}'s little room`}
                />
                {hungry && !sleeping && !eating && <div role="status" className="neu-card absolute left-1/2 top-[38%] z-20 flex max-w-[82%] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[12px] text-foreground"><span aria-hidden="true" className="text-lg">🍽</span><span>{state.custom.name}: I’m hungry… Could you feed me?</span><button className="neu-btn-primary h-7 px-3 text-[11px]" onClick={() => setFoodOpen(true)}>Feed</button></div>}
                {sleeping && <button onClick={toggleRest} className="neu-btn-ghost absolute bottom-7 left-1/2 z-30 flex h-10 -translate-x-1/2 items-center gap-2 px-5 text-xs"><Sun size={14} /> Wake up {state.custom.name}</button>}
                {hearts.map(id => (
                  <span key={id} className="pointer-events-none absolute left-1/2 top-[24%] z-30 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both] text-[#7D53FC]">
                    <Heart size={30} fill="currentColor" strokeWidth={0} />
                  </span>
                ))}
                {/* room chrome */}
                <div className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex items-start justify-between gap-3 p-4 md:p-5">
                  <div className="rounded-2xl border border-white/80 bg-white/85 px-3.5 py-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <h1 className="font-display text-[17px] leading-none text-foreground">{state.custom.name}’s little room</h1>
                      <span className="ui-accent-pill hidden rounded-full px-2 py-0.5 text-[9.5px] font-semibold sm:inline-flex">
                        {discovered.length}/{WORLD_ZONES.length} notes
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px] text-muted-foreground">{sleeping ? 'Lights down · time to dream' : hungry ? `${state.custom.name} is ready for a snack` : decorating ? 'Drag pieces into place · tap one to put away' : `Click ${state.custom.name} to say hello`}</p>
                  </div>
                  <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                    {decorating && (
                      <button onClick={undoDecor} disabled={decorHistory.length === 0}
                        title={decorHistory.length ? 'Undo the last room change' : 'No changes to undo'}
                        className="neu-btn-ghost h-8 px-3.5 text-[11px]">
                        <Undo2 size={12} /> Undo
                      </button>
                    )}
                    <button disabled={!!eating || sleeping} onClick={() => { setDecorating(d => !d); setSelectedDecor(null); setDecorHistory([]) }}
                      className={`pointer-events-auto flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[11px] font-semibold transition-all ${decorating ? 'neu-btn-primary h-8' : 'neu-btn-ghost h-8'}`}>
                      <Pencil size={11} /> {decorating ? 'Done' : 'Decorate'}
                    </button>
                  </div>
                </div>
                {/* decor catalog */}
                {decorating && selectedItem && (
                  <div className="neu-card absolute bottom-[102px] left-1/2 z-30 flex w-max max-w-[94%] -translate-x-1/2 flex-col items-center gap-2 rounded-2xl px-3 py-2 sm:flex-row">
                    <span className="text-[10px] font-semibold text-foreground">Adjust {selectedName}</span>
                    <NudgeControls
                      label={selectedName}
                      onMove={(dx, dy) => nudgeRoomItem(selectedItem.id, dx, dy)}
                      onReset={() => moveRoomItem(selectedItem.id, 50, 50)}
                    />
                  </div>
                )}
                {decorating && (
                  <div className="neu-card absolute bottom-3 left-1/2 z-30 flex w-[94%] max-w-[680px] -translate-x-1/2 flex-col gap-1.5 rounded-2xl p-2">
                    <div className="flex items-center justify-between gap-2 overflow-x-auto">
                      <div className="flex items-center gap-1">
                        {([
                          ['all', `All (${DECOR_CATALOG.length})`],
                          ['seating', 'Seating'],
                          ['wall', 'Wall & Light'],
                          ['plants', 'Plants & Rugs'],
                          ['play', 'Pet & Fun'],
                        ] as const).map(([cat, label]) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setDecorCategory(cat)}
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                              decorCategory === cat
                                ? 'bg-[#ff7c6e] text-white shadow-sm'
                                : 'text-muted-foreground hover:bg-white/70 hover:text-foreground'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {selectedItem && (
                        <button onClick={() => { rememberRoom(); removeDecor(selectedItem.id); setSelectedDecor(null) }}
                          className="neu-btn-primary flex h-7 shrink-0 items-center gap-1 px-2.5 text-[10.5px]">
                          <X size={11} /> Put away the {selectedName.toLowerCase()}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {DECOR_CATALOG.filter(d => decorCategory === 'all' || d.category === decorCategory).map(d => (
                        <button key={d.type} onClick={() => addRoomItem(d.type)}
                          className="shrink-0 rounded-full bg-white/55 px-3 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-white hover:text-[#ff7c6e]">
                          + {d.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            }
          />
          <div role="status" aria-live="polite" className="sr-only">{sleeping ? `${state.custom.name} is sleeping. Use Wake up to wake your companion.` : eating ? `${state.custom.name} is eating ${eating.name.toLowerCase()}.` : ''}</div>
<div className="flex flex-wrap gap-2 border-t p-3">
            <button className="btn-ghost" onClick={() => {
              setPhotoMode(!photoMode)
              setDecorating(false)
              setSelectedDecor(null)
              setWallPreview(null)
            }}><Camera size={15} /> {photoMode ? 'Exit room photo mode' : 'Room photo mode'}</button>
            {photoMode && <button className="btn-ink" onClick={() => {
              if (roomFrame.current) void saveScenePhoto(roomFrame.current, '#f4f1ea', 'room').catch(() => toast.error('The room frame is not ready to capture.'))
            }}>{tr("Download PNG")}</button>}
          </div>
          <div role="status" aria-live="polite" className="sr-only">{sleeping ? `${state.custom.name} is sleeping. Use Wake up to wake your companion.` : eating ? `${state.custom.name} is eating ${eating.name.toLowerCase()}.` : ''}</div>
          {decorating && <div className="grid gap-3 p-4">
            <label className="flex flex-wrap items-center gap-2 text-sm">Select furniture
              <select className="rounded border p-1" value={selectedItem?.id ?? ''} onChange={event => setSelectedDecor(event.target.value || null)}>
                <option value="">Choose a piece</option>
                {state.room.map((item, index) => <option key={item.id} value={item.id}>{DECOR_CATALOG.find(entry => entry.type === item.type)?.name ?? item.type} {index + 1}</option>)}
              </select>
            </label>
            {selectedItem && <div className="flex flex-wrap gap-2" role="group" aria-label="Move selected furniture">
              <button className="btn-ghost" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x - 3, selectedItem.y)}>Move left</button>
              <button className="btn-ghost" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x + 3, selectedItem.y)}>Move right</button>
              <button className="btn-ghost" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x, selectedItem.y - 3)}>Move back</button>
              <button className="btn-ghost" onClick={() => moveRoomItem(selectedItem.id, selectedItem.x, selectedItem.y + 3)}>Move forward</button>
              {canRotateRoomDecor(selectedItem.type) && <button className="btn-ghost" onClick={() => rotateRoomItem(selectedItem)}>Rotate furniture</button>}
              {['shelf', 'window', 'poster'].includes(selectedItem.type) && <button className="btn-ghost" onClick={() => {
                setWallPreview({ id: selectedItem.id, wall: (previewWall?.wall ?? selectedItem.wall) === 'left' ? 'back' : 'left' })
              }}>{tr("Preview wall snap")}</button>}
              {previewWall && <>
                <button className="btn-ink" onClick={() => {
                  rememberRoom()
                  update(saved => ({ ...saved, room: saved.room.map(item => item.id === previewWall.id ? { ...item, wall: previewWall.wall } : item) }))
                  setWallPreview(null)
                }}>Apply wall snap</button>
                <button className="btn-ghost" onClick={() => setWallPreview(null)}>Cancel wall preview</button>
              </>}
            </div>}
            <NamedPresets title={tr("Room layouts")} presets={state.layouts} value={state.room}
              onSave={preset => update(saved => ({ ...saved, layouts: savePreset(saved.layouts, preset) }))}
              onLoad={room => { rememberRoom(); setSelectedDecor(null); setWallPreview(null); update(saved => ({ ...saved, room })) }} />
          </div>}          <details className="ui-shell-header group mt-auto border-t border-white/70" data-testid="room-style-panel">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-2.5 text-[11px] font-semibold text-muted-foreground transition hover:text-foreground">
              <span className="flex items-center gap-2"><Sparkles size={13} className="ui-accent-text" /> Room studio · {state.roomTheme === 'cottage' ? 'Fairy cottage' : state.roomTheme === 'studio' ? 'Desktop studio' : 'Cozy cottage'}</span>
              <span className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground/70 group-open:rotate-180 transition-transform">⌄</span>
            </summary>
            <div className="grid gap-3 px-5 pb-4 sm:grid-cols-[auto_1fr] sm:items-start">
              <div>
                <label className="flex flex-wrap items-center gap-2 text-xs">{tr('Room lighting')}
                  <select className="rounded border p-1" value={preferences.roomLight} onChange={event => writeCarePreferences({ roomLight: event.target.value as typeof preferences.roomLight })}>
                    <option value="auto">{tr("Local time")}</option><option value="day">{tr("Day")}</option><option value="dusk">{tr("Dusk")}</option><option value="night">{tr("Night")}</option>
                  </select>
                </label>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Room theme</p>
                  <Link to="/scene-lab/desktop-pet-room" className="ui-accent-text text-[10px] font-semibold hover:underline">
                    Full HTML sandbox ↗
                  </Link>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {([
                    ['cottage', 'Fairy cottage'],
                    ['cozy', 'Cozy cottage'],
                    ['studio', 'Desktop studio'],
                  ] as const).map(([theme, label]) => (
                    <button key={theme} type="button" onClick={() => { update(s => { s.roomTheme = theme; return s }); emitPetCareEvent('decor', `switched room to ${label}`) }}
                      className={`rounded-full px-3.5 py-1.5 text-[10.5px] font-semibold transition ${state.roomTheme === theme ? 'ui-gradient-cta' : 'neu-btn-ghost h-8 text-[10.5px]'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn-ghost mt-3" onClick={() => setConfirmRoomReset(true)}>Reset furniture layout</button>
              </div>
              {(state.roomTheme === 'cottage' || state.roomTheme === 'studio') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Wall finish</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {WALL_COLORS.map((color, index) => (
                        <button key={color} type="button" aria-label={`Wall finish ${index + 1}`} title={`Wall finish ${index + 1}`} onClick={() => update(s => { s.roomWallColor = color; return s })}
                          className={`h-7 w-7 rounded-full border-2 shadow-sm transition ${state.roomWallColor === color ? 'border-primary scale-110 ring-2 ring-primary/30' : 'border-white hover:scale-105'}`} style={{ backgroundColor: color }} />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Floor tone</p>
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
          {eating && (
            <div className="neu-card pointer-events-none absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-[12px]">
              {(() => { const FoodIcon = FOOD_ICON[eating.type]; return <span className={`grid h-6 w-6 place-items-center rounded-full ${FOOD_TINT[eating.type]}`}><FoodIcon size={13} /></span> })()}
              <span className="ui-accent-2-text font-semibold">Mealtime</span>
              <span className="text-muted-foreground">·</span>
              <span>{state.custom.name} is munching on {eating.name.toLowerCase()}…</span>
            </div>
          )}
        </section>

        {/* ——— wellbeing (4 cols on desktop, compact 2-col on split-pane md) ——— */}
        <aside className="card-soft grid gap-4 p-5 md:grid-cols-2 lg:col-span-4 lg:flex lg:flex-col lg:justify-between" aria-label="Companion wellbeing">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold tracking-wide">Companion care</h2>
              <span className="ui-accent-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                {hungry ? 'Time for a snack' : full ? 'Comfortably full' : 'Ready for a snack'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="neu-inset rounded-[18px] p-3">
                <span className="block text-[10px] font-medium text-muted-foreground">Fullness</span>
                <div className="font-display mt-0.5 text-[25px] leading-none text-foreground">
                  {state.fullness}<span className="ml-0.5 text-[11px] text-muted-foreground">%</span>
                </div>
                <div className="ui-track mt-2 h-1.5 overflow-hidden rounded-full shadow-inner" role="progressbar" aria-label="Fullness" aria-valuenow={state.fullness} aria-valuemin={0} aria-valuemax={100}>
                  <div className="ui-bar-1 h-full rounded-full transition-all duration-500" style={{ width: `${state.fullness}%` }} />
                </div>
              </div>
              <div className="neu-inset rounded-[18px] p-3">
                <span className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground"><Bone size={11} className="ui-accent-2-text" /> Energy</span>
                <div className="font-display mt-0.5 text-[25px] leading-none text-foreground">
                  {state.energy}<span className="ml-0.5 text-[11px] text-muted-foreground">%</span>
                </div>
                <div className="ui-track mt-2 h-1.5 overflow-hidden rounded-full shadow-inner">
                  <div className="ui-bar-2 h-full rounded-full transition-all duration-500" style={{ width: `${state.energy}%` }} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              <button className="btn-ink h-10 w-full px-4 text-[12.5px]" disabled={!!eating || sleeping} onClick={() => setFoodOpen(true)}>
                <Fish size={14} /> {sleeping ? 'Sleeping…' : eating ? 'Eating…' : `Feed ${state.custom.name}`}
              </button>
              <button className="btn-ghost h-10 w-full px-4 text-[12.5px]" disabled={!!eating} onClick={toggleRest}>
                {sleeping ? <Sun size={14} /> : <Moon size={14} />} {sleeping ? 'Wake up' : 'Take a quiet rest'}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-3 border-t border-white/75 pt-3.5 md:border-l md:border-t-0 md:pl-4 md:pt-0 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-3.5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="kicker">World readiness</span>
                <span className={`text-[11px] font-semibold ${wellbeing.readiness >= 55 ? 'ui-accent-text' : 'ui-accent-2-text'}`}>{wellbeing.readiness}%</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                {wellbeing.canFetch ? 'Ready for active play, fetch and social visits.' : 'Feed or rest before active play. Gentle petting is available.'}
              </p>
              <div className="neu-inset mt-2.5 rounded-2xl px-3 py-2">
                <div className="flex items-center justify-between text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  <span>Field notes</span>
                  <span className="ui-accent-text">{discovered.length}/{WORLD_ZONES.length}</span>
                </div>
                <div className="ui-track mt-1.5 h-1.5 overflow-hidden rounded-full">
                  <div className="ui-bar-3 h-full rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                  {nextZone ? <>Next blank page: <strong className="font-medium text-foreground">{nextZone.name}</strong></> : 'Every zone has a field note.'}
                </p>
              </div>
            </div>
            <Link to="/world" className="btn-ink h-10 w-full px-4 text-[12.5px]">
              Take {state.custom.name} outside <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="rounded-2xl border border-clay/20 bg-clay-soft/45 p-4" data-testid="retention-card" aria-label="First week together">
            <div className="flex items-center justify-between gap-2">
              <span className="kicker">First week together</span>
              <span className="text-[10px] font-semibold text-clay">{state.retention.visitDays}/7 visit days</span>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Come back whenever you like. Missed days are never punished.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2" role="list" aria-label="First week milestones">
              {[1, 3, 7].map(day => {
                const done = day === 1 ? state.retention.milestones.day1 : day === 3 ? state.retention.milestones.day3 : state.retention.milestones.day7
                return (
                  <div key={day} role="listitem" className={`rounded-xl border px-2 py-2 text-center ${done ? 'border-clay/35 bg-card/80 text-clay' : 'border-border/60 bg-card/35 text-muted-foreground'}`}>
                    <span className="block text-[9px] uppercase tracking-[0.12em]">Day {day}</span>
                    <strong className="mt-0.5 block text-[12px]">{done ? 'Kept' : 'Ahead'}</strong>
                  </div>
                )
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="retention-keepsakes" aria-label="Unlocked keepsakes">
              {keepsakes.map(item => (
                <span key={item.id} className="rounded-full border border-clay/25 bg-card/75 px-2 py-1 text-[9px] font-semibold text-clay" title={item.detail}>
                  {item.label}
                </span>
              ))}
            </div>
            <p className="mt-2.5 text-[10px] leading-relaxed text-muted-foreground">
              {state.retention.milestones.day7
                ? 'A whole week of small hellos. The meadow remembers this.'
                : state.retention.milestones.day3
                  ? 'Three visit days together. Day seven is still yours to find.'
                  : 'Day one is already a good beginning.'}
            </p>
          </div>
        </aside>
      </div>

      <Dialog open={confirmRoomReset} onOpenChange={setConfirmRoomReset}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader><DialogTitle className="font-display text-[22px] italic">Reset the furniture layout?</DialogTitle></DialogHeader>
          <DialogDescription>Restore the original furniture and positions. You can undo this from the room editor.</DialogDescription>
          <div className="flex justify-end gap-2.5">
            <button type="button" className="btn-ghost" onClick={() => setConfirmRoomReset(false)}>Keep layout</button>
            <button type="button" className="btn-ink" onClick={resetRoom}>Reset layout</button>
          </div>
        </DialogContent>
      </Dialog>
      {(!state.onboarding.completedAt || showGuide) && (
        <section id="first-session-guide" className="card-soft px-4 py-3.5 md:px-5" aria-labelledby="first-day-title" data-testid="first-session-guide">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="ui-accent-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]">{onboardingDone}/4 complete</span>
              <h2 id="first-day-title" className="text-[13px] font-semibold text-foreground">Starter checklist</h2>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">· Optional quick steps to try</span>
            </div>
            <button
              type="button"
              onClick={() => { setShowGuide(false); update(s => { s.onboarding.completedAt = Date.now(); return s }) }}
              className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition hover:bg-white/80 hover:text-foreground"
              aria-label="Dismiss starter checklist"
              title="Dismiss checklist"
            >
              <X size={13} />
            </button>
          </div>
          <div className="mt-2.5 md:hidden">
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Next step</p>
            {nextOnboardingStep && onboardingStepNode(nextOnboardingStep, nextOnboardingIndex)}
            <details className="neu-inset mt-2 rounded-2xl px-3 py-2">
              <summary className="cursor-pointer list-none text-[10.5px] font-semibold text-muted-foreground">View all four steps</summary>
              <div className="mt-2 grid gap-2">
                {onboardingSteps.map((step, index) => onboardingStepNode(step, index))}
              </div>
            </details>
          </div>
          <div className="mt-2.5 hidden gap-2.5 md:grid md:grid-cols-2 xl:grid-cols-4">
            {onboardingSteps.map((step, index) => onboardingStepNode(step, index))}
          </div>
        </section>
      )}

      <section aria-label="Quick destinations" className="grid gap-4 sm:grid-cols-3">
        {[
          { to: '/customize', icon: Sparkles, tint: 'ui-gradient-sec', title: 'Customize look', sub: 'Colors, companions & accessories' },
          { to: '/world', icon: Globe2, tint: 'ui-gradient-cta', title: 'Visit Sunny Meadow', sub: 'Explore the shared 3D world' },
          { to: '/memories', icon: Moon, tint: 'ui-gradient-alt', title: 'Shared memories', sub: 'Diary notes & meadow moments' },
        ].map(c => (
          <Link key={c.to} to={c.to}
            className="card-soft group flex items-center gap-3.5 px-4 py-3.5 text-left transition-all duration-200 hover:-translate-y-0.5">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${c.tint}`}>
              <c.icon size={17} strokeWidth={1.8} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[12.5px] font-semibold leading-snug">{c.title}</span>
              <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-muted-foreground">{c.sub}</span>
            </span>
            <ArrowUpRight size={14} className="ml-auto shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        ))}
      </section>

      {/* ——— food dialog ——— */}
      <Dialog open={foodOpen} onOpenChange={setFoodOpen}>
        <DialogContent className="neu-card rounded-[26px] border-white/85 sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[24px] italic">{tr("A little something to eat.")}</DialogTitle>
          </DialogHeader>
          <DialogDescription className="text-[12.5px] text-muted-foreground">Fullness is {state.fullness}%. Choose a food — food is free in this little world.</DialogDescription>
          <div className="mt-3 space-y-2.5">
            {FOODS.map(f => {
              const Icon = FOOD_ICON[f.type]
              return (
                <button key={f.type}
                  className="neu-card flex w-full items-center gap-4 rounded-2xl p-4 text-left transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99]"
                  onClick={() => startFeeding(f)}>
                  <span className={`grid h-12 w-12 place-items-center rounded-xl ${FOOD_TINT[f.type]}`}><Icon size={20} strokeWidth={1.7} /></span>
                  <span>
                    <strong className="block text-[13.5px]">{preferences.foodNames[f.type] || f.name}</strong>
                    {preferences.foodNames[f.type] && <span className="block text-[11px] text-muted-foreground">{f.name}</span>}
                    <span className="text-[11.5px] text-muted-foreground">{tr("Fullness")} {state.fullness}% → {Math.min(100, state.fullness + f.gain)}%</span>
                  </span>
                  <em className="ui-gradient-cta ml-auto rounded-full px-3 py-1 text-[11px] font-semibold not-italic">{state.fullness >= 100 ? 'Just for fun' : `+${Math.min(f.gain, 100 - state.fullness)}`}</em>
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
