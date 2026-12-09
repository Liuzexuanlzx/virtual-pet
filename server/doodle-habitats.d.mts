export type Habitat = { id: 'meadow-model' | 'alpine-model' | 'coast-model'; x: number; z: number; entryX: number; entryZ: number; icon: string }
export const habitats: Habitat[]
export const habitatColliders: { x: number; z: number; radius: number; height: number; kind: 'structure' }[]
export const HABITAT_SCALE: number
export const HABITAT_EDGE: number
export const HABITAT_RAMP: number
export function habitatGroundAt(habitat: Habitat, x: number, z: number): number
export function habitatSurfaceAt(x: number, z: number): number
export function habitatWaterAt(x: number, z: number): boolean
export function dryHabitatPosition(x: number, z: number): { x: number; z: number } | null
export const waterLevel: number
export const pondBounds: { x: number; z: number; radiusX: number; radiusZ: number }
export function pondDistance(x: number, z: number): number
export function height(x: number, z: number): number
export const lake: { x: number; z: number; rx: number; rz: number; y: number }
export function lakeDistance(x: number, z: number): number
export function ground(x: number, z: number): number
export const seaLevel: number
export function shore(z: number): number
export function shelf(x: number, z: number): number
