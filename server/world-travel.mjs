import { habitats, HABITAT_SCALE } from './doodle-habitats.mjs'

export const MAP_TRAVEL_RADIUS = 3.5

const travelPoints = {
  'map-board': { x: 0, y: 0, z: 4.2 },
  fountain: { x: 0, y: 0, z: -5.2 },
  'fetch-field': { x: -11, y: 0, z: -5.8 },
  'rest-canopy': { x: 11, y: 0, z: -7.1 },
  pond: { x: 0, y: 0, z: -18.5 },
  stage: { x: 2, y: 0, z: 12.8 },
  'photo-corner': { x: 14, y: 0, z: 3.8 },
  grove: { x: -15, y: 0, z: 4.5 },
  'wildflower-rise': { x: -21, y: 0, z: 14.8 },
  'sunset-orchard': { x: 21, y: 0, z: -22 },
  'great-oak': { x: 20, y: 0, z: 13.5 },
  'willow-creek': { x: -21, y: 0, z: -23 },
  'moon-lake': { x: 0, y: 0, z: -50.5 },
  'sunset-hill': { x: -38, y: 0, z: 30.5 },
  'market-lane': { x: 39, y: 0, z: 29.5 },
  'moss-gate': { x: -38, y: 0, z: -41.5 },
  'festival-green': { x: 2, y: 0, z: 51.2 },
  'lavender-farm': { x: -52.4, y: 0, z: 4.2 },
  'sunrise-terrace': { x: 50.1, y: 0, z: 8.2 },
  'crystal-falls': { x: 23.4, y: 0, z: -50.8 },
  'jacaranda-station': { x: 57.5, y: 0, z: 31.5 },
  'spring-art-studio': { x: -58.2, y: 0, z: 31.2 },
  'autumn-maple-island': { x: -60.7, y: 0, z: -24.2 },
  'winter-hot-spring': { x: -59.5, y: 0, z: -61.5 },
  'starfall-ridge': { x: -68, y: 0, z: 60 },
  'cedar-pass': { x: 69, y: 0, z: -69 },
  'sakura-waterside-room': { x: 64, y: 0, z: -22.6 },
}

for (const habitat of habitats) {
  travelPoints[habitat.id] = {
    x: habitat.x + habitat.entryX * HABITAT_SCALE,
    y: 0,
    z: habitat.z + habitat.entryZ * HABITAT_SCALE,
  }
}

export function travelPointFor(poiId) {
  return typeof poiId === 'string' && Object.hasOwn(travelPoints, poiId) ? travelPoints[poiId] : undefined
}
