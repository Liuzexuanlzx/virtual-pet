import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Apple, GripHorizontal, Heart, X } from 'lucide-react'
import { toast } from 'sonner'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'
import { readPetChatHistory, subscribePetChat, type PetChatMessage } from '../lib/aiProvider'

/** The always-on desktop companion: a small draggable window with feed & play. */
export default function DesktopPet() {
  const { state, feed, setDesktop } = usePet()
  const [pos, setPos] = useState({ x: Math.max(8, window.innerWidth - 292), y: Math.max(8, window.innerHeight - 400) })
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const [hearts, setHearts] = useState<number[]>([])
  const [chatHistory, setChatHistory] = useState<PetChatMessage[]>(readPetChatHistory)

  useEffect(() => subscribePetChat(setChatHistory), [])
  const latestPetLine = [...chatHistory].reverse().find(item => item.role === 'pet')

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
    <div className="neu-card fixed z-40 w-[276px] overflow-hidden"
      style={{ left: pos.x, top: pos.y }} role="dialog" aria-label="Desktop companion">
      <div className="ui-shell-header flex cursor-grab touch-none items-center justify-between border-b border-white/75 px-3.5 py-2.5 active:cursor-grabbing"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span className="ui-accent-text flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em]"><GripHorizontal size={13} /> On your desktop</span>
        <button className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/80 hover:text-foreground" aria-label="Close desktop companion" onClick={() => setDesktop(false)}>
          <X size={13} />
        </button>
      </div>
      <div className="relative h-[190px] bg-[radial-gradient(100%_90%_at_50%_25%,rgba(255,255,255,0.95)_0%,rgba(255,255,255,0.45)_75%,rgba(255,255,255,0.2)_100%)]">
        <PetCanvas custom={state.custom} mood={state.energy < 25 ? 'sleepy' : 'happy'} reduced={state.motion || state.quiet} mode="pet" onPet={play}
          className="absolute inset-0 cursor-pointer" label={`Pet ${state.custom.name}`} />
        {hearts.map(id => (
          <span key={id} className="ui-accent-2-text pointer-events-none absolute left-1/2 top-[14%] z-10 -translate-x-1/2 animate-[heartup_1.2s_ease-out_both]">
            <Heart size={22} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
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
          disabled={state.fullness >= 80} onClick={giveFood}>
          <Apple size={12} /> Feed
        </button>
        <button className="ui-gradient-alt inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold transition-all hover:brightness-105 active:scale-95" onClick={play}>
          <Heart size={12} /> Play
        </button>
      </div>
    </div>
  )
}
