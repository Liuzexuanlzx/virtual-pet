import { useCallback, useSyncExternalStore } from 'react'
import { WORLD_COACH_KEY } from './storageKeys'

export const WORLD_COACH_STEPS = [
  { id: 'move', title: 'Move through the meadow', body: 'Walk with W A S D, hold Shift to run, and press Space to jump. Drag the view to look around.', action: 'I am ready' },
  { id: 'camera', title: 'Choose your view', body: 'Press V or use the eye button to switch between first-person and third-person view.', action: 'Keep exploring' },
  { id: 'map', title: 'Never lose your way', body: 'Press M or open Map to place a waypoint, find your companion, and review field notes.', action: 'Got it' },
  { id: 'interact', title: 'Meet someone nearby', body: 'Walk within 4.8 metres, then select a player or companion to wave, pet, play, hide, or report.', action: 'Finish tour' },
] as const

export type WorldCoachStep = (typeof WORLD_COACH_STEPS)[number]
export type WorldCoachStepId = WorldCoachStep['id']

interface WorldCoachState {
  completed: WorldCoachStepId[]
  skipped: boolean
}

const EMPTY_STATE: WorldCoachState = { completed: [], skipped: false }
const STEP_IDS = new Set<WorldCoachStepId>(WORLD_COACH_STEPS.map(step => step.id))
const CHANGE_EVENT = 'virtual-pet:world-coach'
let cachedRaw: string | null = null
let cachedState: WorldCoachState = EMPTY_STATE

function normalizeState(value: unknown): WorldCoachState {
  if (!value || typeof value !== 'object') return EMPTY_STATE
  const candidate = value as Record<string, unknown>
  const completed = Array.isArray(candidate.completed)
    ? [...new Set(candidate.completed.filter((step): step is WorldCoachStepId => typeof step === 'string' && STEP_IDS.has(step as WorldCoachStepId)))]
    : []
  return { completed, skipped: candidate.skipped === true }
}

function readWorldCoachState(): WorldCoachState {
  if (typeof window === 'undefined') return EMPTY_STATE
  let raw: string
  try {
    raw = localStorage.getItem(WORLD_COACH_KEY) ?? ''
  } catch {
    return EMPTY_STATE
  }
  if (raw === cachedRaw) return cachedState
  cachedRaw = raw
  try {
    cachedState = normalizeState(JSON.parse(raw))
  } catch {
    cachedState = EMPTY_STATE
  }
  return cachedState
}

function writeWorldCoachState(state: WorldCoachState) {
  const raw = JSON.stringify(state)
  cachedRaw = raw
  cachedState = state
  try {
    localStorage.setItem(WORLD_COACH_KEY, raw)
  } catch {
    // Keep the tour controllable in-memory when storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
  window.dispatchEvent(new Event('virtual-pet:world-sync'))
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === WORLD_COACH_KEY) callback()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, callback)
  }
}

export function completeWorldCoachStep(step: WorldCoachStepId) {
  const current = readWorldCoachState()
  if (current.skipped || current.completed.includes(step)) return
  writeWorldCoachState({ ...current, completed: [...current.completed, step] })
}

export function skipWorldCoach() {
  const current = readWorldCoachState()
  if (current.skipped) return
  writeWorldCoachState({ ...current, skipped: true })
}

export function restartWorldCoach() {
  writeWorldCoachState({ completed: [], skipped: false })
}

export function useWorldCoach() {
  const state = useSyncExternalStore(subscribe, readWorldCoachState, () => EMPTY_STATE)
  const activeStep = WORLD_COACH_STEPS.find(step => !state.completed.includes(step.id)) ?? null
  const complete = useCallback((step: WorldCoachStepId) => completeWorldCoachStep(step), [])
  const skip = useCallback(() => skipWorldCoach(), [])
  const restart = useCallback(() => restartWorldCoach(), [])
  return { ...state, activeStep, complete, skip, restart }
}
