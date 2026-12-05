import { useEffect, useState } from 'react'
import { useTranslation } from '../lib/i18n'
import { useLocation, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Check, Footprints, Heart, Mail, MessageCircle, Music, PawPrint, Sparkles, Trash2, Volleyball } from 'lucide-react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { isHungry } from '../lib/hunger'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import MemoryStarMap from '@/components/MemoryStarMap'
import { MeadowCirclePanel, PetLettersPanel } from '@/components/CompanionHubPanels'
import {
  generateDiaryReply,
  readDiaryReplies,
  readLetters,
  subscribeCompanionSocial,
  type DiaryReply,
} from '@/lib/companionSocial'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const sharedPlayActivity = 'Shared play in Sunny Meadow'
type HubTab = 'diary' | 'stars' | 'letters' | 'circle'

export default function Memories() {
  const tr = useTranslation()
  const { state, saveDiary, update } = usePet()
  const nav = useNavigate()
  const loc = useLocation()
  const [tab, setTab] = useState<HubTab>('diary')
  const [editId, setEditId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [friend, setFriend] = useState('')
  const [activity, setActivity] = useState('')
  const [search, setSearch] = useState('')
  const [diaryReplies, setDiaryReplies] = useState<Record<string, DiaryReply>>(readDiaryReplies)
  const [unreadLetters, setUnreadLetters] = useState(() => readLetters(state.custom.name).filter(l => !l.read).length)
  const friends = [...new Set(state.memories.map(memory => memory.friend))].sort()
  const activities = [...new Set(state.memories.map(memory => memory.activity))].sort()
  const query = search.trim().toLocaleLowerCase()
  const memories = state.memories.filter(memory =>
    (!friend || memory.friend === friend) && (!activity || memory.activity === activity) &&
    (!query || [memory.note, memory.friend, memory.petName, memory.activity].some(value => value.toLocaleLowerCase().includes(query)))).reverse()
  const editing = state.memories.find(m => m.id === editId)

  const petSnapshot = {
    custom: state.custom,
    fullness: state.fullness,
    energy: state.energy,
    sleeping: state.sleeping,
    hungry: isHungry(state.lastFedAt),
    roomTheme: state.roomTheme,
    decorCount: state.room.length,
  }

  useEffect(() => subscribeCompanionSocial(() => {
    setDiaryReplies(readDiaryReplies())
    setUnreadLetters(readLetters(state.custom.name).filter(l => !l.read).length)
  }), [state.custom.name])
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
    const targetId = editId!
    const clean = note.trim()
    saveDiary(targetId, clean)
    setEditId(null)
    toast('Diary saved. A little moment, kept close.')
    void generateDiaryReply(targetId, clean, petSnapshot).then(() => {
      setDiaryReplies(readDiaryReplies())
    })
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

  const tabs: Array<{ id: HubTab; label: string; icon: typeof BookOpen; badge?: number }> = [
    { id: 'diary', label: 'Diary & Replies', icon: BookOpen },
    { id: 'stars', label: 'Memory Star-Map', icon: Sparkles },
    { id: 'letters', label: 'Pet Letters', icon: Mail, badge: unreadLetters },
    { id: 'circle', label: 'Meadow Circle', icon: MessageCircle },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-[22px] leading-tight md:text-[25px]">{tr("Shared memories")}</h1>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Diary notes with companion replies, emotional star-map, handwritten letters, and Meadow Circle.
          </p>
        </div>
        <span className="ui-accent-text neu-inset flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold">
          <BookOpen size={13} /> {state.memories.filter(m => m.diary).length} diary entries
        </span>
      </div>

      {/* Unified InternalBeyond-inspired companion hub tabs */}
      <div className="neu-inset inline-flex flex-wrap items-center gap-1.5 rounded-full p-1.5" role="tablist" aria-label="Companion memory sections">
        {tabs.map(item => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`memories-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-semibold transition-all ${
                active ? 'ui-gradient-cta' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon size={13} />
              {item.label}
              {item.badge ? (
                <span className="ml-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {tab === 'stars' && <MemoryStarMap petName={state.custom.name} />}
      {tab === 'letters' && <PetLettersPanel pet={petSnapshot} />}
      {tab === 'circle' && <MeadowCirclePanel pet={petSnapshot} />}

      {tab === 'diary' && (
        <>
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
              {memories.map(m => {
                const reply = diaryReplies[m.id]
                return (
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
                    {reply && (
                      <div className="mt-3.5 rounded-2xl border border-white/75 bg-white/60 px-3.5 py-2.5 text-[12px]" data-testid="diary-pet-reply">
                        <span className="ui-accent-text text-[10px] font-semibold uppercase tracking-[0.12em]">
                          {reply.petName} replied {reply.viaAi ? '· AI' : ''}
                        </span>
                        <p className="mt-1 leading-relaxed text-foreground/90">{reply.text}</p>
                      </div>
                    )}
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
                )
              })}
            </div>
          )}
        </>
      )}

      <Dialog open={!!editing} onOpenChange={o => !o && setEditId(null)}>
        <DialogContent className="rounded-[1.5rem] border-border bg-card sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] italic">{tr('Keep this little moment.')}</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">Add a short diary note for this saved memory. Up to 500 characters stay on this device, and {state.custom.name} will leave a reply.</DialogDescription>
          </DialogHeader>
          {editing && (
            <>
              <p className="text-[12.5px] text-muted-foreground">{editing.petName} &amp; {editing.friend} · {editing.activity} · +{editing.gain} friendship already saved.</p>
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
