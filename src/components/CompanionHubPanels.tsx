import { useEffect, useState } from 'react'
import { Heart, LoaderCircle, Mail, MailOpen, MessageCircle, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import type { PetContextSnapshot } from '@/lib/aiProvider'
import {
  addCircleComment,
  composePetLetter,
  markLetterRead,
  publishCirclePost,
  readCirclePosts,
  readLetters,
  subscribeCompanionSocial,
  toggleCircleLike,
  type CirclePost,
  type PetLetter,
} from '@/lib/companionSocial'

/** Asynchronous Pet Letters mailbox (inspired by InternalBeyond Letters). */
export function PetLettersPanel({ pet }: { pet: PetContextSnapshot }) {
  const [letters, setLetters] = useState<PetLetter[]>(() => readLetters(pet.custom.name))
  const [selectedId, setSelectedId] = useState<string>(() => readLetters(pet.custom.name)[0]?.id ?? '')
  const [writing, setWriting] = useState(false)

  useEffect(() => subscribeCompanionSocial(() => {
    setLetters(readLetters(pet.custom.name))
  }), [pet.custom.name])

  const active = letters.find(l => l.id === selectedId) ?? letters[0] ?? null

  const requestLetter = async () => {
    setWriting(true)
    const created = await composePetLetter(pet)
    setWriting(false)
    setSelectedId(created.id)
    toast.success(`${pet.custom.name} folded a new letter into your mailbox.`)
  }

  return (
    <section className="neu-card p-6" data-testid="pet-letters-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="kicker">Asynchronous Correspondence</p>
          <h2 className="mt-1 flex items-center gap-2 text-[20px] font-semibold tracking-tight text-foreground">
            <Mail size={18} className="ui-accent-text" />
            Letters from {pet.custom.name}
          </h2>
        </div>
        <button
          type="button"
          disabled={writing}
          onClick={() => void requestLetter()}
          className="neu-btn-primary h-9 px-4 text-[11.5px]"
          data-testid="compose-pet-letter-btn"
        >
          {writing ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {writing ? 'Writing letter...' : `Ask ${pet.custom.name} to write`}
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-12">
        <div className="space-y-2 md:col-span-5">
          {letters.map(letter => {
            const isSelected = active?.id === letter.id
            return (
              <button
                key={letter.id}
                type="button"
                onClick={() => {
                  setSelectedId(letter.id)
                  if (!letter.read) markLetterRead(letter.id, pet.custom.name)
                }}
                className={`flex w-full items-start gap-2.5 rounded-2xl p-3.5 text-left transition ${
                  isSelected ? 'neu-inset ring-2 ring-primary/35' : 'bg-white/45 hover:bg-white/75'
                }`}
              >
                <span className="mt-0.5 text-primary">
                  {letter.read ? <MailOpen size={15} /> : <Mail size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-semibold text-foreground">{letter.title}</span>
                    {!letter.read && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                    {letter.moodTag} · {new Date(letter.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="md:col-span-7">
          {active && (
            <article className="rounded-[24px] border border-[#ecd9c4] bg-[#fffaf2] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_rgba(120,86,58,0.08)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efe1d1] pb-3">
                <h3 className="font-display text-[20px] italic text-[#4c382c]">{active.title}</h3>
                <span className="rounded-full bg-[#f7ead8] px-2.5 py-0.5 text-[10px] font-semibold text-[#8c6448]">
                  {active.viaAi ? 'AI handwritten' : 'Cottage note'}
                </span>
              </div>
              <p className="mt-4 text-[13px] font-medium text-[#6c4f3d]">{active.salutation}</p>
              <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-[#4f3b2e]">
                {active.body}
              </p>
              <p className="mt-5 text-right font-display text-[15px] italic text-[#8a6246]">
                {active.signOff}
              </p>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}

/** Meadow Circle social feed linking your pet and Sunny Meadow's 16 resident NPCs. */
export function MeadowCirclePanel({ pet }: { pet: PetContextSnapshot }) {
  const [posts, setPosts] = useState<CirclePost[]>(() => readCirclePosts(pet.custom.name))
  const [draft, setDraft] = useState('')
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [posting, setPosting] = useState(false)

  useEffect(() => subscribeCompanionSocial(() => {
    setPosts(readCirclePosts(pet.custom.name))
  }), [pet.custom.name])

  const submitOwnerPost = async () => {
    if (!draft.trim()) return
    setPosting(true)
    const text = draft.trim()
    setDraft('')
    await publishCirclePost('owner', text, pet)
    setPosting(false)
    toast.success('Shared to Meadow Circle!')
  }

  const triggerPetPost = async () => {
    setPosting(true)
    await publishCirclePost('pet', '', pet)
    setPosting(false)
    toast.success(`${pet.custom.name} shared a new moment in Meadow Circle!`)
  }

  return (
    <section className="neu-card p-6" data-testid="meadow-circle-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="kicker">Meadow Circle · 16 Resident Neighbors</p>
          <h2 className="mt-1 flex items-center gap-2 text-[20px] font-semibold tracking-tight text-foreground">
            <MessageCircle size={18} className="ui-accent-text" />
            Shared Cottage &amp; Meadow Feed
          </h2>
        </div>
        <button
          type="button"
          disabled={posting}
          onClick={() => void triggerPetPost()}
          className="neu-btn-ghost h-9 px-3.5 text-[11.5px]"
          data-testid="circle-pet-post-btn"
        >
          {posting ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
          Let {pet.custom.name} post
        </button>
      </div>

      {/* Composer */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') void submitOwnerPost() }}
          placeholder={`Share a little moment with ${pet.custom.name} and your Sunny Meadow neighbors...`}
          className="neu-inset h-10 min-w-[220px] flex-1 rounded-full px-4 text-[12px] text-foreground outline-none focus:ring-2 focus:ring-primary/35"
        />
        <button
          type="button"
          disabled={posting || !draft.trim()}
          onClick={() => void submitOwnerPost()}
          className="neu-btn-primary h-10 px-4 text-[11.5px] disabled:opacity-50"
        >
          <Send size={13} /> Post
        </button>
      </div>

      {/* Feed */}
      <div className="mt-5 space-y-3.5">
        {posts.map(post => (
          <article key={post.id} className="rounded-[22px] border border-white/70 bg-white/55 p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-foreground">{post.authorName}</span>
                {post.petBadge && (
                  <span className="ui-accent-pill rounded-full px-2 py-0.5 text-[10px] font-semibold">
                    {post.petBadge}
                  </span>
                )}
              </div>
              <span className="text-[10.5px] text-muted-foreground">
                {post.location} · {new Date(post.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-foreground/90">{post.text}</p>

            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => toggleCircleLike(post.id, pet.custom.name)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  post.likedByMe ? 'bg-rose-100 text-rose-600' : 'bg-white/70 text-muted-foreground hover:text-foreground'
                }`}
              >
                <Heart size={12} fill={post.likedByMe ? 'currentColor' : 'none'} />
                {post.likes}
              </button>
              <span className="text-[11px] text-muted-foreground">{post.comments.length} replies</span>
            </div>

            {post.comments.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-white/70 pt-2.5">
                {post.comments.map(c => (
                  <div key={c.id} className="rounded-xl bg-white/60 px-3 py-2 text-[12px]">
                    <span className="font-semibold text-foreground">{c.authorName}</span>
                    {c.petBadge && <span className="ml-1.5 text-[10px] text-muted-foreground">({c.petBadge})</span>}
                    <span className="ml-2 text-foreground/85">{c.text}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={commentDrafts[post.id] ?? ''}
                onChange={e => setCommentDrafts(prev => ({ ...prev, [post.id]: e.target.value }))}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (commentDrafts[post.id] ?? '').trim()) {
                    addCircleComment(post.id, { authorName: 'You', authorRole: 'owner', text: commentDrafts[post.id].trim() }, pet.custom.name)
                    setCommentDrafts(prev => ({ ...prev, [post.id]: '' }))
                  }
                }}
                placeholder="Write a reply..."
                className="h-8 flex-1 rounded-full border border-white/80 bg-white/75 px-3 text-[11.5px] outline-none focus:border-primary/50"
              />
              <button
                type="button"
                disabled={!(commentDrafts[post.id] ?? '').trim()}
                onClick={() => {
                  const clean = (commentDrafts[post.id] ?? '').trim()
                  if (!clean) return
                  addCircleComment(post.id, { authorName: 'You', authorRole: 'owner', text: clean }, pet.custom.name)
                  setCommentDrafts(prev => ({ ...prev, [post.id]: '' }))
                }}
                className="neu-btn-ghost h-8 px-3 text-[11px] disabled:opacity-40"
              >
                Reply
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
