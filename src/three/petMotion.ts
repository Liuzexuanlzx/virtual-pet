import type { Species } from '../types/pet'

export type PetMovementStyle = 'trot' | 'hop' | 'waddle' | 'prowl' | 'hover' | 'wriggle' | 'scurry'

export interface PetMotionProfile {
  style: PetMovementStyle
  speedMultiplier: number
  gaitRate: number
  bobHeight: number
  swayAmount: number
  leanAmount: number
  floatHeight: number
  turnRate: number
  tailRate: number
}

export const PET_MOTION_PROFILES: Record<Species, PetMotionProfile> = {
  Fox: { style: 'trot', speedMultiplier: 1.08, gaitRate: 9.2, bobHeight: 0.052, swayAmount: 0.032, leanAmount: 0.045, floatHeight: 0, turnRate: 13, tailRate: 5.2 },
  Bear: { style: 'waddle', speedMultiplier: 0.84, gaitRate: 5.4, bobHeight: 0.032, swayAmount: 0.062, leanAmount: 0.028, floatHeight: 0, turnRate: 8, tailRate: 2.4 },
  Rabbit: { style: 'hop', speedMultiplier: 1.16, gaitRate: 8.4, bobHeight: 0.105, swayAmount: 0.024, leanAmount: 0.05, floatHeight: 0, turnRate: 12, tailRate: 7.5 },
  Chubby: { style: 'waddle', speedMultiplier: 0.9, gaitRate: 5.8, bobHeight: 0.048, swayAmount: 0.05, leanAmount: 0.03, floatHeight: 0, turnRate: 8.5, tailRate: 3.3 },
  Calico: { style: 'prowl', speedMultiplier: 1.02, gaitRate: 7.2, bobHeight: 0.026, swayAmount: 0.036, leanAmount: 0.055, floatHeight: 0, turnRate: 14, tailRate: 6.4 },
  Bunny: { style: 'hop', speedMultiplier: 1.2, gaitRate: 9.6, bobHeight: 0.094, swayAmount: 0.02, leanAmount: 0.045, floatHeight: 0, turnRate: 13, tailRate: 8.2 },
  Boo: { style: 'hover', speedMultiplier: 0.94, gaitRate: 3.1, bobHeight: 0.052, swayAmount: 0.016, leanAmount: 0.035, floatHeight: 0.09, turnRate: 7, tailRate: 2.1 },
  Wisp: { style: 'hover', speedMultiplier: 1.0, gaitRate: 2.7, bobHeight: 0.038, swayAmount: 0.022, leanAmount: 0.04, floatHeight: 0.12, turnRate: 6.5, tailRate: 2.7 },
  Axolotl: { style: 'wriggle', speedMultiplier: 0.98, gaitRate: 6.2, bobHeight: 0.022, swayAmount: 0.072, leanAmount: 0.06, floatHeight: 0, turnRate: 9, tailRate: 6.8 },
  Bitsy: { style: 'scurry', speedMultiplier: 1.24, gaitRate: 12.2, bobHeight: 0.026, swayAmount: 0.018, leanAmount: 0.038, floatHeight: 0, turnRate: 16, tailRate: 9.2 },
}

export const PET_ACTION_LIBRARY = [
  'Idle', 'Walk', 'Run', 'Play', 'Pet', 'Dance', 'Cheer', 'Point', 'Throw', 'Spin', 'Sleep', 'Speak',
] as const

export function petMotionFor(species: Species) {
  return PET_MOTION_PROFILES[species]
}
