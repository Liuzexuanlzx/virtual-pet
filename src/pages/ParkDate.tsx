import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Puzzle } from 'lucide-react'
import OnlinePark from '../components/OnlinePark'
import ParkPuzzle from '../components/ParkPuzzle'
import { FRIENDS } from '../types/pet'
import { usePet } from '../lib/store'
import { createUuid } from '../lib/uuid'
import { playSound } from '../lib/sound'
import { useCarePreferences } from '../lib/care-preferences'

export default function ParkDate() {
  const tr = useTranslation()
  const { state, update } = usePet()
  const preferences = useCarePreferences()
  const [friend, setFriend] = useState('Luna')
  const [puzzle, setPuzzle] = useState<string | null>(null)
  const [completed, setCompleted] = useState(false)
  const visits = state.memories.filter(memory => memory.friend === friend)
  const lastVisit = visits.at(-1)
  const activities = [...new Set(visits.map(memory => memory.activity))]
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link className="btn-ghost" to="/world"><ArrowLeft aria-hidden="true" size={16} /> Sunny Meadow</Link>
    <h1 className="font-display text-4xl">{tr("Park activities")}</h1>
    <section className="card-soft space-y-4 p-5">
      <h2 className="font-display flex items-center gap-2 text-2xl">
        <span className="ui-gradient-sec grid size-9 place-items-center rounded-xl"><Puzzle aria-hidden="true" size={19} /></span>
        {tr("Puzzle with a friend")}
      </h2>
      <label className="flex items-center gap-2 text-sm">Friend
        <select className="rounded border p-2" value={friend} disabled={puzzle !== null} onChange={event => { setFriend(event.target.value); setCompleted(false) }}>
          {Object.keys(FRIENDS).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <p className="text-sm">{friend} · Friendship {state.bonds[friend] ?? 0}%</p>
      <p className="text-sm">Last visit {lastVisit ? new Date(lastVisit.when).toLocaleDateString() : '—'}</p>
      <p className="text-sm">Activities {activities.join(', ') || '—'}</p>
      {puzzle ? <>
        <ParkPuzzle key={puzzle} onFinish={() => {
          const when = new Date().toISOString()
          update(saved => {
            if (saved.memories.some(memory => memory.id === puzzle)) return saved
            const before = saved.bonds[friend] ?? 0
            const gain = Math.min(10, 100 - before)
            saved.bonds[friend] = before + gain
            saved.memories.push({ id: puzzle, when, activity: 'Cooperative puzzle', friend, petName: saved.custom.name, gain, diary: false, note: '', scene: 'Park activities', petProfile: structuredClone(saved.custom) })
            return saved
          })
          playSound(preferences.interactionSounds, state.quiet, 'play')
          setPuzzle(null)
          setCompleted(true)
        }} />
        <button className="btn-ghost" onClick={() => setPuzzle(null)}>{tr("Cancel puzzle")}</button>
      </> : <button className="btn-ink" onClick={() => { setCompleted(false); setPuzzle(createUuid()) }}>
        <Puzzle aria-hidden="true" size={17} /> {tr("Start puzzle")}
      </button>}
      {completed && <p role="status">{tr("Puzzle complete. Memory saved.")}</p>}
    </section>
    <div className="card-soft p-5"><OnlinePark /></div>
  </div>
}
import { useTranslation } from '../lib/i18n'
