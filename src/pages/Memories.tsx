import { useEffect, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { useLocation, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Check, Footprints, Heart, Music, PawPrint, Trash2, Volleyball } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
const sharedPlayActivity = 'Shared play in Sunny Meadow'

export default function Memories() {
  const tr = useTranslation()
  const { state, saveDiary, update } = usePet()
  const nav = useNavigate()
  const loc = useLocation()
  const [editId, setEditId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [friend, setFriend] = useState('')
  const [activity, setActivity] = useState('')
  const [search, setSearch] = useState('')
  const friends = [...new Set(state.memories.map(memory => memory.friend))].sort()
  const activities = [...new Set(state.memories.map(memory => memory.activity))].sort()
  const query = search.trim().toLocaleLowerCase()
  const memories = state.memories.filter(memory =>
    (!friend || memory.friend === friend) && (!activity || memory.activity === activity) &&
    (!query || [memory.note, memory.friend, memory.petName, memory.activity].some(value => value.toLocaleLowerCase().includes(query)))).reverse()
  const editing = state.memories.find(m => m.id === editId)

  const openFor = (id: string) => {
    const m = state.memories.find(x => x.id === id)
    if (!m) return
    setNote(m.note || `${m.petName} and ${m.friend} in ${m.scene ?? 'Sunny Meadow'}.`)
    setErr('')
    setEditId(id)
  }

  useEffect(() => {
    const want = (loc.state as { diaryFor?: string } | null)?.diaryFor
    if (want) { openFor(want); nav('.', { replace: true, state: null }) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = () => {
    if (!note.trim()) { setErr('Write a short line, or keep for later.'); return }
    saveDiary(editId!, note.trim())
    setEditId(null)
    toast('Saved to journal.')
  }

  const deleteNote = () => {
    update(current => {
      const memory = current.memories.find(item => item.id === deleteId)
      if (memory) {
        memory.diary = false
        memory.note = ''
      }
      return current
    })
    setDeleteId(null)
    toast('Note removed.')
  }

  return (
    <div className="album space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <img src="/art/porchlit/pressed-flower.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" />
          <h1 className="font-display text-2xl leading-tight tracking-[0.12em]">Journal</h1>
        </div>
        <div className="flex items-center gap-3">
          <img src="/art/porchlit/postmark.png" alt="" aria-hidden="true" className="hidden h-10 w-10 object-contain opacity-75 sm:block" />
          <span className="glass-pill rounded-full px-3.5 py-1.5 text-[11px] tracking-[0.08em] text-[#5c4c40]">
            {state.memories.filter(m => m.diary).length} notes
          </span>
        </div>
      </div>


      {state.memories.length > 0 && <section className="flex flex-wrap items-end gap-3 p-4" aria-label="Filter memories">
        <label className="grid gap-1 text-xs">Search
          <input className="rounded-lg border bg-background p-2" type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs">Friend
          <select className="rounded-lg border bg-background p-2" value={friend} onChange={event => setFriend(event.target.value)}>
            <option value="">All friends</option>
            {friends.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">Activity
          <select className="rounded-lg border bg-background p-2" value={activity} onChange={event => setActivity(event.target.value)}>
            <option value="">All activities</option>
            {activities.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button className="btn-ghost" onClick={() => { setFriend(''); setActivity(''); setSearch('') }}>Clear</button>
        <p role="status" className="w-full text-xs text-muted-foreground">{memories.length} / {state.memories.length} entries</p>
      </section>}

      {state.memories.length === 0 ? (
        <div className="card-soft grid place-items-center px-6 py-20 text-center">
          <span className="glass-btn-dark grid h-14 w-14 place-items-center rounded-3xl"><BookOpen size={22} strokeWidth={1.4} /></span>
          <h2 className="font-display mt-6 text-[20px] tracking-[0.1em]">A few blank pages, for now.</h2>
          <button className="btn-ink mt-7" onClick={() => nav('/world')}>Visit Meadow <ArrowUpRight size={14} strokeWidth={1.5} /></button>
        </div>
      ) : memories.length === 0 ? (
        <p className="card-soft p-6 text-sm text-muted-foreground">No entries match these filters.</p>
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
                  <p className="ui-accent-text text-[11px] tracking-[0.08em] text-muted-foreground">{fmt(m.when)} · {m.scene ?? 'Sunny Meadow'}</p>
                  <h2 className="font-display mt-1 text-[19px] leading-tight">
                  {m.activity === 'Play ball' ? 'Afternoon Catch' : m.activity === 'Meadow Trail completed' ? 'Meadow Trail' : m.activity === sharedPlayActivity ? 'Shared Play' : m.scene ? m.activity : 'Little Duet'}
                  </h2>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground/85">
                {m.diary || m.activity === 'Meadow Trail completed' ? m.note : `${m.petName} & ${m.friend}`}
              </p>
              <div className="mt-5 flex items-center justify-between">
                <span className="ui-accent-2-text neu-inset flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"><Heart size={11} /> {m.friend} · +{m.gain}</span>
                {m.diary
                  ? <div className="flex items-center gap-2">
                      <span className="neu-inset flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[#0f766e]"><Check size={12} /> {tr('Diary saved')}</span>
                      <button type="button" className="icon-btn h-8 w-8" aria-label={`Delete diary note for ${m.activity} with ${m.friend}`} onClick={() => setDeleteId(m.id)}><Trash2 size={14} /></button>
                    </div>
                  : <button className="neu-btn-ghost h-9 px-4 text-[11.5px]" onClick={() => openFor(m.id)}>{tr('Add a diary note')}</button>}
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={o => !o && setEditId(null)}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Keep this little moment.')}</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">Jot down a small moment from today.</DialogDescription>
          </DialogHeader>
          {editing && (
            <>
                <p className="text-xs">{editing.petName} · {editing.friend}</p>
              <label className="mt-4 flex flex-col gap-1.5 text-[12px] font-medium">
                Note
                <textarea rows={4} maxLength={500} value={note} onChange={e => setNote(e.target.value)}
                  className="rounded-xl border border-input bg-card p-3.5 text-[13px] leading-relaxed outline-none transition-colors focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200" />
              </label>
              {err && <p className="mt-2 text-[12px] text-destructive" role="alert">{err}</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">{tr("Up to 500 characters. This note stays on this device.")}</p>
              <div className="mt-5 flex justify-end gap-2.5">
                <button className="btn-ghost" onClick={() => setEditId(null)}>{tr("Keep for later")}</button>
                <button className="btn-ink" onClick={save}>{tr("Save diary entry")}</button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={deleteId !== null} onOpenChange={open => { if (!open) setDeleteId(null) }}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[420px]">
          <DialogHeader><DialogTitle className="font-display text-[22px] italic">Delete this note?</DialogTitle></DialogHeader>
          <DialogDescription>The shared activity and friendship record will remain.</DialogDescription>
          <div className="flex justify-end gap-2.5">
            <button type="button" className="btn-ghost" onClick={() => setDeleteId(null)}>Keep</button>
            <button type="button" className="btn-ink" onClick={deleteNote}>Delete</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
