import type { AppState, RetentionState } from '../types/pet'

export const HOUR_MS = 60 * 60 * 1000
export const DAY_MS = 24 * HOUR_MS
export const MAX_OFFLINE_MS = 7 * DAY_MS
export const FULLNESS_DECAY_PER_HOUR = 2
export const ENERGY_DECAY_PER_HOUR = 1
export const SLEEP_RECOVERY_PER_HOUR = 4

const clampPercent = (value: number) => Math.max(0, Math.min(100, Math.round(value)))

export function normalizeTimestamp(value: unknown, fallback = Date.now()): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

function localDayKey(value: number): string {
  const date = new Date(value)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function createRetention(now = Date.now()): RetentionState {
  return {
    firstVisitAt: now,
    lastVisitAt: now,
    visitDays: 1,
    milestones: { day1: true, day3: false, day7: false },
  }
}

export function normalizeRetention(value: unknown, now = Date.now()): RetentionState {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const milestones = raw.milestones && typeof raw.milestones === 'object'
    ? raw.milestones as Record<string, unknown>
    : {}
  const visitDays = Math.max(1, Math.min(7, Math.round(Number(raw.visitDays) || 1)))
  return {
    firstVisitAt: normalizeTimestamp(raw.firstVisitAt, now),
    lastVisitAt: normalizeTimestamp(raw.lastVisitAt, now),
    visitDays,
    milestones: {
      day1: milestones.day1 === true || visitDays >= 1,
      day3: milestones.day3 === true || visitDays >= 3,
      day7: milestones.day7 === true || visitDays >= 7,
    },
  }
}

export function advanceRetention(retention: RetentionState, now = Date.now()): RetentionState {
  const normalized = normalizeRetention(retention, now)
  if (now < normalized.lastVisitAt) {
    return { ...normalized, lastVisitAt: now }
  }
  if (localDayKey(now) === localDayKey(normalized.lastVisitAt)) {
    return { ...normalized, lastVisitAt: now }
  }
  const visitDays = Math.min(7, normalized.visitDays + 1)
  return {
    ...normalized,
    lastVisitAt: now,
    visitDays,
    milestones: {
      day1: true,
      day3: normalized.milestones.day3 || visitDays >= 3,
      day7: normalized.milestones.day7 || visitDays >= 7,
    },
  }
}

export function advancePetState(state: AppState, now = Date.now()): AppState {
  const lastSeenAt = normalizeTimestamp(state.lastSeenAt, now)
  const elapsedMs = Math.max(0, Math.min(MAX_OFFLINE_MS, now - lastSeenAt))
  const elapsedHours = elapsedMs / HOUR_MS
  const fullness = clampPercent(state.fullness - elapsedHours * FULLNESS_DECAY_PER_HOUR)
  const energyDelta = elapsedHours * (state.sleeping ? SLEEP_RECOVERY_PER_HOUR : -ENERGY_DECAY_PER_HOUR)
  const energy = clampPercent(state.energy + energyDelta)
  return {
    ...state,
    fullness,
    energy,
    lastSeenAt: now,
    retention: advanceRetention(state.retention, now),
  }
}
