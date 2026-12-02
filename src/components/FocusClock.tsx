import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { isQuietTime, useCarePreferences, writeCarePreferences } from '../lib/care-preferences'

export default function FocusClock() {
  const tr = useTranslation()
  const { state, rest } = usePet()
  const preferences = useCarePreferences()
  const [minutes, setMinutes] = useState(25)
  const [phase, setPhase] = useState<'idle' | 'focus' | 'break' | 'ready'>('idle')
  const [deadline, setDeadline] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(0)
  const { quiet, lastFedAt, fullness, custom: { name } } = state

  useEffect(() => {
    if (deadline === null) return
    const tick = () => {
      const left = Math.max(0, deadline - Date.now())
      setRemaining(left)
      if (left) return
      setDeadline(null)
      setPhase(phase === 'focus' ? 'ready' : 'idle')
      if (!quiet && !isQuietTime(preferences, new Date())) {
        toast(phase === 'focus' ? 'Focus finished. Time for a short break.' : 'Break finished.')
      }
    }
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [deadline, phase, preferences, quiet])

  useEffect(() => {
    const baseline = Math.max(lastFedAt, preferences.reminderStartedAt)
    if (!preferences.reminders || baseline === preferences.remindedFor || fullness >= 100 || quiet) return
    const check = () => {
      const now = new Date()
      if (document.hidden || isQuietTime(preferences, now) || now.getTime() - baseline < preferences.reminderMinutes * 60_000) return
      if (writeCarePreferences({ remindedFor: baseline })) toast(`${name} might be ready for a snack.`)
    }
    const timer = window.setInterval(check, 5000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [fullness, lastFedAt, name, preferences, quiet])

  const start = (duration: number, next: 'focus' | 'break') => {
    setRemaining(duration)
    setDeadline(Date.now() + duration)
    setPhase(next)
  }
  const seconds = Math.ceil(remaining / 1000)
  return <section className="card-soft mt-6 flex flex-wrap items-center gap-3 p-4" aria-label="Focus and break timer">
    <h2 className="mr-auto text-sm font-semibold">{tr("Focus timer")}</h2>
    {phase === 'idle' ? <>
      <label className="text-xs">{tr("Minutes")} <input className="w-16 rounded border px-1" type="number" min={1} max={180} value={minutes || ''} onChange={event => setMinutes(Number(event.target.value))} /></label>
      <button className="btn-ghost" disabled={!Number.isInteger(minutes) || minutes < 1 || minutes > 180} onClick={() => start(minutes * 60_000, 'focus')}>{tr("Start focus")}</button>
    </> : phase === 'ready' ? <>
      <span role="status" className="text-sm">{tr("Focus complete")}</span>
      <button className="btn-ink" onClick={() => { rest(); writeCarePreferences({ lastRestAt: Date.now() }); start(300_000, 'break') }}>{tr("Take a 5-minute break")}</button>
    </> : <>
      <span role="timer" className="tabular-nums">{phase === 'focus' ? 'Focus' : 'Break'} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
      <button className="btn-ghost" onClick={() => {
        if (deadline === null) setDeadline(Date.now() + remaining)
        else {
          setRemaining(Math.max(0, deadline - Date.now()))
          setDeadline(null)
        }
      }}>{deadline === null ? 'Resume' : 'Pause'}</button>
    </>}
    {phase !== 'idle' && <button className="btn-ghost" onClick={() => { setDeadline(null); setPhase('idle') }}>{tr("Cancel timer")}</button>}
  </section>
}
import { useTranslation } from '../lib/i18n'
