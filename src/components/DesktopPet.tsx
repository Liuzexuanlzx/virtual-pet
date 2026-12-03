import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react'
import { Apple, GripHorizontal, Heart, X } from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'
import type { PetGesture, PetPreview } from '../three/pet'
import { completedMeal, isHungry } from '../lib/hunger'
import { derivePetWellbeing } from '../world/petWellbeing'
import { readPetChatHistory, subscribePetChat, type PetChatMessage } from '../lib/aiProvider'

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
export default function DesktopPet() {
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
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', resize)
    const observer = new ResizeObserver(entries => setPanelHeight(entries[0].target.getBoundingClientRect().height))
    if (panel.current) observer.observe(panel.current)
    return () => { observer.disconnect(); window.removeEventListener('resize', resize) }
  }, [])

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
    window.addEventListener('pagehide', remember)
    return () => {
      remember()
      window.removeEventListener('pagehide', remember)
      window.clearTimeout(napTimer.current)
    }
  }, [])

  const takeInitiative = useEffectEvent(() => {
    if (document.hidden || state.quiet || state.sleeping || napping || drag.current || Date.now() - lastInteraction.current < 8_000) return
    if (state.energy <= 20) {
      setNapping(true)
      setActivityNote(`${name} started a short nap because energy was ${state.energy}%.`)
      napTimer.current = window.setTimeout(() => {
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
    const timer = window.setInterval(takeInitiative, delay)
    return () => window.clearInterval(timer)
  }, [frequency])

  const recordInteraction = (preferenceChange: number) => {
    lastInteraction.current = Date.now()
    const { preference } = readActivity()
    saveActivity({ preference: clamp(preference + preferenceChange, -5, 5), lastSeen: Date.now() })
  }
  const play = () => {
    if (napping || !wellbeing.canPlay) return
    recordInteraction(1)
    setPreview({ kind: 'play' })
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    toast(`${state.custom.name} is having a little play.`)
  }
  const reactToPet = (gesture: PetGesture, alternate: boolean) => {
    if (gesture !== 'relax') recordInteraction(-1)
    const reaction = {
      head: alternate ? 'tilts their head to the left' : 'tilts their head to the right',
      body: alternate ? 'gives a little stretch' : 'hops in place',
      tail: alternate ? 'gives a slow tail wag' : 'wags their tail excitedly',
      hold: 'settles into the gentle petting',
      relax: 'relaxes after being petted for a while',
    }[gesture]
    setActivityNote(`${name} ${reaction}.`)
  }
  const giveFood = () => {
    if (state.fullness >= 80) { toast('Already comfortably full. Try play instead.'); return }
    lastInteraction.current = Date.now()
    feed(20)
    toast(`A little apple. Fullness ${state.fullness}% → ${Math.min(100, state.fullness + 20)}%.`)
  }

  return (
    <div ref={panel} className="neu-card fixed z-40 max-h-[calc(100dvh-16px)] overflow-y-auto"
      style={{ left: x, top: y, width }} role="dialog" aria-label="Desktop companion">
      <div className="ui-shell-header flex cursor-grab touch-none items-center justify-between border-b border-white/75 px-3.5 py-2.5 active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
        <span className="ui-accent-text flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em]"><GripHorizontal size={13} /> On your desktop</span>
        <button className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/80 hover:text-foreground" aria-label="Close desktop companion" onClick={() => setDesktop(false)}>
          <X size={13} />
        </button>
      </div>
      <div className="relative h-[190px] bg-[radial-gradient(100%_90%_at_50%_25%,rgba(255,255,255,0.95)_0%,rgba(255,255,255,0.45)_75%,rgba(255,255,255,0.2)_100%)]">
        <PetCanvas custom={state.custom} mood={napping || state.sleeping ? 'sleepy' : wellbeing.mood} reduced={state.motion || state.quiet} mode="pet" onPet={play} onPetGesture={reactToPet} preview={preview}
          className="absolute inset-0 cursor-pointer" label={`Pet ${state.custom.name}`} />
        {hearts.map(id => (
          <span key={id} className="ui-accent-2-text pointer-events-none absolute left-1/2 top-[14%] z-10 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both]">
            <Heart size={22} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
      </div>
      <label className="flex items-center gap-3 border-t border-white/75 px-3.5 py-2 text-[11px] text-muted-foreground">
        Size
        <input type="range" className="min-w-0 flex-1 accent-[#5E8BFF]" min={minWidth} max={maxWidth} value={Math.round(width)}
          aria-label="Desktop companion size" onChange={event => resizePanel(Number(event.target.value))} />
      </label>
      <div className="space-y-2 px-3.5 pb-2">
        {activityNote && <p className="text-[11px] leading-snug text-muted-foreground" role="status">{activityNote}</p>}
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
      {latestPetLine && (
        <p className="border-t border-white/70 bg-white/70 px-3.5 py-2 text-[11px] leading-snug text-foreground/85">
          <span className="ui-accent-text font-semibold">{state.custom.name}: </span>
          {latestPetLine.text}
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-white/75 px-3 py-2.5">
        <span className="mr-auto min-w-0 truncate font-display text-[14px] text-foreground">{state.custom.name}</span>
        <button className="neu-btn-primary h-8 px-3.5 text-[11px]"
          disabled={state.fullness >= 80 || state.sleeping || napping} onClick={giveFood}>
          <Apple size={12} /> Feed
        </button>
        <button className="ui-gradient-alt inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold transition-all hover:brightness-105 active:scale-95 disabled:opacity-40" disabled={!wellbeing.canPlay || napping} onClick={play}>
          <Heart size={12} /> Play
        </button>
      </div>
    </div>
  )
}
