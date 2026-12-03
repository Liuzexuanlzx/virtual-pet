import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Check, Footprints, Heart, Music, PawPrint, Volleyball } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const sharedPlayActivity = 'Shared play in Sunny Meadow'

export default function Memories() {
  const { state, saveDiary } = usePet()
  const nav = useNavigate()
  const loc = useLocation()
  const [editId, setEditId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const memories = [...state.memories].reverse()
  const editing = state.memories.find(m => m.id === editId)

  useEffect(() => {
    const want = (loc.state as { diaryFor?: string } | null)?.diaryFor
    if (want) { openFor(want); nav('.', { replace: true, state: null }) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openFor = (id: string) => {
    const m = state.memories.find(x => x.id === id)
    if (!m) return
    const action = m.activity === 'Play ball' ? 'played ball in the sunshine'
      : m.activity === sharedPlayActivity ? 'played together'
        : 'sang a little song together'
    setNote(m.note || `${m.petName} and ${m.friend} ${action} in Sunny Meadow. A small moment, a little closer.`)
    setErr('')
    setEditId(id)
  }

  const save = () => {
    if (!note.trim()) { setErr('Add a short note, or choose Keep for later.'); return }
    saveDiary(editId!, note.trim())
    setEditId(null)
    toast('Diary saved. A little moment, kept close.')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-[22px] leading-tight md:text-[25px]">Shared memories</h1>
          <p className="mt-0.5 text-[12px] text-muted-foreground">Your visits and friendships, kept together in one small book.</p>
        </div>
        <span className="ui-accent-text neu-inset flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold">
          <BookOpen size={13} /> {state.memories.filter(m => m.diary).length} diary entries
        </span>
      </div>

      {memories.length === 0 ? (
        <div className="card-soft grid place-items-center px-6 py-20 text-center">
          <span className="ui-gradient-cta grid h-16 w-16 place-items-center rounded-3xl"><BookOpen size={26} strokeWidth={1.6} /></span>
          <h2 className="font-display mt-6 text-[24px]">A few blank pages, for now.</h2>
          <p className="mx-auto mt-3 max-w-[360px] text-[13px] text-muted-foreground">Head to Sunny Meadow, meet another companion, and bring a little memory home.</p>
          <button className="btn-ink mt-7" onClick={() => nav('/world')}>Visit the meadow <ArrowUpRight size={15} /></button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {memories.map(m => (
            <article key={m.id} className="card-soft p-6">
              <div className="mb-4 flex items-center gap-4">
                <span className="ui-gradient-sec grid h-[56px] w-[56px] shrink-0 place-items-center rounded-2xl">
                  {m.activity === 'Play ball' ? <Volleyball size={24} strokeWidth={1.6} />
                    : m.activity === 'Meadow Trail completed' ? <Footprints size={24} strokeWidth={1.6} />
                      : m.activity === sharedPlayActivity ? <PawPrint size={24} strokeWidth={1.6} />
                        : <Music size={24} strokeWidth={1.6} />}
                </span>
                <div>
                  <p className="ui-accent-text text-[10px] font-semibold uppercase tracking-[0.18em]">{fmt(m.when)} · Sunny Meadow</p>
                  <h2 className="font-display mt-1 text-[19px] leading-tight">
                    {m.activity === 'Play ball' ? 'A ball, a friend, a good afternoon.'
                      : m.activity === 'Meadow Trail completed' ? 'The meadow, remembered.'
                        : m.activity === sharedPlayActivity ? 'Shared play in Sunny Meadow'
                          : 'Our very own little duet.'}
                  </h2>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground/85">
                {m.diary || m.activity === 'Meadow Trail completed' ? m.note : `${m.petName} and ${m.friend} ${m.activity === 'Play ball' ? 'played ball' : m.activity === sharedPlayActivity ? 'played together' : 'sang together'}. The activity is saved; no diary note yet.`}
              </p>
              <div className="mt-5 flex items-center justify-between">
                <span className="ui-accent-2-text neu-inset flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"><Heart size={11} /> +{m.gain} with {m.friend}</span>
                {m.diary
                  ? <span className="neu-inset flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[#0f766e]"><Check size={12} /> Diary saved</span>
                  : <button className="neu-btn-ghost h-9 px-4 text-[11.5px]" onClick={() => openFor(m.id)}>Add a diary note</button>}
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={o => !o && setEditId(null)}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">Keep this little moment.</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">Add a short diary note for this saved memory. Up to 500 characters stay on this device.</DialogDescription>
          </DialogHeader>
          {editing && (
            <>
              <p className="text-[12.5px] text-muted-foreground">{editing.petName} & {editing.friend} · {editing.activity} · +{editing.gain} friendship already saved.</p>
              <label className="mt-4 flex flex-col gap-1.5 text-[12px] font-medium">
                Your diary note
                <textarea rows={4} maxLength={500} value={note} onChange={e => setNote(e.target.value)}
                  className="rounded-xl border border-input bg-card p-3.5 text-[13px] leading-relaxed outline-none transition-colors focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200" />
              </label>
              {err && <p className="mt-2 text-[12px] text-destructive" role="alert">{err}</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">Up to 500 characters. This note stays on this device.</p>
              <div className="mt-5 flex justify-end gap-2.5">
                <button className="btn-ghost" onClick={() => setEditId(null)}>Keep for later</button>
                <button className="btn-ink" onClick={save}>Save diary entry</button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
