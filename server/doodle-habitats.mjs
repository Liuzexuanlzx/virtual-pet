const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (x, low, high) => {
  const t = Math.max(0, Math.min(1, (x - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

const waterLevel = 0.1
const pondBounds = { x: 2.7, z: 1.45, radiusX: 2.47, radiusZ: 1.95 }
const pondDistance = (x, z) =>
  Math.hypot((x - pondBounds.x) / pondBounds.radiusX, (z - pondBounds.z) / pondBounds.radiusZ)
const hill = (x, z) => 0.39 + 0.19 * Math.sin(x * 0.43 + z * 0.31)
  + 0.84 * Math.exp(-((x + 2.4) ** 2 + (z + 3.65) ** 2) / 8)
  + 0.23 * Math.exp(-((x - 4.1) ** 2 + (z + 2.7) ** 2) / 6)
const height = (x, z) => lerp(-0.29, hill(x, z), smoothstep(pondDistance(x, z), 0.69, 1.2))

const lake = { x: 2.05, z: 4.03, rx: 3.42, rz: 2.48, y: 0.08 }
const lakeDistance = (x, z) =>
  Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) + Math.sin(x * 1.5 + z * 1.2) * 0.045

const peaks = [
  [-2.2, -4.35, 6.45, 3.05, 3.7], [-0.68, -4.77, 6.0, 2.65, 3.15],
  [-3.9, -4.88, 4.25, 2.62, 3.21], [1.05, -4.04, 4.5, 2.7, 3.3],
  [2.67, -4.7, 3.7, 2.45, 3.4], [4.2, -4.45, 3.19, 2.36, 2.92],
  [5.67, -3.72, 2.48, 2.7, 2.8],
]

function ground(x, z) {
  const foothill = 0.3 + 1.12 * Math.exp(-((x + 0.6) ** 2 / 42 + (z + 1.72) ** 2 / 8))
  let ridge = 0
  for (const [cx, cz, height, rx, rz] of peaks) {
    const dx = (x - cx) / rx
    const dz = (z - cz) / rz
    const angle = Math.atan2(dz, dx)
    const distance = Math.hypot(dx, dz) * (1 + Math.sin(angle * 5 + cx) * 0.18 + Math.cos(angle * 3) * 0.1)
    const slope = height * Math.max(0, 1 - distance) ** 1.17
    ridge = Math.max(ridge, slope)
  }
  const ridges = (Math.sin(x * 3.8 + z * 1.16) * 0.16 + Math.cos(x * 7.65 - z * 1.25) * 0.092)
    * smoothstep(ridge, 0.6, 2.9)
  return lerp(-0.32, foothill + ridge + ridges, smoothstep(lakeDistance(x, z), 0.7, 1.12))
}


const seaLevel = 0.13
const shore = (z) => 0.16 + Math.sin(z * 0.72) * 0.36 + Math.sin(z * 1.67 + 1.3) * 0.16
const shelf = (x, z) => 2.38 + Math.sin(z * 0.53) * 0.16
  + Math.cos(x * 0.69 + z * 0.51) * 0.12 + 0.23 * Math.exp(-((z + 3.3) ** 2 + (x + 1.9) ** 2) / 4)

export { waterLevel, pondBounds, pondDistance, height, lake, lakeDistance, ground, seaLevel, shore, shelf }

export const HABITAT_SCALE = 1.25
export const HABITAT_EDGE = 6
export const HABITAT_RAMP = 4
export const habitats = [
  { id: 'meadow-model', x: -36, z: 7, entryX: -2.4, entryZ: 5.4, icon: 'leaf' },
  { id: 'alpine-model', x: 48, z: -56, entryX: -2, entryZ: 5.4, icon: 'tent' },
  { id: 'coast-model', x: 40, z: 65, entryX: -3.3, entryZ: 5.4, icon: 'lighthouse' },
]

const landmarks = {
  'meadow-model': [[-3, -3.62, 0.68, 4]],
  'alpine-model': [[-3.28, 2.85, 0.84, 2], [-4.86, 3.2, 0.77, 2]],
  'coast-model': [[-1.45, -3.7, 0.8, 7], [-4.31, -3.08, 0.75, 5], [-4.63, 0.39, 0.62, 5], [-4.8, 2.33, 0.6, 5]],
}

export const habitatColliders = habitats.flatMap(habitat => landmarks[habitat.id].map(([x, z, radius, height]) => ({
  x: habitat.x + x * HABITAT_SCALE, z: habitat.z + z * HABITAT_SCALE,
  radius: radius * HABITAT_SCALE, height, kind: 'structure',
})))

const layouts = {
  'meadow-model': { height, water: (x, z) => pondDistance(x, z) < 1.04 },
  'alpine-model': { height: ground, water: (x, z) => lakeDistance(x, z) < 1.04 },
  'coast-model': { height: (x, z) => x < shore(z) ? shelf(x, z) : seaLevel, water: (x, z) => x >= shore(z) - 0.16 },
}

export function habitatGroundAt(habitat, x, z) {
  const edge = Math.max(Math.abs(x), Math.abs(z))
  if (edge > HABITAT_EDGE + HABITAT_RAMP) return 0
  const cx = Math.max(-HABITAT_EDGE, Math.min(HABITAT_EDGE, x))
  const cz = Math.max(-HABITAT_EDGE, Math.min(HABITAT_EDGE, z))
  const layout = layouts[habitat.id]
  return Math.max(0, layout.height(cx, cz)) * (1 - smoothstep(edge, HABITAT_EDGE, HABITAT_EDGE + HABITAT_RAMP))
}

export function habitatSurfaceAt(x, z) {
  for (const habitat of habitats) {
    const lx = (x - habitat.x) / HABITAT_SCALE
    const lz = (z - habitat.z) / HABITAT_SCALE
    if (Math.max(Math.abs(lx), Math.abs(lz)) < HABITAT_EDGE + HABITAT_RAMP) return habitatGroundAt(habitat, lx, lz)
  }
  return 0
}

export function habitatWaterAt(x, z) {
  return habitats.some(habitat => {
    const lx = (x - habitat.x) / HABITAT_SCALE
    const lz = (z - habitat.z) / HABITAT_SCALE
    return Math.max(Math.abs(lx), Math.abs(lz)) <= HABITAT_EDGE && layouts[habitat.id].water(lx, lz)
  })
}

export function dryHabitatPosition(x, z) {
  if (!habitatWaterAt(x, z)) return null
  for (let distance = 0.16; distance <= 14; distance += 0.16) {
    for (let step = 0; step < 16; step++) {
      const angle = step * Math.PI / 8
      const shoreX = x + Math.cos(angle) * distance
      const shoreZ = z + Math.sin(angle) * distance
      if (!habitatWaterAt(shoreX, shoreZ)) return { x: shoreX, z: shoreZ }
    }
  }
  return null
}
