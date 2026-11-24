export const HUNGER_AFTER_MS = 30 * 60 * 1000

export function normalizeLastFedAt(value: unknown, now = Date.now()): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= now ? value : now
}

export function isHungry(lastFedAt: number, now = Date.now()): boolean {
  return now - lastFedAt >= HUNGER_AFTER_MS
}

export function completedMeal(fullness: number, gain: number, now = Date.now()) {
  return { fullness: Math.min(100, fullness + gain), lastFedAt: now }
}
