import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Apple, ArrowUpRight, Bone, Camera, Check, Cookie, Fish, Globe2, Heart, Moon, Pencil, Sparkles, Sun, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'
import NudgeControls from '../components/NudgeControls'
import RoomCanvas from '../components/RoomCanvas'
import NamedPresets from '../components/NamedPresets'
import { savePreset } from '../lib/presets'
import { saveScenePhoto } from '../lib/photo'
import { playSound } from '../lib/sound'
import { usePet } from '../lib/store'
import { isHungry } from '../lib/hunger'
import { recordRest, useCarePreferences, writeCarePreferences } from '../lib/care-preferences'
import { DECOR_CATALOG, DEFAULT_ROOM, FOODS, RETENTION_KEEPSAKES } from '../types/pet'
import { derivePetWellbeing } from '../world/petWellbeing'
import { FLOOR_THEMES, WALL_COLORS } from '../three/desktopRoom'
import { canRotateRoomDecor, isRoomDecorPositionFree } from '../three/room'
import { useWorldDiscovery } from '../world/useWorldDiscovery'
import { WORLD_ZONES } from '../world/worldData'
import type { DecorItem, DecorType } from '../types/pet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const FOOD_ICON = { fish: Fish, apple: Apple, biscuit: Cookie }
const FOOD_TINT = { fish: 'bg-mist-soft text-mist', apple: 'bg-clay-soft text-clay', biscuit: 'bg-butter-soft text-butter' } as const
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
    window.scrollTo({ top: 0, behavior: 'instant' })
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
    }, 3000)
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
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${step.done ? 'bg-sage text-white' : 'bg-secondary text-muted-foreground'}`}>
          {step.done ? <Check size={14} /> : index + 1}
        </span>
        <span className="min-w-0 flex-1 text-[11.5px] font-semibold">{step.label}</span>
        {!step.done && <ArrowUpRight size={14} className="shrink-0 text-muted-foreground" />}
      </>
    )
    return step.key === 'fed' ? (
      <button key={step.key} type="button" disabled={step.done || sleeping || !!eating} onClick={() => setFoodOpen(true)}
        className={`flex min-h-[64px] items-center gap-2 rounded-2xl border px-2.5 text-left transition md:min-h-[54px] md:gap-3 md:px-3 ${step.done ? 'border-sage/30 bg-sage-soft/35' : 'border-border bg-card hover:border-neutral-400 disabled:opacity-60'}`}>
        {content}
      </button>
    ) : (
      <Link key={step.key} to="/world" className={`flex min-h-[64px] items-center gap-2 rounded-2xl border px-2.5 text-left transition md:min-h-[54px] md:gap-3 md:px-3 ${step.done ? 'border-sage/30 bg-sage-soft/35' : 'border-border bg-card hover:border-neutral-400'}`}>
        {content}
      </Link>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-3">{tr("The everyday, a little softer")}</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">{tr("A little pause.")}<br />{tr("A little")} {state.custom.name}.</h1>
          <p className="mt-3 text-[13.5px] text-muted-foreground">{tr("A small moment of care can make the day feel different.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-clay/30 bg-clay-soft px-4 py-2 text-[11px] text-clay sm:inline-flex">
            <Sparkles size={13} /> {discovered.length}/{WORLD_ZONES.length} field notes · companion ready
          </span>
          {state.onboarding.completedAt && (
            <button type="button" className="btn-ghost" aria-expanded={showGuide} aria-controls="first-session-guide" onClick={() => setShowGuide(open => !open)}>
              {showGuide ? 'Hide starter guide' : 'Review starter guide'}
            </button>
          )}
        </div>
      </div>

      <Link to="/doodle-park" className="card-soft flex items-center gap-4 p-5 transition hover:border-primary/40">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sage-soft text-sage"><Pencil size={19} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <strong className="block text-[15px]">{tr("Doodle Park")}</strong>
          <span className="text-sm text-muted-foreground">{tr("Draw an animal and watch it walk or swim.")}</span>
        </span>
        <ArrowUpRight size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
      <Link to="/park-date" className="btn-ghost">{tr("Park activities")} <ArrowUpRight size={15} aria-hidden="true" /></Link>

      {(!state.onboarding.completedAt || showGuide) && (
        <section id="first-session-guide" className="card-soft p-5 md:p-6" aria-labelledby="first-day-title" data-testid="first-session-guide">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="kicker mb-2">A gentle first day</p>
              <h2 id="first-day-title" className="font-display text-[24px] italic">Four small things to try.</h2>
              <p className="mt-1 text-[11.5px] text-muted-foreground">Each step is saved in this browser, so you can leave and come back.</p>
            </div>
            <span className="rounded-full border border-border bg-card px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{onboardingDone}/4 complete</span>
          </div>
          <div className="mt-4 md:hidden">
            <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Next step</p>
            {nextOnboardingStep && onboardingStepNode(nextOnboardingStep, nextOnboardingIndex)}
            <details className="mt-3 rounded-2xl border border-border/70 bg-secondary/25 px-3 py-2">
              <summary className="cursor-pointer list-none text-[10.5px] font-semibold text-muted-foreground">View all four steps</summary>
              <div className="mt-2 grid gap-2">
                {onboardingSteps.map((step, index) => onboardingStepNode(step, index))}
              </div>
            </details>
          </div>
          <div className="mt-4 hidden gap-2.5 md:grid md:grid-cols-4">
            {onboardingSteps.map((step, index) => onboardingStepNode(step, index))}
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
        {/* ——— the room ——— */}
        <section className="card-soft relative self-start overflow-hidden" aria-label={`${state.custom.name}’s room`}>
          <div ref={roomFrame} className="relative h-[440px] bg-[#f4f1ea] md:h-[500px]">
            <RoomCanvas custom={state.custom} room={displayRoom} mood={state.energy < 25 ? 'sleepy' : 'happy'} reduced={state.motion || state.quiet}
              brightness={roomLight === 'night' ? 0.48 : roomLight === 'dusk' ? 0.76 : 1} lightweight={state.renderQuality === 'performance'}
              sleeping={sleeping} feeding={eating?.type} decorating={decorating} theme={state.roomTheme} wallColor={state.roomWallColor} floorTone={state.roomFloorTone} onPet={eating || sleeping ? undefined : petIt} onDecorMove={moveRoomItem} onDecorSelect={setSelectedDecor}
              onDecorBlocked={showBlockedPlacement}
              className="absolute inset-0" label={`${state.custom.name}'s little room`} />
            <div hidden={photoMode} aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-[#25334d]/20 transition-opacity duration-700 motion-reduce:transition-none ${sleeping ? 'opacity-100' : 'opacity-0'}`} />
            {!photoMode && <>
            {hungry && !sleeping && !eating && <div role="status" className="absolute left-1/2 top-[38%] z-20 flex max-w-[82%] -translate-x-1/2 items-center gap-2 rounded-2xl border border-clay/30 bg-card/95 px-4 py-2.5 text-[12px] text-foreground shadow-lg"><span aria-hidden="true" className="text-lg">🍽</span><span>{state.custom.name}: I’m hungry… Could you feed me?</span><button className="rounded-full bg-clay px-3 py-1 text-white" onClick={() => setFoodOpen(true)}>{tr("Feed")}</button></div>}
            {sleeping && <div className="pointer-events-none absolute left-1/2 top-[42%] z-20 -translate-x-1/2 rounded-full bg-[#25334d]/65 px-3 py-1 text-sm tracking-[.3em] text-white">z z Z</div>}
            {sleeping && <button onClick={toggleRest} className="absolute bottom-7 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/40 bg-card/95 px-5 py-2.5 text-xs shadow-lg"><Sun size={14} /> Wake up {state.custom.name}</button>}
            {hearts.map(id => (
              <span key={id} className="pointer-events-none absolute left-1/2 top-[24%] z-30 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both] text-clay">
                <Heart size={30} fill="currentColor" strokeWidth={0} />
              </span>
            ))}
            {/* room chrome */}
            <div className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex items-start justify-between p-5 md:p-6">
              <div>
                <h2 className={`font-display text-[21px] italic ${sleeping ? 'text-white' : ''}`}>{state.custom.name}’s little room</h2>
                <p className={`mt-1 max-w-[200px] text-[11px] ${sleeping ? 'text-white/75' : 'text-muted-foreground'}`}>{sleeping ? 'Lights down. A little time to dream.' : hungry ? `A little tummy rumble. ${state.custom.name} is ready for a snack.` : decorating ? 'Drag pieces into place. Tap one to put it away.' : 'A sunlit corner, just for you.'}</p>
              </div>
              <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
              <button disabled={!!eating || sleeping} onClick={() => { setDecorating(d => !d); setSelectedDecor(null); setDecorHistory([]); setWallPreview(null) }}
                className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[11px] backdrop-blur transition-colors ${decorating ? 'border-clay bg-clay text-white' : 'border-border bg-card/80 text-muted-foreground hover:border-neutral-400 hover:text-foreground'}`}>
                <Pencil size={11} /> {decorating ? 'Done' : 'Decorate'}
              </button>
              {decorating && (
                <button onClick={undoDecor} disabled={decorHistory.length === 0}
                  title={decorHistory.length ? 'Undo the last room change' : 'No changes to undo'}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-4 py-1.5 text-[11px] text-foreground backdrop-blur transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40">
                  <Undo2 size={12} /> Undo
                </button>
              )}
              </div>
            </div>
            {/* decor catalog */}
            {decorating && selectedItem && (
              <div className="absolute bottom-[62px] left-1/2 z-30 flex w-max max-w-[94%] -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur sm:flex-row">
                <span className="text-[10px] font-semibold text-foreground">Adjust {selectedName}</span>
                <NudgeControls
                  label={selectedName}
                  onMove={(dx, dy) => nudgeRoomItem(selectedItem.id, dx, dy)}
                  onReset={() => moveRoomItem(selectedItem.id, 50, 50)}
                />
              </div>
            )}
            {decorating && (
              <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-full border border-border bg-card/90 p-1.5 shadow-lg backdrop-blur">
                {selectedItem && canRotateRoomDecor(selectedItem.type) && (
                  <button type="button" onClick={() => rotateRoomItem(selectedItem)}
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-[11px] text-foreground hover:bg-secondary">
                    Rotate 90°
                  </button>
                )}
                {selectedItem && (
                  <button onClick={() => { rememberRoom(); removeDecor(selectedItem.id); setSelectedDecor(null) }}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-clay px-3 py-1.5 text-[11px] text-white transition-colors hover:bg-[#b35f3c]">
                    <X size={11} /> {tr("Put away the")} {selectedName.toLowerCase()}
                  </button>
                )}
                {DECOR_CATALOG.map(d => (
                  <button key={d.type} onClick={() => addRoomItem(d.type)}
                    className="shrink-0 rounded-full px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                    + {d.name}
                  </button>
                ))}
              </div>
            )}
            </>}
          </div>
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
              <button className="btn-ghost" onClick={() => {
                rememberRoom()
                update(saved => ({
                  ...saved, room: saved.room.map(item => item.id === selectedItem.id
                    ? { ...item, rotation: (item.rotation ?? 0) >= 180 ? -165 : (item.rotation ?? 0) + 15 }
                    : item),
                }))
              }}>Rotate furniture</button>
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
          </div>}
          <details className="group border-t border-border/60 bg-card/80" data-testid="room-style-panel">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[11px] font-medium text-muted-foreground transition hover:text-foreground">
              <span className="flex items-center gap-2"><Sparkles size={13} /> Room studio · {state.roomTheme === 'studio' ? 'Desktop studio' : 'Cozy cottage'}</span>
              <span className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground/70 group-open:rotate-180 transition-transform">⌄</span>
            </summary>
            <div className="grid gap-3 px-5 pb-4 sm:grid-cols-[auto_1fr] sm:items-start">
              <div>
                <label className="flex flex-wrap items-center gap-2 text-xs">{tr('Room lighting')}
                  <select className="rounded border p-1" value={preferences.roomLight} onChange={event => writeCarePreferences({ roomLight: event.target.value as typeof preferences.roomLight })}>
                    <option value="auto">{tr("Local time")}</option><option value="day">{tr("Day")}</option><option value="dusk">{tr("Dusk")}</option><option value="night">{tr("Night")}</option>
                  </select>
                </label>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Room theme</p>
                <div className="mt-2 flex gap-2">
                  {(['cozy', 'studio'] as const).map(theme => (
                    <button key={theme} type="button" onClick={() => update(s => { s.roomTheme = theme; return s })}
                      className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${state.roomTheme === theme ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:border-neutral-400'}`}>
                      {theme === 'cozy' ? 'Cozy cottage' : 'Desktop studio'}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn-ghost mt-3" onClick={() => setConfirmRoomReset(true)}>Reset furniture layout</button>
              </div>
              {state.roomTheme === 'studio' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Wall finish</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {WALL_COLORS.map((color, index) => (
                        <button key={color} type="button" aria-label={`Wall finish ${index + 1}`} title={`Wall finish ${index + 1}`} onClick={() => update(s => { s.roomWallColor = color; return s })}
                          className={`h-7 w-7 rounded-full border-2 transition ${state.roomWallColor === color ? 'border-primary scale-110' : 'border-white/80 hover:scale-105'}`} style={{ backgroundColor: color }} />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Floor tone</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {FLOOR_THEMES.map(([base], index) => (
                        <button key={base} type="button" aria-label={`Floor tone ${index + 1}`} title={`Floor tone ${index + 1}`} onClick={() => update(s => { s.roomFloorTone = index; return s })}
                          className={`h-7 w-7 rounded-full border-2 transition ${state.roomFloorTone === index ? 'border-primary scale-110' : 'border-white/80 hover:scale-105'}`} style={{ backgroundColor: base }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </details>
          {eating && (
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card/95 px-4 py-2 text-[12px] shadow-lg">
              {(() => { const FoodIcon = FOOD_ICON[eating.type]; return <FoodIcon size={20} className={FOOD_TINT[eating.type].split(' ')[1]} /> })()}
              {state.custom.name} is enjoying {eating.name.toLowerCase()}…
            </div>
          )}
          <div className="relative z-10 flex h-12 items-center justify-between border-t border-border/60 bg-card/70 px-5 text-[11px] text-muted-foreground backdrop-blur">
            <span className="flex items-center gap-2"><Sparkles size={13} /> {sleeping ? 'Resting · a little time to recharge' : hungry ? 'A little tummy rumble' : state.quiet ? 'Quiet mode · a little less motion' : 'A warm, unhurried afternoon'}</span>
            <span className="hidden items-center gap-2 sm:flex">{sleeping ? 'Sweet dreams' : `Click ${state.custom.name} to say hello`} <Heart size={12} /></span>
          </div>
        </section>

        {/* ——— moments ——— */}
        <div>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-[24px] italic">{tr("Make a little moment.")}</h2>
            <span className="text-[11px] text-muted-foreground">{tr("Something small, something good.")}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { to: '/customize', icon: Sparkles, tint: 'bg-clay-soft text-clay', title: 'A look that feels like you', sub: 'Colors, companions & details' },
              { to: '/world', icon: Globe2, tint: 'bg-sage-soft text-sage', title: 'Take your companion outside', sub: 'Enter the shared Sunny Meadow' },
              { to: '/memories', icon: Moon, tint: 'bg-mist-soft text-mist', title: 'Keep the good bits', sub: 'A little book of shared moments' },
            ].map(c => (
              <Link key={c.to} to={c.to}
                className="card-soft group flex min-h-[112px] items-center gap-4 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_20px_40px_-20px_rgba(0,0,0,0.18)]">
                <span className={`grid h-[46px] w-[46px] shrink-0 place-items-center rounded-2xl ${c.tint}`}>
                  <c.icon size={19} strokeWidth={1.6} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold leading-snug">{c.title}</span>
                  <span className="mt-1 block text-[10.5px] leading-snug text-muted-foreground">{c.sub}</span>
                </span>
                <ArrowUpRight size={15} className="ml-auto shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            ))}
          </div>
        </div>
        </div>

        {/* ——— wellbeing ——— */}
        <aside className="card-soft flex flex-col gap-5 p-6" aria-label="Companion wellbeing">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold tracking-wide">{tr("A little check-in")}</h3>
            <Sparkles size={15} className="text-butter" />
          </div>
          <div className="rounded-2xl bg-secondary/70 p-5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{tr("Fullness")}</span><span>{hungry ? 'Time for a snack' : full ? 'Comfortably full' : 'Ready for a snack'}</span>
            </div>
            <div className="font-display mt-2 text-[40px] leading-none">
              {state.fullness}<span className="ml-1 align-top text-[12px] text-muted-foreground">%</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-300/60" role="progressbar" aria-label={tr("Fullness")} aria-valuenow={state.fullness} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-gradient-to-r from-clay to-butter transition-all duration-500" style={{ width: `${state.fullness}%` }} />
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">{full ? 'You can still try another food. Fullness tops out at 100%.' : 'A fish adds 60 points of fullness.'}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Last fed {state.onboarding.fed ? new Date(state.lastFedAt).toLocaleString() : '—'}
              {' · '}Last rested {preferences.lastRestAt ? new Date(preferences.lastRestAt).toLocaleString() : '—'}
            </p>
          </div>
          <div className="flex items-center justify-between text-[12px]">
            <span className="flex items-center gap-2 text-muted-foreground"><Bone size={14} /> {tr("Energy")}</span>
            <strong className="font-display text-[18px]">{state.energy}%</strong>
          </div>
          <div className="text-[11px] leading-relaxed text-muted-foreground" aria-live="polite">
            {!sleeping && wellbeing.energy <= 30 && (
              <p>{state.custom.name} is getting tired. A rest helps before running out of energy.</p>
            )}
            {!sleeping && wellbeing.fullness <= 30 && (
              <p>{state.custom.name} is getting hungry. A snack will make active play easier.</p>
            )}
          </div>
          <div className="h-px bg-border/70" />
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {sleeping ? `${state.custom.name} is sleeping peacefully. Wake up when you’re ready · +20 energy, up to 100%.` : hungry ? `${state.custom.name} has not eaten for 30 minutes and is asking for food.` : full ? 'A happy tummy can still enjoy a little taste. Pick any food to share another moment.' : 'Choose a snack and see exactly how it helps.'}
          </p>
          <button className="btn-ink w-full" disabled={!!eating || sleeping} onClick={() => setFoodOpen(true)}>
            <Fish size={15} /> {sleeping ? 'Sleeping…' : eating ? 'Eating…' : `Feed ${state.custom.name}`}
          </button>
          <button className="btn-ghost w-full" disabled={!!eating} onClick={toggleRest}>
            {sleeping ? <Sun size={15} /> : <Moon size={15} />} {sleeping ? 'Wake up' : 'Take a quiet rest'}
          </button>
          <div className="my-2 h-px bg-border/70" />
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="kicker">World readiness</span>
              <span className={`text-[11px] font-semibold ${wellbeing.readiness >= 55 ? 'text-sage' : 'text-clay'}`}>{wellbeing.readiness}%</span>
            </div>
            <div className="mt-3 space-y-2">
              {[
                ['Fullness', wellbeing.fullness, 'bg-clay'],
                ['Energy', wellbeing.energy, 'bg-sage'],
              ].map(([label, value, tone]) => (
                <div key={String(label)}>
                  <div className="mb-1 flex justify-between text-[10px] text-muted-foreground"><span>{label}</span><span>{value as number}%</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-300/60">
                    <div className={`h-full rounded-full ${tone as string} transition-all duration-500`} style={{ width: `${value as number}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">
              {wellbeing.canFetch ? 'Ready for active play, fetch and social interactions.' : 'Feed or rest before active play. Gentle petting is still available.'}
            </p>
            <div className="mt-3 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5">
              <div className="flex items-center justify-between text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                <span>Field notes</span>
                <span>{discovered.length}/{WORLD_ZONES.length}</span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-300/60">
                <div className="h-full rounded-full bg-[#718f77] transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
                {nextZone ? <>Next blank page: <strong className="font-medium text-foreground">{nextZone.name}</strong></> : 'Every zone has a field note.'}
              </p>
            </div>
            <Link to="/world" className="btn-ink mt-3 w-full">
              Take {state.custom.name} outside <ArrowUpRight size={15} />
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

      {/* ——— food dialog ——— */}
      <Dialog open={foodOpen} onOpenChange={setFoodOpen}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[24px] italic">{tr("A little something to eat.")}</DialogTitle>
          </DialogHeader>
          <DialogDescription className="text-[12.5px] text-muted-foreground">Fullness is {state.fullness}%. Choose a food — food is free in this little world.</DialogDescription>
          <div className="mt-3 space-y-2.5">
            {FOODS.map(f => {
              const Icon = FOOD_ICON[f.type]
              return (
                <button key={f.type}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border bg-card p-4 text-left transition-all duration-150 hover:border-neutral-400 hover:bg-secondary/60 active:scale-[0.99]"
                  onClick={() => startFeeding(f)}>
                  <span className={`grid h-12 w-12 place-items-center rounded-xl ${FOOD_TINT[f.type]}`}><Icon size={20} strokeWidth={1.6} /></span>
                  <span>
                    <strong className="block text-[13.5px]">{preferences.foodNames[f.type] || f.name}</strong>
                    {preferences.foodNames[f.type] && <span className="block text-[11px] text-muted-foreground">{f.name}</span>}
                    <span className="text-[11.5px] text-muted-foreground">{tr("Fullness")} {state.fullness}% → {Math.min(100, state.fullness + f.gain)}%</span>
                  </span>
                  <em className="ml-auto rounded-full bg-primary px-3 py-1 text-[11px] not-italic text-primary-foreground">{state.fullness >= 100 ? 'Just for fun' : `+${Math.min(f.gain, 100 - state.fullness)}`}</em>
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
import { useTranslation } from '../lib/i18n'
