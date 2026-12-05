export type MemoryCategory = 'cozy' | 'playful' | 'milestone' | 'preference' | 'adventure'
export type MemorySource = 'chat' | 'care' | 'diary' | 'world' | 'manual'

export interface EmotionalMemory {
  id: string
  text: string
  category: MemoryCategory
  weight: number
  pinned: boolean
  createdAt: number
  lastRecalledAt: number
  source: MemorySource
  /** Constellation coordinates (0.08..0.92) for the interactive Memory Star-Map. */
  x: number
  y: number
}

const MEMORY_STORAGE_KEY = 'virtual-pet:emotional-memories-v1'
const MEMORY_EVENT = 'virtual-pet:memories-updated'
const MAX_MEMORIES = 64

export const MEMORY_CATEGORY_META: Record<
  MemoryCategory,
  { label: string; color: string; glow: string }
> = {
  cozy: { label: 'Cozy', color: '#ff8a7a', glow: 'rgba(255, 138, 122, 0.55)' },
  playful: { label: 'Playful', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.5)' },
  milestone: { label: 'Milestone', color: '#a855f7', glow: 'rgba(168, 85, 247, 0.55)' },
  preference: { label: 'Preference', color: '#ec4899', glow: 'rgba(236, 72, 153, 0.55)' },
  adventure: { label: 'Adventure', color: '#14b8a6', glow: 'rgba(20, 184, 166, 0.55)' },
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

function starCoords(seedText: string): { x: number; y: number } {
  const h1 = hashSeed(seedText)
  const h2 = hashSeed(`${seedText}:y`)
  return {
    x: 0.1 + ((h1 % 800) / 1000),
    y: 0.14 + ((h2 % 720) / 1000),
  }
}

function normalizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2),
  )
}

function overlapRatio(a: string, b: string): number {
  const wa = normalizeWords(a)
  const wb = normalizeWords(b)
  if (!wa.size || !wb.size) return 0
  let common = 0
  for (const w of wa) {
    if (wb.has(w)) common++
  }
  return common / Math.min(wa.size, wb.size)
}

function defaultSeedMemories(): EmotionalMemory[] {
  const now = Date.now()
  const seeds: Array<{ text: string; category: MemoryCategory; weight: number; pinned: boolean; source: MemorySource }> = [
    {
      text: 'Settled into our sunlit 2.5D cottage together with warm tea and fairy lights.',
      category: 'milestone',
      weight: 5,
      pinned: true,
      source: 'care',
    },
    {
      text: 'Loves gentle head pats and curling up on the center woven rug.',
      category: 'cozy',
      weight: 4,
      pinned: false,
      source: 'care',
    },
    {
      text: 'Excited to explore Sunny Meadow and meet the 16 resident companions.',
      category: 'adventure',
      weight: 3,
      pinned: false,
      source: 'world',
    },
  ]
  return seeds.map((item, index) => {
    const coords = starCoords(`${item.text}:${index}`)
    return {
      id: `mem-seed-${index + 1}`,
      text: item.text,
      category: item.category,
      weight: item.weight,
      pinned: item.pinned,
      createdAt: now - (3 - index) * 3_600_000,
      lastRecalledAt: now - (3 - index) * 1_800_000,
      source: item.source,
      x: coords.x,
      y: coords.y,
    }
  })
}

export function readMemories(): EmotionalMemory[] {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY)
    if (!raw) return defaultSeedMemories()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultSeedMemories()
    return parsed
      .filter((item): item is EmotionalMemory => Boolean(item && typeof item.text === 'string' && typeof item.id === 'string'))
      .slice(0, MAX_MEMORIES)
  } catch {
    return defaultSeedMemories()
  }
}

export function writeMemories(items: EmotionalMemory[]): EmotionalMemory[] {
  const trimmed = items.slice(0, MAX_MEMORIES)
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // ignore storage quota
  }
  window.dispatchEvent(new CustomEvent(MEMORY_EVENT, { detail: trimmed }))
  return trimmed
}

export function subscribeMemories(listener: (items: EmotionalMemory[]) => void): () => void {
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<EmotionalMemory[]>).detail
    listener(detail ?? readMemories())
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === MEMORY_STORAGE_KEY) listener(readMemories())
  }
  window.addEventListener(MEMORY_EVENT, onCustom)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(MEMORY_EVENT, onCustom)
    window.removeEventListener('storage', onStorage)
  }
}

/** Natural memory decay + emotional weight + query relevance (inspired by InternalBeyond). */
export function memoryStrength(memory: EmotionalMemory, query = '', now = Date.now()): number {
  const ageDays = Math.max(0, (now - memory.lastRecalledAt) / 86_400_000)
  const decay = memory.pinned ? 1 : Math.exp(-ageDays / (memory.weight * 8 + 4))
  const relevance = query ? overlapRatio(memory.text, query) * 2.4 : 0
  return memory.weight * decay + (memory.pinned ? 1.5 : 0) + relevance
}

export function rememberMoment(input: {
  text: string
  category?: MemoryCategory
  weight?: number
  pinned?: boolean
  source?: MemorySource
}): EmotionalMemory[] {
  const clean = input.text.trim().slice(0, 220)
  if (!clean) return readMemories()
  const now = Date.now()
  const list = readMemories()

  // Deduplicate similar memories by reinforcing existing star instead of cloning
  const duplicateIndex = list.findIndex(item => overlapRatio(item.text, clean) >= 0.72)
  if (duplicateIndex >= 0) {
    const existing = list[duplicateIndex]
    const updated: EmotionalMemory = {
      ...existing,
      text: clean.length > existing.text.length ? clean : existing.text,
      weight: Math.min(5, Math.max(existing.weight, input.weight ?? existing.weight) + 0.35),
      pinned: existing.pinned || Boolean(input.pinned),
      lastRecalledAt: now,
    }
    const next = [...list]
    next[duplicateIndex] = updated
    return writeMemories(next)
  }

  const coords = starCoords(`${clean}:${now}`)
  const created: EmotionalMemory = {
    id: `mem-${now}-${Math.random().toString(36).slice(2, 7)}`,
    text: clean,
    category: input.category ?? 'cozy',
    weight: Math.max(1, Math.min(5, input.weight ?? 3)),
    pinned: Boolean(input.pinned),
    createdAt: now,
    lastRecalledAt: now,
    source: input.source ?? 'care',
    x: coords.x,
    y: coords.y,
  }
  const combined = [created, ...list]
  if (combined.length > MAX_MEMORIES) {
    // Evict lowest-strength unpinned star
    const unpinned = combined
      .map((m, idx) => ({ m, idx, score: memoryStrength(m, '', now) }))
      .filter(entry => !entry.m.pinned)
      .sort((a, b) => a.score - b.score)
    if (unpinned.length) combined.splice(unpinned[0].idx, 1)
  }
  return writeMemories(combined)
}

export function togglePinMemory(id: string): EmotionalMemory[] {
  const next = readMemories().map(item =>
    item.id === id ? { ...item, pinned: !item.pinned, lastRecalledAt: Date.now() } : item,
  )
  return writeMemories(next)
}

export function deleteMemory(id: string): EmotionalMemory[] {
  return writeMemories(readMemories().filter(item => item.id !== id))
}

/** Auto-distill meaningful user chat lines into emotional long-term memories. */
export function maybeExtractMemoryFromChat(userText: string, petName: string): EmotionalMemory[] | null {
  const clean = userText.trim()
  if (clean.length < 6) return null
  const lower = clean.toLowerCase()
  const preferenceHit = /\b(like|love|favorite|prefer|enjoy|hate|coffee|tea|music|sleep|tired|happy|sad|work|study)\b/.test(lower)
    || /[\u4e00-\u9fff]/.test(clean)
  if (!preferenceHit && clean.length < 18) return null
  const category: MemoryCategory = /\b(like|love|favorite|prefer|tea|coffee|music)\b/.test(lower)
    ? 'preference'
    : /\b(meadow|walk|trip|play|game|explore)\b/.test(lower)
      ? 'adventure'
      : 'cozy'
  return rememberMoment({
    text: `Owner shared with ${petName}: "${clean.slice(0, 140)}"`,
    category,
    weight: 3.5,
    source: 'chat',
  })
}

/** Retrieve top-N most relevant & active memories for automatic AI System Prompt injection. */
export function retrieveMemoriesForPrompt(query = '', limit = 5): EmotionalMemory[] {
  const now = Date.now()
  const list = readMemories()
  return [...list]
    .sort((a, b) => memoryStrength(b, query, now) - memoryStrength(a, query, now))
    .slice(0, limit)
}

export function formatMemoriesForPrompt(query = '', limit = 5): string {
  const picked = retrieveMemoriesForPrompt(query, limit)
  if (!picked.length) return ''
  return picked
    .map(m => `- [${m.category}${m.pinned ? ', cherished' : ''}] ${m.text}`)
    .join('\n')
}
