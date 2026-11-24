import type { AppState, PetCustom } from '../types/pet'
import type { PetWellbeing } from './worldData'
export type { PetWellbeing } from './worldData'

export function derivePetWellbeing(state: AppState): PetWellbeing {
  const traits = state.custom.traits
  const fullness = Math.round(state.fullness)
  const energy = Math.round(state.energy)
  const energyTrait = traits[0] ?? 50
  const sociability = traits[1] ?? 50
  const curiosity = traits[2] ?? 50
  const independence = traits[3] ?? 50
  const readiness = Math.round(fullness * 0.45 + energy * 0.55)
  const sleeping = state.sleeping || energy < 12
  const mood: PetWellbeing['mood'] = sleeping || fullness < 18
    ? 'sleepy'
    : fullness > 68 && energy > 52
      ? 'excited'
      : 'happy'
  return {
    fullness,
    energy,
    mood,
    sleeping,
    canPlay: !sleeping && fullness >= 18 && energy >= 15,
    canFetch: !sleeping && fullness >= 20 && energy >= 22,
    readiness,
    speedMultiplier: 0.7 + energy / 100 * 0.38 + energyTrait / 100 * 0.08,
    followDistance: 1.45 + independence / 100 * 0.68,
    wanderRadius: 0.8 + curiosity / 100 * 2.1,
    sociability,
    curiosity,
    independence,
    energyTrait,
  }
}

export function wellbeingForCustom(_custom: PetCustom, fallback?: PetWellbeing): PetWellbeing {
  if (fallback) return fallback
  return {
    fullness: 70,
    energy: 70,
    mood: 'happy',
    sleeping: false,
    canPlay: true,
    canFetch: true,
    readiness: 70,
    speedMultiplier: 1,
    followDistance: 1.7,
    wanderRadius: 1.8,
    sociability: 55,
    curiosity: 55,
    independence: 55,
    energyTrait: 55,
  }
}
