import { useCallback, useSyncExternalStore } from 'react'
import { createUuid } from '../lib/uuid'
import { WORLD_MEADOW_TRAIL_KEY } from './storageKeys'

export const MEADOW_TRAIL_VERSION = 1 as const
export type MeadowTrailStep = 0 | 1 | 2 | 3

export interface MeadowTrailState {
  version: typeof MEADOW_TRAIL_VERSION
  step: MeadowTrailStep
  run: number
  startedAt: number | null
  updatedAt: number | null
  completedAt: number | null
  rewardMemoryId: string | null
}

const CHANGE_EVENT = 'virtual-pet:meadow-trail'
const DEFAULT_TRAIL: MeadowTrailState = {
  version: MEADOW_TRAIL_VERSION,
  step: 0,
  run: 1,
  startedAt: null,
  updatedAt: null,
  completedAt: null,
  rewardMemoryId: null,
}

let cachedRaw: string | null = null
let cachedTrail = DEFAULT_TRAIL

function timestamp(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

export function normalizeMeadowTrailState(raw: unknown): MeadowTrailState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_TRAIL
  const saved = raw as Record<string, unknown>
  if (saved.version !== MEADOW_TRAIL_VERSION) return DEFAULT_TRAIL
  const step = Number(saved.step)
  if (![0, 1, 2, 3].includes(step)) return DEFAULT_TRAIL
  const run = Number(saved.run)
  return {
    version: MEADOW_TRAIL_VERSION,
    step: step as MeadowTrailStep,
    run: Number.isSafeInteger(run) && run > 0 && run <= 100_000 ? run : 1,
    startedAt: timestamp(saved.startedAt),
    updatedAt: timestamp(saved.updatedAt),
    completedAt: timestamp(saved.completedAt),
    rewardMemoryId: typeof saved.rewardMemoryId === 'string' && saved.rewardMemoryId.length <= 96
      ? saved.rewardMemoryId
      : null,
  }
}

export function readMeadowTrailState(): MeadowTrailState {
  if (typeof window === 'undefined') return DEFAULT_TRAIL
  let raw: string
  try {
    raw = profileStorage().getItem(WORLD_MEADOW_TRAIL_KEY) ?? ''
  } catch {
    return DEFAULT_TRAIL
  }
  if (raw === cachedRaw) return cachedTrail
  cachedRaw = raw
  try {
    cachedTrail = normalizeMeadowTrailState(JSON.parse(raw))
  } catch {
    cachedTrail = DEFAULT_TRAIL
  }
  return cachedTrail
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === WORLD_MEADOW_TRAIL_KEY) callback()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, callback)
  }
}

function commit(next: MeadowTrailState): MeadowTrailState | null {
  try {
    profileStorage().setItem(WORLD_MEADOW_TRAIL_KEY, JSON.stringify(next))
    window.dispatchEvent(new Event(CHANGE_EVENT))
    window.dispatchEvent(new Event('virtual-pet:world-sync'))
    return next
  } catch {
    return null
  }
}

export function advanceMeadowTrail(expectedStep: 0 | 1 | 2, rewardMemoryId?: string): MeadowTrailState | null {
  const current = readMeadowTrailState()
  if (current.step !== expectedStep) return null
  const now = Date.now()
  const nextStep = (expectedStep + 1) as MeadowTrailStep
  const memoryId = nextStep === 3
    ? (rewardMemoryId || `meadow-trail-${now}-${createUuid()}`).slice(0, 96)
    : null
  return commit({
    ...current,
    step: nextStep,
    startedAt: current.startedAt ?? now,
    updatedAt: now,
    completedAt: nextStep === 3 ? now : null,
    rewardMemoryId: memoryId,
  })
}

export function restartMeadowTrail(): MeadowTrailState | null {
  const current = readMeadowTrailState()
  const now = Date.now()
  return commit({
    version: MEADOW_TRAIL_VERSION,
    step: 0,
    run: Math.min(100_000, current.run + 1),
    startedAt: null,
    updatedAt: now,
    completedAt: null,
    rewardMemoryId: null,
  })
}

export function useMeadowTrail() {
  const trail = useSyncExternalStore(subscribe, readMeadowTrailState, () => DEFAULT_TRAIL)
  const advance = useCallback((expectedStep: 0 | 1 | 2, rewardMemoryId?: string) => (
    advanceMeadowTrail(expectedStep, rewardMemoryId)
  ), [])
  const restart = useCallback(() => restartMeadowTrail(), [])
  return { trail, advance, restart }
}
import { profileStorage } from '../lib/profile-storage'
