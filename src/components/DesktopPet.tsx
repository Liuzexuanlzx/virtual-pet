import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Apple, GripHorizontal, Heart, X } from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'
import type { PetGesture } from '../three/pet'

const PLACEMENT_KEY = 'virtual-pet-desktop-placement'
const DEFAULT_WIDTH = 268
const MIN_WIDTH = 218
const MAX_WIDTH = 420
const EDGE = 8
type Placement = { x: number; y: number; width: number }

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
  const { state, feed, setDesktop } = usePet()
  const [placement, setPlacement] = useState(readPlacement)
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  const [panelHeight, setPanelHeight] = useState(300)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; px: number; py: number; x: number; y: number } | null>(null)
  const [hearts, setHearts] = useState<number[]>([])
  const [playPreview, setPlayPreview] = useState(0)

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

  const play = () => {
    setPlayPreview(count => count + 1)
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    toast(`${state.custom.name} is having a little play.`)
  }
  const reactToPet = (gesture: PetGesture) => {
    const reaction = {
      head: 'tilts their head',
      body: 'hops in place',
      tail: 'wags their tail',
      hold: 'settles into the gentle petting',
    }[gesture]
    toast(`${state.custom.name} ${reaction}.`)
  }
  const giveFood = () => {
    if (state.fullness >= 80) { toast('Already comfortably full. Try play instead.'); return }
    feed(20)
    toast(`A little apple. Fullness ${state.fullness}% → ${Math.min(100, state.fullness + 20)}%.`)
  }

  return (
    <div ref={panel} className="fixed z-40 max-h-[calc(100dvh-16px)] overflow-y-auto rounded-[1.4rem] border border-border/80 bg-card/95 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.35)] backdrop-blur"
      style={{ left: x, top: y, width }} role="dialog" aria-label="Desktop companion">
      <div className="flex cursor-grab touch-none items-center justify-between border-b border-border/60 bg-secondary/60 px-3.5 py-2 active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
        <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground"><GripHorizontal size={13} /> On your desktop</span>
        <button className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-neutral-200 hover:text-foreground" aria-label="Close desktop companion" onClick={() => setDesktop(false)}>
          <X size={13} />
        </button>
      </div>
      <div className="relative bg-[radial-gradient(100%_90%_at_50%_25%,#ffffff_0%,#efefec_75%,#e5e5e1_100%)]" style={{ aspectRatio: '268 / 190' }}>
        <PetCanvas custom={state.custom} mood={state.energy < 25 ? 'sleepy' : 'happy'} reduced={state.motion || state.quiet} mode="pet" onPet={play} onPetGesture={reactToPet} playPreview={playPreview}
          className="absolute inset-0 cursor-pointer" label={`Pet ${state.custom.name}`} />
        {hearts.map(id => (
          <span key={id} className="pointer-events-none absolute left-1/2 top-[14%] z-10 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both] text-clay">
            <Heart size={22} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
      </div>
      <label className="flex items-center gap-3 border-t border-border/60 px-3.5 py-2 text-[11px] text-muted-foreground">
        Size
        <input type="range" className="min-w-0 flex-1 accent-clay" min={minWidth} max={maxWidth} value={Math.round(width)}
          aria-label="Desktop companion size" onChange={event => resizePanel(Number(event.target.value))} />
      </label>
      <div className="px-3.5 pb-2">
        <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => {
          setPlayPreview(count => count + 1)
          toast(`Play preview: ${state.custom.name} takes a little hop.`)
        }}>Preview play</button>
      </div>
      <div className="flex items-center gap-2 border-t border-border/60 px-3 py-2.5">
        <span className="mr-auto min-w-0 truncate font-display text-[14px] italic">{state.custom.name}</span>
        <button className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[11px] font-medium text-primary-foreground transition-all hover:bg-neutral-700 active:scale-95 disabled:opacity-40"
          disabled={state.fullness >= 80} onClick={giveFood}>
          <Apple size={12} /> Feed
        </button>
        <button className="inline-flex h-8 items-center gap-1.5 rounded-full bg-clay px-3.5 text-[11px] font-medium text-white transition-all hover:bg-[#b55f3c] active:scale-95" onClick={play}>
          <Heart size={12} /> Play
        </button>
      </div>
    </div>
  )
}
