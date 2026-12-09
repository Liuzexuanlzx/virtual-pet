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
  Fish: { style: 'wriggle', speedMultiplier: 0.86, gaitRate: 6.8, bobHeight: 0.015, swayAmount: 0.06, leanAmount: 0.035, floatHeight: 0, turnRate: 8, tailRate: 7.4 },
  Bitsy: { style: 'scurry', speedMultiplier: 1.24, gaitRate: 12.2, bobHeight: 0.026, swayAmount: 0.018, leanAmount: 0.038, floatHeight: 0, turnRate: 16, tailRate: 9.2 },
  MochiOrange: { style: 'prowl', speedMultiplier: 1.04, gaitRate: 7.4, bobHeight: 0.044, swayAmount: 0.042, leanAmount: 0.045, floatHeight: 0, turnRate: 13.5, tailRate: 6.2 },
  MochiCalico: { style: 'prowl', speedMultiplier: 1.02, gaitRate: 7.2, bobHeight: 0.046, swayAmount: 0.044, leanAmount: 0.045, floatHeight: 0, turnRate: 13.5, tailRate: 6.4 },
  MochiCocoa: { style: 'waddle', speedMultiplier: 0.96, gaitRate: 6.2, bobHeight: 0.042, swayAmount: 0.048, leanAmount: 0.036, floatHeight: 0, turnRate: 11.5, tailRate: 5.0 },
  MochiCheeseMouse: { style: 'scurry', speedMultiplier: 1.14, gaitRate: 10.6, bobHeight: 0.036, swayAmount: 0.032, leanAmount: 0.04, floatHeight: 0, turnRate: 15, tailRate: 8.4 },
  MochiSilverMouse: { style: 'scurry', speedMultiplier: 1.14, gaitRate: 10.6, bobHeight: 0.036, swayAmount: 0.032, leanAmount: 0.04, floatHeight: 0, turnRate: 15, tailRate: 8.4 },
  MochiBerryMouse: { style: 'scurry', speedMultiplier: 1.12, gaitRate: 10.2, bobHeight: 0.038, swayAmount: 0.034, leanAmount: 0.04, floatHeight: 0, turnRate: 14.5, tailRate: 8.2 },
  MochiSamoyed: { style: 'trot', speedMultiplier: 1.06, gaitRate: 8.2, bobHeight: 0.052, swayAmount: 0.046, leanAmount: 0.042, floatHeight: 0, turnRate: 12.5, tailRate: 6.8 },
  MochiCorgi: { style: 'trot', speedMultiplier: 1.08, gaitRate: 8.8, bobHeight: 0.048, swayAmount: 0.048, leanAmount: 0.044, floatHeight: 0, turnRate: 13.5, tailRate: 7.4 },
  MochiCocoaPup: { style: 'waddle', speedMultiplier: 0.98, gaitRate: 6.8, bobHeight: 0.044, swayAmount: 0.050, leanAmount: 0.038, floatHeight: 0, turnRate: 11.5, tailRate: 5.8 },
  MochiLopBunny: { style: 'hop', speedMultiplier: 1.16, gaitRate: 8.8, bobHeight: 0.092, swayAmount: 0.024, leanAmount: 0.045, floatHeight: 0, turnRate: 12.5, tailRate: 7.6 },
  MochiSnowBunny: { style: 'hop', speedMultiplier: 1.18, gaitRate: 9.2, bobHeight: 0.098, swayAmount: 0.022, leanAmount: 0.048, floatHeight: 0, turnRate: 13, tailRate: 8.0 },
  MochiCreamBunny: { style: 'hop', speedMultiplier: 1.14, gaitRate: 8.4, bobHeight: 0.088, swayAmount: 0.026, leanAmount: 0.044, floatHeight: 0, turnRate: 12, tailRate: 7.2 },
}

export const PET_ACTION_LIBRARY = [
  'Idle', 'Walk', 'Run', 'Play', 'Pet', 'Dance', 'Cheer', 'Point', 'Throw', 'Spin', 'Sleep', 'Speak',
] as const

export function petMotionFor(species: Species) {
  return PET_MOTION_PROFILES[species]
}
