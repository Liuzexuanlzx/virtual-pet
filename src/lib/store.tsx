import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AppState, DecorItem, DecorType, Memory, PetCustom } from '../types/pet'
import { accessoryPositionFor, DEFAULT_ROOM } from '../types/pet'
import { completedMeal, normalizeLastFedAt } from './hunger'

const KEY = 'virtual-pet-v1'
const LEGACY_KEY = 'momo-studio-v2'
const ACTIVE_SPECIES: PetCustom['species'][] = ['Rabbit', 'Fox', 'Bear', 'Chubby', 'Calico', 'Boo', 'Wisp', 'Bunny', 'Axolotl', 'Bitsy']
const savedSpecies = (value: unknown): PetCustom['species'] =>
  ACTIVE_SPECIES.includes(value as PetCustom['species']) ? value as PetCustom['species'] : 'Chubby'

const initial = (): AppState => ({
  version: 4,
  fullness: 30,
  energy: 75,
  sleeping: false,
  lastFedAt: Date.now(),
  custom: {
    name: 'Momo',
    species: 'Chubby',
    color: '#d8cfc4',
    accessory: 'Bow',
    accessoryPos: accessoryPositionFor('Chubby', 'Bow'),
    size: 1,
    pronouns: 'they / them',
    traits: [38, 62, 45, 70],
    parts: {},
  },
  bonds: { Luna: 60, Milo: 45, Cleo: 70 },
  welcomed: {},
  memories: [],
  room: structuredClone(DEFAULT_ROOM),
  desktop: false,
  quiet: false,
  motion: false,
})

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY) || 'null')
    if (!saved) return initial()
    saved.lastFedAt = normalizeLastFedAt(saved.lastFedAt)
    if (saved.version === 4) return { ...initial(), ...saved, custom: { ...initial().custom, ...(saved.custom ?? {}), species: savedSpecies(saved.custom?.species) } }
    if (saved.version === 3) {
      // migrate: add per-part dye map
      return {
        ...initial(),
        ...saved,
        version: 4,
        custom: { ...initial().custom, ...(saved.custom ?? {}), species: savedSpecies(saved.custom?.species), parts: saved.custom?.parts ?? {} },
      }
    }
    if (saved.version === 2 || saved.version === 1) {
      // migrate: traits 1..4 → 0..100; accessories renamed; add size / room / desktop
      const base = initial()
      const c = saved.custom ?? {}
      const mapAcc = (a: string) => (a === 'Bell collar' ? 'Star clip' : a === 'Soft scarf' ? 'Soft scarf' : a === 'Knit hat' ? 'Knit hat' : 'None')
      return {
        ...base,
        fullness: saved.fullness ?? 30,
        energy: saved.energy ?? 75,
        bonds: saved.bonds ?? base.bonds,
        welcomed: saved.welcomed ?? {},
        memories: saved.memories ?? [],
        quiet: !!saved.quiet,
        motion: !!saved.motion,
        custom: {
          ...base.custom,
          name: c.name ?? 'Momo',
          species: savedSpecies(c.species),
          color: typeof c.color === 'string' && c.color.startsWith('#') ? c.color : base.custom.color,
          pronouns: c.pronouns ?? base.custom.pronouns,
          accessory: mapAcc(c.accessory) as AppState['custom']['accessory'],
          accessoryPos: base.custom.accessoryPos,
          traits: Array.isArray(c.traits) ? c.traits.map((v: number) => Math.round(((v - 1) / 3) * 100)) : base.custom.traits,
        } as AppState['custom'],
      }
    }
  } catch { /* ignore */ }
  return initial()
}

export interface Store {
  state: AppState
  update: (fn: (s: AppState) => AppState) => void
  feed: (gain: number) => void
  rest: () => void
  saveCustom: (c: PetCustom) => void
  reset: () => void
  addMemory: (m: Memory) => void
  setBond: (friend: string, delta: number) => number
  welcome: (friend: string) => void
  saveDiary: (id: string, note: string) => void
  addDecor: (type: DecorType) => void
  moveDecor: (id: string, x: number, y: number) => void
  removeDecor: (id: string) => void
  setDesktop: (on: boolean) => void
}

const Ctx = createContext<Store | null>(null)

export function PetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load)

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  }, [state])

  const update = useCallback((fn: (s: AppState) => AppState) => setState(s => fn(structuredClone(s))), [])

  const store = useMemo<Store>(() => ({
    state,
    update,
    feed: (gain) => update(s => ({ ...s, ...completedMeal(s.fullness, gain) })),
    rest: () => update(s => { s.energy = Math.min(100, s.energy + 20); return s }),
    saveCustom: (c) => update(s => { s.custom = structuredClone(c); return s }),
    reset: () => setState(initial()),
    addMemory: (m) => update(s => { s.memories.push(m); return s }),
    setBond: (friend, delta) => {
      let gain = 0
      update(s => {
        const before = s.bonds[friend] ?? 0
        s.bonds[friend] = Math.min(100, before + delta)
        gain = s.bonds[friend] - before
        return s
      })
      return gain
    },
    welcome: (friend) => update(s => { s.welcomed[friend] = true; return s }),
    saveDiary: (id, note) => update(s => {
      const m = s.memories.find(x => x.id === id)
      if (m) { m.note = note; m.diary = true }
      return s
    }),
    addDecor: (type) => update(s => {
      const item: DecorItem = { id: 'd-' + Date.now().toString(36), type, x: 26 + Math.random() * 48, y: 40 + Math.random() * 30 }
      s.room.push(item)
      return s
    }),
    moveDecor: (id, x, y) => update(s => {
      const it = s.room.find(r => r.id === id)
      if (it) { it.x = Math.max(2, Math.min(92, x)); it.y = Math.max(2, Math.min(92, y)) }
      return s
    }),
    removeDecor: (id) => update(s => { s.room = s.room.filter(r => r.id !== id); return s }),
    setDesktop: (on) => update(s => { s.desktop = on; return s }),
  }), [state, update])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function usePet(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('usePet outside provider')
  return s
}
