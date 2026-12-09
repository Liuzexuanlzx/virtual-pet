import { HABITAT_SCALE, habitats, lake, pondBounds, seaLevel, waterLevel } from './doodle-habitats.mjs'

export function canPetSwim(species) {
  return species === 'Fish' || species === 'Axolotl'
}

const habitatPools = {
  'meadow-model': { x: pondBounds.x, z: pondBounds.z, rx: pondBounds.radiusX * 0.9, rz: pondBounds.radiusZ * 0.9, y: waterLevel },
  'alpine-model': { x: lake.x, z: lake.z, rx: lake.rx * 0.88, rz: lake.rz * 0.86, y: lake.y },
  'coast-model': { x: 3.25, z: 0, rx: 2.65, rz: 5.7, y: seaLevel },
}

export const swimAreas = [
  { zoneId: 'water', x: 0, z: -13, rx: 4.4, rz: 4.4, y: 0.055 },
  { zoneId: 'moon-lake', x: 0, z: -43, rx: 10.15, rz: 10.15, y: 0.055 },
  { zoneId: 'crystal-falls', x: 23.6, z: -57.4, rx: 4.05, rz: 4.05, y: 0.08 },
  ...habitats.map(habitat => {
    const pool = habitatPools[habitat.id]
    return {
      zoneId: habitat.id,
      x: habitat.x + pool.x * HABITAT_SCALE,
      z: habitat.z + pool.z * HABITAT_SCALE,
      rx: pool.rx * HABITAT_SCALE,
      rz: pool.rz * HABITAT_SCALE,
      y: pool.y,
    }
  }),
]

export function swimAreaForZone(zoneId) {
  return swimAreas.find(area => area.zoneId === zoneId)
}

export function swimAreaAt(x, z) {
  return swimAreas.find(area => Math.hypot((x - area.x) / area.rx, (z - area.z) / area.rz) <= 1)
}
