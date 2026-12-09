import { useEffect, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { useLocation, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Check, Flower2, Footprints, Globe2, Heart, Music, PawPrint, Sparkles, Trash2, Volleyball } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useWorldDiscovery } from '../world/useWorldDiscovery'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const sharedPlayActivity = 'Shared play in Sunny Meadow'

export default function Memories() {
  const tr = useTranslation()
  const { state, saveDiary, update } = usePet()
  const { discovered } = useWorldDiscovery()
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
  const journeySteps = [
    { label: 'Care', done: state.onboarding.fed, icon: Sparkles },
    { label: 'Explore', done: state.onboarding.enteredWorld, icon: Globe2 },
    { label: 'Discover', done: state.onboarding.discovered, icon: Flower2 },
    { label: 'Connect', done: state.onboarding.social, icon: Heart },
  ]
  const journeyDone = journeySteps.filter(step => step.done).length
  const nextJourney = journeySteps.find(step => !step.done)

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

  useEffect(() => {
    const want = (loc.state as { diaryFor?: string } | null)?.diaryFor
    if (want) { openFor(want); nav('.', { replace: true, state: null }) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className="kicker mb-3">{tr("The good bits, kept close")}</p>
          <h1 className="font-display text-[38px] leading-[1.05] md:text-[46px]">{tr("Little moments.")}<br />{tr("Lasting company.")}</h1>
          <p className="mt-3 text-[13.5px] text-muted-foreground">{tr("Your visits and friendships, in one small book.")}</p>
        </div>
        <span className="ui-accent-text neu-inset flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold">
          <BookOpen size={13} /> {state.memories.filter(m => m.diary).length} diary entries
        </span>
      </div>

      <section className="card-soft overflow-hidden p-4 md:p-5" aria-label="Your story so far">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="ui-accent-text flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.18em]"><Footprints size={11} /> Your story so far</p>
            <h2 className="font-display mt-1 text-[22px] leading-tight">One pet. One meadow. One book of days.</h2>
            <p className="mt-1.5 max-w-[620px] text-[11.5px] leading-relaxed text-muted-foreground">Every visit starts at home, grows in the meadow, and returns here as a field note, a friendship, or a small memory.</p>
          </div>
          <span className="ui-accent-pill rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]">{journeyDone}/4 story beats</span>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          {journeySteps.map((step, index) => (
            <div key={step.label} className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 ${step.done ? 'border-primary/20 bg-white/75' : 'border-border/70 bg-white/35'}`}>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${step.done ? 'ui-gradient-sec' : 'neu-inset text-muted-foreground'}`}>
                {step.done ? <Check size={12} /> : <step.icon size={12} />}
              </span>
              <span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Step {index + 1}</span>
                <strong className="block text-[11.5px] text-foreground">{step.label}</strong>
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/45 px-3.5 py-2.5">
          <p className="text-[10.5px] text-muted-foreground">
            <strong className="text-foreground">{discovered.length}</strong> field notes kept · <strong className="text-foreground">{state.memories.length}</strong> moments remembered
          </p>
          {nextJourney && <button type="button" className="btn-ghost" onClick={() => nav('/world')}>Continue with {nextJourney.label} <ArrowUpRight size={13} /></button>}
        </div>
      </section>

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
          <span className="ui-gradient-cta grid h-16 w-16 place-items-center rounded-3xl"><BookOpen size={26} strokeWidth={1.6} /></span>
          <h2 className="font-display mt-6 text-[24px]">{tr("A few blank pages, for now.")}</h2>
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
                <span className="ui-gradient-sec grid h-[56px] w-[56px] shrink-0 place-items-center rounded-2xl">
                  {m.activity === 'Play ball' ? <Volleyball size={24} strokeWidth={1.6} />
                    : m.activity === 'Meadow Trail completed' ? <Footprints size={24} strokeWidth={1.6} />
                      : m.activity === sharedPlayActivity ? <PawPrint size={24} strokeWidth={1.6} />
                        : <Music size={24} strokeWidth={1.6} />}
                </span>
                <div>
                  <p className="ui-accent-text text-[10px] font-semibold uppercase tracking-[0.18em]">{fmt(m.when)} · {m.scene ?? 'Sunny Meadow'}</p>
                  <h2 className="font-display mt-1 text-[19px] leading-tight">
                    {m.activity === 'Play ball' ? 'A ball, a friend, a good afternoon.'
                      : m.activity === 'Meadow Trail completed' ? 'The meadow, remembered.'
                        : m.activity === sharedPlayActivity ? 'Shared play in Sunny Meadow'
                          : m.scene ? m.activity : 'Our very own little duet.'}
                  </h2>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground/85">
                {m.diary || m.activity === 'Meadow Trail completed' ? m.note : `${m.petName} and ${m.friend} ${m.activity === 'Play ball' ? 'played ball' : m.scene || m.activity === sharedPlayActivity ? 'played together' : 'sang together'}. The activity is saved; no diary note yet.`}
              </p>
              <div className="mt-5 flex items-center justify-between">
                <span className="ui-accent-2-text neu-inset flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"><Heart size={11} /> +{m.gain} with {m.friend}</span>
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
