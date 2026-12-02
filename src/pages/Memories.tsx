import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Check, Footprints, Heart, Music, PawPrint, Trash2, Volleyball } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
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
    setNote(m.note || `${m.petName} and ${m.friend} ${m.scene ? 'shared a moment' : action} in ${m.scene ?? 'Sunny Meadow'}. A small moment, a little closer.`)
    setErr('')
    setEditId(id)
  }

  const save = () => {
    if (!note.trim()) { setErr('Add a short note, or choose Keep for later.'); return }
    saveDiary(editId!, note.trim())
    setEditId(null)
    toast('Diary saved. A little moment, kept close.')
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
    toast('Diary note deleted. Your activity is still saved.')
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-3">{tr("The good bits, kept close")}</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">{tr("Little moments.")}<br />{tr("Lasting company.")}</h1>
          <p className="mt-3 text-[13.5px] text-muted-foreground">{tr("Your visits and friendships, in one small book.")}</p>
        </div>
        <span className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-[11px] text-muted-foreground">
          <BookOpen size={13} /> {state.memories.filter(m => m.diary).length} diary entries
        </span>
      </div>

      {state.memories.length > 0 && <section className="card-soft flex flex-wrap items-end gap-3 p-4" aria-label={tr("Filter memories")}>
        <label className="grid gap-1 text-xs">Search memories
          <input className="rounded-lg border bg-background p-2" type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs">Friend
          <select className="rounded-lg border bg-background p-2" value={friend} onChange={event => setFriend(event.target.value)}>
            <option value="">{tr("All friends")}</option>
            {friends.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">Activity
          <select className="rounded-lg border bg-background p-2" value={activity} onChange={event => setActivity(event.target.value)}>
            <option value="">{tr("All activities")}</option>
            {activities.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button className="btn-ghost" onClick={() => { setFriend(''); setActivity(''); setSearch('') }}>{tr("Clear filters")}</button>
        <p role="status" className="w-full text-xs text-muted-foreground">{memories.length} of {state.memories.length} memories</p>
      </section>}

      {state.memories.length === 0 ? (
        <div className="card-soft grid place-items-center px-6 py-20 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-secondary text-neutral-600"><BookOpen size={26} strokeWidth={1.5} /></span>
          <h2 className="font-display mt-6 text-[26px] italic">{tr("A few blank pages, for now.")}</h2>
          <p className="mx-auto mt-3 max-w-[360px] text-[13px] text-muted-foreground">Head to Sunny Meadow, meet another companion, and bring a little memory home.</p>
          <button className="btn-ink mt-7" onClick={() => nav('/world')}>Visit the meadow <ArrowUpRight size={15} /></button>
        </div>
      ) : memories.length === 0 ? (
        <p className="card-soft p-6 text-sm text-muted-foreground">{tr("No memories match these filters.")}</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {memories.map(m => (
            <article key={m.id} className="card-soft p-6">
              <div className="mb-4 flex items-center gap-4">
                <span className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-2xl bg-secondary text-neutral-700">
                  {m.activity === 'Play ball' ? <Volleyball size={24} strokeWidth={1.5} />
                    : m.activity === 'Meadow Trail completed' ? <Footprints size={24} strokeWidth={1.5} />
                      : m.activity === sharedPlayActivity ? <PawPrint size={24} strokeWidth={1.5} />
                        : <Music size={24} strokeWidth={1.5} />}
                </span>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{fmt(m.when)} · {m.scene ?? 'Sunny Meadow'}</p>
                  <h2 className="font-display mt-1 text-[20px] italic leading-tight">
                    {m.activity === 'Play ball' ? 'A ball, a friend, a good afternoon.'
                      : m.activity === 'Meadow Trail completed' ? 'The meadow, remembered.'
                        : m.activity === sharedPlayActivity ? 'Shared play in Sunny Meadow'
                          : m.scene ? m.activity : 'Our very own little duet.'}
                  </h2>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-neutral-700">
                {m.diary || m.activity === 'Meadow Trail completed' ? m.note : `${m.petName} and ${m.friend} ${m.activity === 'Play ball' ? 'played ball' : m.scene || m.activity === sharedPlayActivity ? 'played together' : 'sang together'}. The activity is saved; no diary note yet.`}
              </p>
              <div className="mt-5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground"><Heart size={11} /> +{m.gain} with {m.friend}</span>
                {m.diary
                  ? <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-3 py-1.5 text-[11px] text-foreground"><Check size={12} /> {tr('Diary saved')}</span>
                      <button type="button" className="icon-btn h-8 w-8" aria-label={`Delete diary note for ${m.activity} with ${m.friend}`} onClick={() => setDeleteId(m.id)}><Trash2 size={14} /></button>
                    </div>
                  : <button className="text-[12px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => openFor(m.id)}>{tr('Add a diary note')}</button>}
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={o => !o && setEditId(null)}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Keep this little moment.')}</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">{tr('Add a short diary note for this saved memory. Up to 500 characters stay on this device.')}</DialogDescription>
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
          <DialogHeader><DialogTitle className="font-display text-[22px] italic">Delete this diary note?</DialogTitle></DialogHeader>
          <DialogDescription>Your activity and friendship will stay in Memories.</DialogDescription>
          <div className="flex justify-end gap-2.5">
            <button type="button" className="btn-ghost" onClick={() => setDeleteId(null)}>Keep note</button>
            <button type="button" className="btn-ink" onClick={deleteNote}>Delete note</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
import { useTranslation } from '../lib/i18n'
