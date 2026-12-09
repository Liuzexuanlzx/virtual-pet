import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Apple, Gamepad2, Heart, Moon, Sun } from 'lucide-react'
import PetCanvas from './PetCanvas'
import { usePet } from '../lib/store'
import { useTranslation } from '../lib/i18n'
import { derivePetWellbeing } from '../world/petWellbeing'
import { recordRest } from '../lib/care-preferences'
import { emitPetCareEvent } from '../lib/aiProvider'
import './desktop-overlay.css'

type NativePet = {
  acceptsMouse: (accept: boolean) => void
  menu: () => void
  startDrag: (x: number, y: number) => void
  moveDrag: (x: number, y: number) => void
  endDrag: () => void
}

const dragThreshold = 5

export default function DesktopOverlay() {
  const tr = useTranslation()
  const { state, feed, update } = usePet()
  const native = (window as Window & { desktopPet?: NativePet }).desktopPet
  const wellbeing = derivePetWellbeing(state)
  const [open, setOpen] = useState(false)
  const [eating, setEating] = useState(false)
  const [feedback, setFeedback] = useState<'playing' | 'sleeping' | 'hungry' | 'tired' | null>(null)
  const feedbackTimer = useRef<number | undefined>(undefined)
  const timer = useRef<number | undefined>(undefined)
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const reduce = state.motion || state.quiet
  const sleeping = state.sleeping

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('desktop-overlay')
    const hitTest = (event: MouseEvent) => {
      native?.acceptsMouse(pointer.current !== null || (event.target instanceof Element && !!event.target.closest('[data-pet-interactive]')))
    }
    const leave = () => { if (!pointer.current) native?.acceptsMouse(false) }
    window.addEventListener('mousemove', hitTest)
    root.addEventListener('mouseleave', leave)
    return () => {
      root.classList.remove('desktop-overlay')
      window.removeEventListener('mousemove', hitTest)
      root.removeEventListener('mouseleave', leave)
      window.clearTimeout(timer.current)
      window.clearTimeout(feedbackTimer.current)
      native?.endDrag()
    }
  }, [native])

  useEffect(() => {
    const away = () => setOpen(false)
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('blur', away)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('blur', away)
      window.removeEventListener('keydown', escape)
    }
  }, [])

  const pressPet = (event: PointerEvent<HTMLButtonElement>) => {
    if (!native || event.button !== 0 || pointer.current) return
    suppressClick.current = false
    pointer.current = { id: event.pointerId, x: event.screenX, y: event.screenY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const dragPet = (event: PointerEvent<HTMLButtonElement>) => {
    const start = pointer.current
    if (!native || start?.id !== event.pointerId) return
    if (!start.moved) {
      if (Math.hypot(event.screenX - start.x, event.screenY - start.y) < dragThreshold) return
      start.moved = true
      suppressClick.current = true
      setOpen(false)
      native.startDrag(start.x, start.y)
    }
    native.moveDrag(event.screenX, event.screenY)
  }
  const releasePet = (event: PointerEvent<HTMLButtonElement>) => {
    const start = pointer.current
    if (start?.id !== event.pointerId) return
    pointer.current = null
    if (start.moved) native?.endDrag()
  }

  const feedApple = () => {
    if (timer.current !== undefined || sleeping || state.fullness >= 100) return
    setOpen(false)
    setEating(true)
    timer.current = window.setTimeout(() => {
      timer.current = undefined
      setEating(false)
      feed(20)
      emitPetCareEvent('feed', 'Apple slices')
    }, 3000)
  }
  const play = () => {
    setOpen(false)
    window.clearTimeout(feedbackTimer.current)
    const result = wellbeing.canPlay ? 'playing'
      : sleeping ? 'sleeping' : wellbeing.energy < 15 ? 'tired' : 'hungry'
    setFeedback(result)
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 1600)
  }
  const rest = () => {
    setOpen(false)
    if (!sleeping) recordRest()
    update(current => {
      if (current.sleeping) current.energy = Math.min(100, current.energy + 20)
      current.sleeping = !current.sleeping
      return current
    })
    emitPetCareEvent(sleeping ? 'wake' : 'rest')
  }

  const playing = feedback === 'playing'
  const note = feedback === 'sleeping' ? 'Wake your pet to play'
    : feedback === 'tired' ? 'Your pet needs a rest'
      : feedback === 'hungry' ? 'Feed your pet before playing' : 'Playing'

  return <main className="desktop-overlay-stage" data-idle-motion={!reduce && !open && !sleeping && !eating && !playing}
    data-play-motion={!reduce && playing}>
    <PetCanvas custom={state.custom} mood={wellbeing.mood} reduced={reduce} mode="still" groundShadow={false}
      feeding={eating ? 'apple' : undefined} className="desktop-overlay-model" />
    <div className="desktop-overlay-feedback" role="status">
      {playing ? <><Heart size={23} fill="currentColor" aria-hidden="true" /><span className="sr-only">{tr(note)}</span></>
        : feedback && <span className="desktop-overlay-note">{tr(note)}</span>}
    </div>
    <button type="button" className="desktop-overlay-target" data-pet-interactive aria-label={state.custom.name}
      aria-expanded={open} aria-controls="desktop-pet-actions"
      onPointerDown={pressPet} onPointerMove={dragPet} onPointerUp={releasePet}
      onPointerCancel={releasePet} onLostPointerCapture={releasePet}
      onClick={event => {
        if (event.detail !== 0 && suppressClick.current) return
        setOpen(value => !value)
      }}
      onContextMenu={event => { if (native) { event.preventDefault(); native.menu() } }} />
    {open && <div id="desktop-pet-actions" className="desktop-overlay-actions" role="group" aria-label={tr('Desktop companion')}>
      <button type="button" className="desktop-action-feed" data-pet-interactive onClick={feedApple}
        aria-label={tr('Feed')} title={tr('Feed')} disabled={eating || sleeping || state.fullness >= 100}>
        <Apple aria-hidden="true" size={18} />
      </button>
      <button type="button" className="desktop-action-play" data-pet-interactive onClick={play}
        aria-label={tr('Play')} title={tr('Play')} disabled={eating || playing}>
        <Gamepad2 aria-hidden="true" size={18} />
      </button>
      <button type="button" className="desktop-action-rest" data-pet-interactive onClick={rest}
        aria-label={tr(sleeping ? 'Wake up' : 'Rest')} title={tr(sleeping ? 'Wake up' : 'Rest')} disabled={eating}>
        {sleeping ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
      </button>
    </div>}
  </main>
}
