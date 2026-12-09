type SwimArea = { zoneId: string; x: number; z: number; rx: number; rz: number; y: number }
export function canPetSwim(species: string): boolean
export const swimAreas: SwimArea[]
export function swimAreaForZone(zoneId: string): SwimArea | undefined
export function swimAreaAt(x: number, z: number): SwimArea | undefined
