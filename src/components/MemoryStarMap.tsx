import { useEffect, useState } from 'react'
import { Pin, Plus, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  MEMORY_CATEGORY_META,
  deleteMemory,
  memoryStrength,
  readMemories,
  rememberMoment,
  subscribeMemories,
  togglePinMemory,
  type EmotionalMemory,
  type MemoryCategory,
} from '@/lib/memoryEngine'

/** Interactive constellation star-map for long-term emotional memories (inspired by InternalBeyond). */
export default function MemoryStarMap({ petName }: { petName: string }) {
  const [memories, setMemories] = useState<EmotionalMemory[]>(readMemories)
  const [selectedId, setSelectedId] = useState<string | null>(() => readMemories()[0]?.id ?? null)
  const [draft, setDraft] = useState('')
  const [category, setCategory] = useState<MemoryCategory>('cozy')

  useEffect(() => subscribeMemories(items => {
    setMemories(items)
    setSelectedId(prev => (items.some(i => i.id === prev) ? prev : items[0]?.id ?? null))
  }), [])

  const selected = memories.find(m => m.id === selectedId) ?? memories[0] ?? null

  const addManualMemory = () => {
    const clean = draft.trim()
    if (!clean) return
    const next = rememberMoment({ text: clean, category, weight: 4, pinned: true, source: 'manual' })
    setDraft('')
    setSelectedId(next[0]?.id ?? null)
    toast.success(`Pinned to ${petName}'s emotional memory star-map.`)
  }

  return (
    <section className="neu-card p-6" data-testid="memory-star-map">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="kicker">Emotional Continuity · Auto-Injected to AI</p>
          <h2 className="mt-1 flex items-center gap-2 text-[20px] font-semibold tracking-tight text-foreground">
            <Sparkles size={18} className="ui-accent-text" />
            {petName}&apos;s Memory Star-Map
          </h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Important chats, care moments and diary notes crystallize into stars. Brighter or pinned stars stay fresh in {petName}&apos;s mind whenever you talk.
          </p>
        </div>
        <span className="ui-accent-pill rounded-full px-3 py-1 text-[11px] font-semibold">
          {memories.length} active stars
        </span>
      </div>

      {/* Constellation canvas */}
      <div className="relative mt-5 h-[260px] w-full overflow-hidden rounded-[24px] border border-white/60 bg-gradient-to-br from-[#231d36] via-[#2d2544] to-[#1e293b] shadow-inner">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 400" preserveAspectRatio="none">
          {/* Subtle constellation connecting threads between adjacent stars */}
          {memories.slice(0, 14).map((star, idx) => {
            const next = memories[idx + 1]
            if (!next) return null
            return (
              <line
                key={`${star.id}-${next.id}`}
                x1={star.x * 1000}
                y1={star.y * 400}
                x2={next.x * 1000}
                y2={next.y * 400}
                stroke="rgba(255, 236, 209, 0.18)"
                strokeWidth="1.2"
                strokeDasharray="4 6"
              />
            )
          })}
        </svg>

        {memories.map(star => {
          const meta = MEMORY_CATEGORY_META[star.category]
          const strength = memoryStrength(star)
          const size = Math.max(10, Math.min(20, 8 + strength * 1.9))
          const isSelected = selected?.id === star.id
          return (
            <button
              key={star.id}
              type="button"
              onClick={() => setSelectedId(star.id)}
              title={star.text}
              style={{
                left: `${star.x * 100}%`,
                top: `${star.y * 100}%`,
                width: `${size}px`,
                height: `${size}px`,
                backgroundColor: meta.color,
                boxShadow: isSelected
                  ? `0 0 0 4px rgba(255,255,255,0.45), 0 0 22px ${meta.color}`
                  : `0 0 14px ${meta.glow}`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:scale-125 ${
                isSelected ? 'z-20 scale-125' : 'z-10'
              }`}
              aria-label={`Inspect memory: ${star.text}`}
            />
          )
        })}

        {/* Selected star inspector overlay */}
        {selected && (
          <div className="absolute bottom-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-[#1a1628]/80 px-4 py-3 text-white backdrop-blur-md">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-amber-200/90">
                <span>{MEMORY_CATEGORY_META[selected.category].label}</span>
                <span>·</span>
                <span>{selected.pinned ? 'Cherished (No decay)' : `Weight ${selected.weight.toFixed(1)}`}</span>
                <span>·</span>
                <span>{new Date(selected.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="mt-1 text-[12.5px] leading-snug text-white/95">{selected.text}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => togglePinMemory(selected.id)}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition ${
                  selected.pinned ? 'bg-amber-400/90 text-[#231d36]' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Pin size={12} /> {selected.pinned ? 'Pinned' : 'Pin'}
              </button>
              <button
                type="button"
                onClick={() => deleteMemory(selected.id)}
                aria-label="Forget memory"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-rose-200 hover:bg-rose-500/30"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pin a custom memory */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') addManualMemory() }}
          placeholder={`Teach ${petName} something to always remember (e.g. I love iced matcha in the morning)...`}
          className="neu-inset h-10 min-w-[220px] flex-1 rounded-full px-4 text-[12px] text-foreground outline-none focus:ring-2 focus:ring-primary/35"
        />
        <select
          aria-label="Memory category"
          value={category}
          onChange={e => setCategory(e.target.value as MemoryCategory)}
          className="neu-inset h-10 rounded-full px-3 text-[11.5px] font-medium text-foreground outline-none"
        >
          {(Object.keys(MEMORY_CATEGORY_META) as MemoryCategory[]).map(cat => (
            <option key={cat} value={cat}>{MEMORY_CATEGORY_META[cat].label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={addManualMemory}
          disabled={!draft.trim()}
          className="neu-btn-primary h-10 px-4 text-[11.5px] disabled:opacity-50"
        >
          <Plus size={14} /> Pin star
        </button>
      </div>
    </section>
  )
}
