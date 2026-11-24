import { useRef, useState, type PointerEvent } from 'react'
import { Apple, GripHorizontal, Heart, X } from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'

/** The always-on desktop companion: a small draggable window with feed & play. */
export default function DesktopPet() {
  const { state, feed, setDesktop } = usePet()
  const [pos, setPos] = useState({ x: Math.max(8, window.innerWidth - 292), y: Math.max(8, window.innerHeight - 400) })
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const [hearts, setHearts] = useState<number[]>([])

  const down = (e: PointerEvent) => {
    ;(e.target as Element).setPointerCapture(e.pointerId)
    drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y }
  }
  const move = (e: PointerEvent) => {
    if (!drag.current) return
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - 280, drag.current.x + e.clientX - drag.current.px)),
      y: Math.max(8, Math.min(window.innerHeight - 120, drag.current.y + e.clientY - drag.current.py)),
    })
  }
  const up = () => { drag.current = null }

  const play = () => {
    setHearts(h => [...h, Date.now()])
    setTimeout(() => setHearts(h => h.slice(1)), 1200)
    toast(`${state.custom.name} is having a little play.`)
  }
  const giveFood = () => {
    if (state.fullness >= 80) { toast('Already comfortably full. Try play instead.'); return }
    feed(20)
    toast(`A little apple. Fullness ${state.fullness}% → ${Math.min(100, state.fullness + 20)}%.`)
  }

  return (
    <div className="fixed z-40 w-[268px] overflow-hidden rounded-[1.4rem] border border-border/80 bg-card/95 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.35)] backdrop-blur"
      style={{ left: pos.x, top: pos.y }} role="dialog" aria-label="Desktop companion">
      <div className="flex cursor-grab touch-none items-center justify-between border-b border-border/60 bg-secondary/60 px-3.5 py-2 active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground"><GripHorizontal size={13} /> On your desktop</span>
        <button className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-neutral-200 hover:text-foreground" aria-label="Close desktop companion" onClick={() => setDesktop(false)}>
          <X size={13} />
        </button>
      </div>
      <div className="relative h-[190px] bg-[radial-gradient(100%_90%_at_50%_25%,#ffffff_0%,#efefec_75%,#e5e5e1_100%)]">
        <PetCanvas custom={state.custom} mood={state.energy < 25 ? 'sleepy' : 'happy'} reduced={state.motion || state.quiet} mode="pet" onPet={play}
          className="absolute inset-0 cursor-pointer" label={`Pet ${state.custom.name}`} />
        {hearts.map(id => (
          <span key={id} className="pointer-events-none absolute left-1/2 top-[14%] z-10 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both] text-clay">
            <Heart size={22} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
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
