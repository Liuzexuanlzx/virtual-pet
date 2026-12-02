import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { Copy, Link2, LogOut, Volleyball } from 'lucide-react'
import { usePet } from '../lib/store'
import type { PetCustom } from '../types/pet'
import PetCanvas from './PetCanvas'

type Ticket = { id: string; token: string; invite?: string }
type Progress = { peer: PetCustom | null; ownTurn: boolean; moves: number }
const endpoint = '/api/park-date'

async function send<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json() as Promise<T>
}

export default function OnlinePark() {
  const tr = useTranslation()
  const { state, update } = usePet()
  const [ticket, setTicket] = useState<Ticket>()
  const [progress, setProgress] = useState<Progress>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [show3d, setShow3d] = useState(false)
  const active = useRef<Ticket | undefined>(undefined)
  const [pending, setPending] = useState(() => {
    const params = new URLSearchParams(location.hash.slice(1))
    return { id: params.get('date') ?? '', invite: params.get('invite') ?? '' }
  })
  const completed = progress?.moves === 6
  const peerName = progress?.peer?.name
  const link = ticket?.invite && !progress?.peer
    ? new URL(`/park-date#date=${ticket.id}&invite=${ticket.invite}`, location.origin).href : ''

  useEffect(() => () => {
    const current = active.current
    active.current = undefined
    if (current) void fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'leave', ...current }), keepalive: true,
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!ticket) return
    const controller = new AbortController()
    let timer: number | undefined
    const poll = async () => {
      try {
        const next = await send<Progress>({ action: 'status', ...ticket }, controller.signal)
        if (controller.signal.aborted) return
        setProgress(old => old && old.moves > next.moves ? old : next)
        timer = window.setTimeout(poll, 800)
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof Error && ['403', '410'].includes(error.message)) {
          active.current = undefined
          setTicket(undefined)
          setProgress(undefined)
          setMessage('The date ended or the invitation expired.')
        } else timer = window.setTimeout(poll, 2000)
      }
    }
    void poll()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [ticket])

  useEffect(() => {
    if (!ticket || !completed || !peerName) return
    void update(saved => {
      const id = `date-${ticket.id}`
      if (!saved.memories.some(memory => memory.id === id)) saved.memories.push({
        id, when: new Date().toISOString(), activity: 'Online catch', friend: peerName, petName: saved.custom.name,
        gain: 0, diary: false, note: '', petProfile: structuredClone(saved.custom), scene: 'Park date',
      })
      return saved
    })
  }, [ticket, completed, peerName, update])

  const connect = async (join: boolean) => {
    setBusy(true)
    setMessage('')
    try {
      const next = await send<Ticket>({ action: join ? 'join' : 'create', pet: state.custom, ...(join ? pending : {}) })
      active.current = next
      setTicket(next)
      if (join) {
        setPending({ id: '', invite: '' })
        history.replaceState(history.state, '', location.pathname + location.search)
      }
    } catch {
      setMessage(join ? 'Could not join. The invite may have been used or expired.'
        : 'The park server is unavailable.')
    } finally { setBusy(false) }
  }

  return <section className="mt-6 space-y-3 border-t pt-5">
    <h2 className="font-display text-2xl">{ tr("Online park date")}</h2>
    <p className="text-xs text-muted-foreground">{'Your pet profile is shared with the invited player.'}</p>
    {!ticket && <button className="btn-ink" disabled={busy} onClick={() => void connect(!!pending.invite)}>
      <Link2 size={16} />{pending.invite ? 'Join park date' : 'Create invitation'}
    </button>}
    {!ticket && pending.invite && <button className="btn-ghost" onClick={() => {
      setPending({ id: '', invite: '' })
      history.replaceState(history.state, '', location.pathname + location.search)
    }}>{'Ignore invitation'}</button>}
    {link && <div className="flex flex-wrap gap-2">
      <input className="min-w-0 flex-1 rounded border px-2" readOnly value={link} aria-label={ tr("Invitation link")} onFocus={event => event.target.select()} />
      <button className="btn-ghost" onClick={() => {
        void navigator.clipboard?.writeText(link).then(() => setMessage('Link copied.')).catch(() => setMessage('Select the link to copy it.'))
      }}><Copy size={15} /> {'Copy link'}</button>
    </div>}
    {ticket && !progress?.peer && <p role="status">{'Waiting for a friend…'}</p>}
    {progress?.peer && ticket && <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {[state.custom, progress.peer].map((pet, index) => <figure key={index} className="min-w-0">
          {show3d ? <PetCanvas custom={pet} mode="still" reduced={state.motion || state.quiet} className="relative h-32 rounded-2xl bg-secondary" /> :
            <img className="mx-auto h-24 w-24 rounded-2xl object-cover" src={`/thumbs/${pet.species}.png`} alt="" />}
          <figcaption className="truncate text-center text-sm">{pet.name}</figcaption>
        </figure>)}
      </div>
      <button className="btn-ghost" aria-pressed={show3d} onClick={() => setShow3d(value => !value)}>{show3d ? 'Hide 3D preview' : 'Show 3D preview'}</button>
      <p role="status">{progress.moves}/6 · {progress.moves === 6 ? 'Date complete. Memory saved.'
        : progress.ownTurn ? 'Your turn' : 'Friend’s turn'}</p>
      {progress.moves < 6 && <button className="btn-ink" disabled={!progress.ownTurn || busy} onClick={async () => {
        setBusy(true)
        try {
          const next = await send<Progress>({ action: 'pass', ...ticket, moves: progress.moves })
          if (active.current === ticket) setProgress(old => old && old.moves > next.moves ? old : next)
        } catch { setMessage('Could not pass the ball. Try again.') } finally { setBusy(false) }
      }}><Volleyball size={16} /> {'Pass the ball'}</button>}
    </div>}
    {ticket && <button className="btn-ghost" disabled={busy} onClick={async () => {
      setBusy(true)
      try { await send({ action: 'leave', ...ticket }) } catch { /* room expires on disconnect */ }
      active.current = undefined
      setTicket(undefined)
      setProgress(undefined)
      setMessage('')
      setBusy(false)
    }}><LogOut size={15} /> {'Leave date'}</button>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>
}
