import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Apple, BookOpen, Cookie, Fish, Globe2, GripHorizontal, Heart, Home, Moon, Palette, Sun, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'
import type { PetGesture, PetPreview } from '../three/pet'
import { completedMeal, isHungry } from '../lib/hunger'
import { derivePetWellbeing } from '../world/petWellbeing'
import { emitPetCareEvent, readPetChatHistory, subscribePetChat, type PetChatMessage } from '../lib/aiProvider'
import { recordRest, useCarePreferences } from '../lib/care-preferences'
import { playSound } from '../lib/sound'
import { useTranslation } from '../lib/i18n'
import { FOODS } from '../types/pet'

const PLACEMENT_KEY = 'virtual-pet-desktop-placement'
const DEFAULT_WIDTH = 268
const MIN_WIDTH = 218
const MAX_WIDTH = 420
const EDGE = 8
const ACTIVITY_KEY = 'virtual-pet-desktop-activity'
const RETURN_INTERVAL = 24 * 60 * 60 * 1_000
const ACTIVITY_INTERVALS = { off: 0, gentle: 120_000, frequent: 45_000 } as const
type ActivityFrequency = keyof typeof ACTIVITY_INTERVALS
type ActivityPreferences = { frequency: ActivityFrequency; preference: number; lastSeen: number | null }
const PREVIEWS = { play: 'Play', head: 'Head tap', body: 'Body tap', tail: 'Tail tap', hold: 'Sustained petting' } as const
type PreviewChoice = keyof typeof PREVIEWS
type Placement = { x: number; y: number; width: number }
type Food = (typeof FOODS)[number]
const foodIcons = { apple: Apple, biscuit: Cookie, fish: Fish }
const destinations = [
  { path: '/', label: 'My room', icon: Home },
  { path: '/customize', label: 'Customize', icon: Palette },
  { path: '/park-date', label: 'Visit Sunny Park', icon: Globe2 },
  { path: '/memories', label: 'Memories', icon: BookOpen },
]

function readActivity(): ActivityPreferences {
  const defaults: ActivityPreferences = { frequency: 'gentle', preference: 0, lastSeen: null }
  try {
    const saved: Partial<ActivityPreferences> = JSON.parse(localStorage.getItem(ACTIVITY_KEY) ?? '{}') ?? {}
    return {
      frequency: saved.frequency === 'off' || saved.frequency === 'frequent' ? saved.frequency : defaults.frequency,
      preference: typeof saved.preference === 'number' && Number.isFinite(saved.preference) ? clamp(saved.preference, -5, 5) : defaults.preference,
      lastSeen: typeof saved.lastSeen === 'number' && Number.isFinite(saved.lastSeen) && saved.lastSeen > 0 && saved.lastSeen <= Date.now() ? saved.lastSeen : null,
    }
  } catch {
    return defaults
  }
}

function saveActivity(changes: Partial<ActivityPreferences>) {
  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify({ ...readActivity(), ...changes }))
  } catch { /* Storage is optional for the desktop companion. */ }
}

function readPlacement(): Placement {
  const fallback = { x: window.innerWidth - DEFAULT_WIDTH - 24, y: window.innerHeight - 400, width: DEFAULT_WIDTH }
  try {
    const saved: Partial<Placement> | null = JSON.parse(localStorage.getItem(PLACEMENT_KEY) ?? 'null')
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.width)) {
      return saved as Placement
    }
  } catch { /* A browser that blocks storage still supports moving the panel. */ }
  return fallback
}

function savePlacement(placement: Placement) {
  try {
    localStorage.setItem(PLACEMENT_KEY, JSON.stringify(placement))
  } catch { /* Keep the current session usable when storage is unavailable. */ }
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

/** The always-on desktop companion: a small draggable window with feed & play. */
export default function DesktopPet({ floatingWindow, staticPreview = false }: { floatingWindow?: Window; staticPreview?: boolean }) {
  const tr = useTranslation()
  const navigate = useNavigate()
  const preferences = useCarePreferences()
  const { state, feed, update, setDesktop } = usePet()
  const [placement, setPlacement] = useState(readPlacement)
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  const [panelHeight, setPanelHeight] = useState(300)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; px: number; py: number; x: number; y: number } | null>(null)
  const [hearts, setHearts] = useState<number[]>([])
  const [frequency, setFrequency] = useState(() => readActivity().frequency)
  const [previewChoice, setPreviewChoice] = useState<PreviewChoice>('play')
  const [preview, setPreview] = useState<{ kind: PetPreview }>()
  const [activityNote, setActivityNote] = useState('')
  const [napping, setNapping] = useState(false)
  const [foodOpen, setFoodOpen] = useState(false)
  const [eating, setEating] = useState<Food | null>(null)
  const mealTimer = useRef<number | null>(null)
  const feedButton = useRef<HTMLButtonElement>(null)
  const firstFood = useRef<HTMLButtonElement>(null)
  const hostWindow = floatingWindow ?? window
  const lastInteraction = useRef(0)
  const napTimer = useRef<number | undefined>(undefined)
  const wellbeing = derivePetWellbeing(state)
  const { name } = state.custom
  const [chatHistory, setChatHistory] = useState<PetChatMessage[]>(readPetChatHistory)

  useEffect(() => subscribePetChat(setChatHistory), [])
  const latestPetLine = [...chatHistory].reverse().find(item => item.role === 'pet')

  const maxWidth = Math.max(1, Math.min(MAX_WIDTH, viewport.width - EDGE * 2))
  const minWidth = Math.min(MIN_WIDTH, maxWidth)
  const width = clamp(placement.width, minWidth, maxWidth)
  const maxX = viewport.width - width - EDGE
  const maxY = viewport.height - panelHeight - EDGE
  const x = clamp(placement.x, EDGE, maxX)
  const y = clamp(placement.y, EDGE, maxY)

  useEffect(() => {
    if (floatingWindow) return
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', resize)
    const observer = new ResizeObserver(entries => {
      const next = Math.round(entries[0].target.getBoundingClientRect().height)
      setPanelHeight(prev => (prev === next ? prev : next))
    })
    if (panel.current) observer.observe(panel.current)
    return () => { observer.disconnect(); window.removeEventListener('resize', resize) }
  }, [floatingWindow])

  useEffect(() => {
    if (foodOpen) firstFood.current?.focus()
  }, [foodOpen])

  useEffect(() => () => {
    if (mealTimer.current !== null) hostWindow.clearTimeout(mealTimer.current)
  }, [hostWindow])

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { pointerId: e.pointerId, px: e.clientX, py: e.clientY, x, y }
  }
  const dragPosition = (e: PointerEvent, start: NonNullable<typeof drag.current>) => ({
    x: clamp(start.x + e.clientX - start.px, EDGE, maxX),
    y: clamp(start.y + e.clientY - start.py, EDGE, maxY),
  })
  const move = (e: PointerEvent) => {
    const start = drag.current
    if (start?.pointerId !== e.pointerId) return
    setPlacement({ ...placement, ...dragPosition(e, start) })
  }
  const up = (e: PointerEvent) => {
    const start = drag.current
    if (start?.pointerId !== e.pointerId) return
    drag.current = null
    const next = { ...placement, ...dragPosition(e, start) }
    setPlacement(next)
    savePlacement(next)
  }
  const resizePanel = (nextWidth: number) => {
    const next = { x: clamp(x, EDGE, viewport.width - nextWidth - EDGE), y, width: nextWidth }
    setPlacement(next)
    savePlacement(next)
  }

  const showReturnGreeting = useEffectEvent(() => {
    const lastSeen = readActivity().lastSeen
    if (lastSeen !== null && Date.now() - lastSeen >= RETURN_INTERVAL) {
      setActivityNote(`Welcome back! ${name} missed you.`)
      setPreview({ kind: 'welcome' })
    }
    saveActivity({ lastSeen: Date.now() })
  })
  useEffect(() => {
    showReturnGreeting()
    const remember = () => saveActivity({ lastSeen: Date.now() })
    hostWindow.addEventListener('pagehide', remember)
    return () => {
      remember()
      hostWindow.removeEventListener('pagehide', remember)
      hostWindow.clearTimeout(napTimer.current)
    }
  }, [hostWindow])

  const takeInitiative = useEffectEvent(() => {
    // Keep an open food picker and any ongoing care action stable.
    if (hostWindow.document.hidden || state.quiet || state.sleeping || napping || foodOpen || eating || drag.current || Date.now() - lastInteraction.current < 8_000) return
    if (state.energy <= 20) {
      setNapping(true)
      setActivityNote(`${name} started a short nap because energy was ${state.energy}%.`)
      napTimer.current = hostWindow.setTimeout(() => {
        update(current => {
          if (!current.sleeping) current.energy = Math.min(100, current.energy + 15)
          return current
        })
        setNapping(false)
        setActivityNote(`${name} finished the nap. Rest restores up to 15 percentage points of energy.`)
      }, 6000)
      return
    }
    if (state.fullness <= 25 || isHungry(state.lastFedAt)) {
      const reason = state.fullness <= 25 ? `fullness was ${state.fullness}%` : 'it had been half an hour since the last meal'
      update(current => {
        if (!current.sleeping && (current.fullness <= 25 || isHungry(current.lastFedAt))) {
          Object.assign(current, completedMeal(current.fullness, 12))
        }
        return current
      })
      const nextFullness = Math.min(100, state.fullness + 12)
      setActivityNote(`${name} had a snack because ${reason}. Fullness rose to ${nextFullness}%.`)
      return
    }
    if (!wellbeing.canPlay) return
    const likesPlay = Math.random() < 0.5 + readActivity().preference * 0.075
    setPreview({ kind: likesPlay ? 'play' : 'head' })
    setActivityNote(likesPlay ? `${name} looks ready to play.` : `${name} leans closer for some pets.`)
  })
  useEffect(() => {
    const delay = ACTIVITY_INTERVALS[frequency]
    if (delay === 0) return
    const timer = hostWindow.setInterval(takeInitiative, delay)
    return () => hostWindow.clearInterval(timer)
  }, [frequency, hostWindow])

  const recordInteraction = (preferenceChange: number) => {
    lastInteraction.current = Date.now()
    const { preference } = readActivity()
    saveActivity({ preference: clamp(preference + preferenceChange, -5, 5), lastSeen: Date.now() })
  }
  const play = () => {
    if (napping || eating || !wellbeing.canPlay) return
    recordInteraction(1)
    setPreview({ kind: 'play' })
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    setActivityNote(`${name} is having a little play.`)
  }
  const reactToPet = (gesture: PetGesture, alternate: boolean) => {
    if (eating || state.sleeping || napping) return
    if (gesture !== 'relax') recordInteraction(-1)
    const reaction = {
      head: alternate ? 'tilts their head to the left' : 'tilts their head to the right',
      body: alternate ? 'gives a little stretch' : 'hops in place',
      tail: alternate ? 'gives a slow tail wag' : 'wags their tail excitedly',
      hold: 'settles into the gentle petting',
      relax: 'relaxes after being petted for a while',
    }[gesture]
    setActivityNote(`${name} ${reaction}.`)
    if (gesture === 'head' || gesture === 'body' || gesture === 'tail') openFood()
  }
  const openFood = () => {
    if (state.sleeping || napping || eating || state.fullness >= 100) return
    setFoodOpen(true)
  }
  const closeFood = () => {
    setFoodOpen(false)
    feedButton.current?.focus()
  }
  const giveFood = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const type = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
    const food = FOODS.find(item => item.type === type)
    if (!food) return
    if (mealTimer.current !== null || state.sleeping || napping || state.fullness >= 100) return
    recordInteraction(0)
    const before = state.fullness
    const foodName = preferences.foodNames[food.type] || tr(food.name)
    closeFood()
    playSound(preferences.interactionSounds, state.quiet, 'feed')
    setEating(food)
    setActivityNote(`${tr('Eating')}: ${foodName}`)
    mealTimer.current = hostWindow.setTimeout(() => {
      mealTimer.current = null
      feed(food.gain)
      setEating(null)
      setActivityNote(`${tr('Fullness')}: ${before}% → ${Math.min(100, before + food.gain)}%`)
      emitPetCareEvent('feed', food.name)
    }, 3000)
  }
  const toggleRest = () => {
    if (mealTimer.current !== null || napping) return
    lastInteraction.current = Date.now()
    setFoodOpen(false)
    if (!state.sleeping) recordRest()
    update(current => {
      if (current.sleeping) current.energy = Math.min(100, current.energy + 20)
      current.sleeping = !current.sleeping
      return current
    })
    setActivityNote(tr(state.sleeping ? 'Awake' : 'Sleeping'))
    emitPetCareEvent(state.sleeping ? 'wake' : 'rest')
  }
  const close = () => floatingWindow ? floatingWindow.close() : setDesktop(false)
  const mood = state.sleeping || napping ? 'Sleeping' : { happy: 'Happy', excited: 'Excited', sleepy: 'Sleepy' }[wellbeing.mood]

  return (
    <div ref={panel} className={floatingWindow ? 'bg-background min-h-dvh' : 'neu-card fixed z-40 max-h-[calc(100dvh-16px)] overflow-y-auto'}
      style={floatingWindow ? undefined : { left: x, top: y, width }} role="dialog" aria-label={tr('Desktop companion')}
      onKeyDown={event => {
        if (event.key !== 'Escape') return
        if (foodOpen) closeFood()
        else close()
      }}>
      <div className={`ui-shell-header flex items-center justify-between border-b border-white/75 px-3.5 py-2 ${floatingWindow ? '' : 'cursor-grab touch-none active:cursor-grabbing'}`}
        onPointerDown={floatingWindow ? undefined : down} onPointerMove={floatingWindow ? undefined : move}
        onPointerUp={floatingWindow ? undefined : up} onPointerCancel={() => { drag.current = null }}>
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-foreground">
          {!floatingWindow && <GripHorizontal size={13} className="shrink-0" />} <span className="truncate">{name}</span>
        </span>
        <button className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white/80 hover:text-foreground" aria-label={tr('Close desktop companion')} onClick={close}>
          <X size={13} />
        </button>
      </div>
      <div className="relative h-[158px] bg-white/40">
        {staticPreview ? (
          <button type="button" className="grid h-full w-full place-items-center"
            aria-label={`Pet ${name}`} onClick={openFood}>
            <img className="size-28 rounded-xl object-cover" alt="" src={`${import.meta.env.BASE_URL}thumbs/${state.custom.species}.png`} />
          </button>
        ) : <PetCanvas custom={state.custom} mood={napping || state.sleeping ? 'sleepy' : wellbeing.mood}
          reduced={state.motion || state.quiet} mode="pet" onPet={openFood} onPetGesture={reactToPet} preview={preview}
          feeding={eating?.type} className="absolute inset-0 cursor-pointer" label={`Pet ${name}`} />}
        {hearts.map(id => (
          <span key={id} className="ui-accent-2-text pointer-events-none absolute left-1/2 top-[14%] z-10 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both]">
            <Heart size={22} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
      </div>
      <dl className="grid grid-cols-3 divide-x divide-white/80 border-y border-white/75 bg-white/40 py-2 text-center">
        {[[tr('Fullness'), `${wellbeing.fullness}%`], [tr('Mood'), tr(mood)], [tr('Energy'), `${wellbeing.energy}%`]].map(([label, value]) => (
          <div key={label} className="px-1 text-[11px] text-muted-foreground"><dt>{label}</dt><dd className="mt-0.5 text-sm font-semibold text-foreground">{value}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2 px-3 py-2">
        <button ref={feedButton} type="button" className="neu-btn-primary min-h-8 flex-1 justify-center px-2 text-xs"
          aria-expanded={foodOpen} disabled={state.fullness >= 100 || state.sleeping || napping || !!eating} onClick={() => foodOpen ? closeFood() : openFood()}>
          <Apple size={14} /> {tr('Feed')}
        </button>
        <button type="button" className="neu-btn-ghost min-h-8 flex-1 justify-center px-2 text-xs" disabled={!wellbeing.canPlay || napping || !!eating} onClick={play}>
          <Heart size={14} /> {tr('Play')}
        </button>
        <button type="button" className="neu-btn-ghost min-h-8 flex-1 justify-center px-2 text-xs" disabled={napping || !!eating} onClick={toggleRest}>
          {state.sleeping ? <Sun size={14} /> : <Moon size={14} />} {tr(state.sleeping ? 'Wake up' : 'Rest')}
        </button>
      </div>
      {foodOpen && <section aria-label={tr('Choose food')} className="border-y border-white/75 px-3 py-2">
        <p className="mb-1 text-xs font-semibold">{tr('Choose food')}</p>
        <form onSubmit={giveFood}>
        {FOODS.map((food, index) => {
          const Icon = foodIcons[food.type]
          return <button key={food.type} type="submit" value={food.type} ref={index === 0 ? firstFood : undefined}
            className="flex min-h-8 w-full items-center gap-2 rounded-lg px-1 text-left text-xs hover:bg-white/80">
            <Icon size={14} className="shrink-0" /><span className="flex-1">{preferences.foodNames[food.type] || tr(food.name)}</span>
            <span className="shrink-0 tabular-nums">{wellbeing.fullness}% → {Math.min(100, wellbeing.fullness + food.gain)}%</span>
          </button>
        })}
        </form>
      </section>}
      <p className="min-h-7 px-3 py-1 text-xs leading-snug text-muted-foreground" role="status">{activityNote}</p>
      <nav aria-label={tr('Companion shortcuts')} className="grid grid-cols-4 border-y border-white/75 bg-white/50 px-1 py-1.5">
        {destinations.map(({ path, label, icon: Icon }) => (
          <button key={path} type="button" className="grid min-h-10 place-items-center gap-0.5 rounded-lg px-1 text-center text-[11px] leading-tight hover:bg-white/80"
            onClick={() => { navigate(path); if (floatingWindow) window.focus() }}>
            <Icon size={15} />{tr(label)}
          </button>
        ))}
      </nav>
      <details className="px-3.5 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">{tr('Companion settings')}</summary>
      {!floatingWindow && <label className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
        Size
        <input type="range" className="min-w-0 flex-1 accent-[#5E8BFF]" min={minWidth} max={maxWidth} value={Math.round(width)}
          aria-label="Desktop companion size" onChange={event => resizePanel(Number(event.target.value))} />
      </label>}
      <div className="mt-2 space-y-2">
        <label className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          Initiative
          <select className="min-w-0 rounded-xl border border-white/80 bg-white/75 px-1.5 py-1 text-foreground" value={frequency} onChange={event => {
            const next = event.target.value as ActivityFrequency
            setFrequency(next)
            saveActivity({ frequency: next })
          }}>
            <option value="off">Off</option>
            <option value="gentle">Gentle</option>
            <option value="frequent">Frequent</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <select className="min-w-0 rounded-xl border border-white/80 bg-white/75 px-1.5 py-1 text-[11px]" aria-label="Action to preview" value={previewChoice}
            onChange={event => setPreviewChoice(event.target.value as PreviewChoice)}>
            {Object.entries(PREVIEWS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
            onClick={() => {
              setPreview({ kind: previewChoice })
              setActivityNote(`${PREVIEWS[previewChoice]} preview.`)
            }}>Preview {PREVIEWS[previewChoice].toLowerCase()}</button>
        </div>
      </div>
      </details>
      {latestPetLine && (
        <p className="border-t border-white/70 bg-white/70 px-3.5 py-2 text-[11px] leading-snug text-foreground/85">
          <span className="ui-accent-text font-semibold">{state.custom.name}: </span>
          {latestPetLine.text}
        </p>
      )}
    </div>
  )
}
