import { accessoryPositionFor, type Accessory, type PetCustom, type Species } from '../types/pet'
import { habitats, HABITAT_SCALE } from '../../server/doodle-habitats.mjs'
import { doodleScenes } from '../lib/doodle-scenes'

export type Vec3 = { x: number; y: number; z: number }
export type WeatherMode = 'day' | 'sunset' | 'rain' | 'night'
export type PetMood = 'happy' | 'sleepy' | 'excited'
export type PetTravelMode = 'companion' | 'exploring' | 'returning'

export interface PetWellbeing {
  fullness: number
  energy: number
  mood: PetMood
  sleeping: boolean
  canPlay: boolean
  canFetch: boolean
  readiness: number
  speedMultiplier: number
  followDistance: number
  wanderRadius: number
  sociability: number
  curiosity: number
  independence: number
  energyTrait: number
}
export type WorldAction = 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'pet' | 'play' | 'fetch' | 'sleep' | 'sit' | 'dance' | 'cheer' | 'point' | 'throw' | 'trick'
export type ChatChannel = 'nearby' | 'world' | 'system'
export type InteractionAction = 'pet' | 'play' | 'wave'

export const COMPANION_ACTIVITIES = ['Play ball', 'Sing together'] as const
export type CompanionActivity = typeof COMPANION_ACTIVITIES[number]
export type EmoteAction = 'wave' | 'cheer' | 'dance' | 'point' | 'throw' | 'trick'
export type WorldViewMode = 'first' | 'third'

export interface WorldZone {
  id: string
  name: string
  tagline: string
  center: Vec3
  radius: number
  color: string
  soft: string
}

export interface WorldPoi {
  id: string
  zoneId: string
  name: string
  description: string
  position: Vec3
  icon: string
  mapX: number
  mapY: number
}

export interface PlayerPresence {
  id: string
  name: string
  color: string
  position: Vec3
  rotation: number
  zoneId: string
  action: WorldAction
  seatedSeatId?: string | null
}

export interface PetPresence {
  id: string
  ownerId: string
  ownerName: string
  custom: PetCustom
  position: Vec3
  rotation: number
  zoneId: string
  mood: PetMood
  action: WorldAction
  allowPetting: boolean
  wellbeing: PetWellbeing
}

export interface PeerPresence {
  sessionId: string
  player: PlayerPresence
  pet: PetPresence
  weather: WeatherMode
  sentAt: number
}

export interface ChatMessage {
  id: string
  fromId: string
  fromName: string
  text: string
  channel: ChatChannel
  zoneId: string
  ts: number
}

export interface WorldActivity {
  id: 'fetch'
  active: boolean
  score: number
  endsAt: number
  startedBy: string
}

export interface InteractionEvent {
  id: string
  fromId: string
  fromName: string
  targetId: string
  targetName: string
  action: InteractionAction
  activity?: CompanionActivity
  duration: number
  ts: number
}

export type WorldTransport = 'connecting' | 'reconnecting' | 'websocket' | 'broadcast' | 'offline' | 'auth-required'

export interface WorldMeta {
  totalPlayers: number
  activeZones: number
  serverTime: number
}

export interface PresenceDelta {
  type: 'presence-delta'
  sessionId: string
  player: {
    position: Vec3
    rotation: number
    zoneId: string
    action: WorldAction
  }
  pet: {
    position: Vec3
    rotation: number
    zoneId: string
    mood: PetMood
    action: WorldAction
    allowPetting: boolean
  }
  weather: WeatherMode
  sentAt: number
}

export type WorldPacket =
  | { type: 'presence'; presence: PeerPresence; travelPoiId?: string }
  | PresenceDelta
  | { type: 'presence-request'; sessionId: string; targetSessionId: string }
  | { type: 'leave'; sessionId: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'interaction'; interaction: InteractionEvent }
  | { type: 'weather'; sessionId: string; weather: WeatherMode; ts: number }
  | { type: 'activity'; sessionId: string; activity: WorldActivity; ts: number }
  | { type: 'snapshot'; peers: PeerPresence[]; weather: WeatherMode; activity: WorldActivity | null; meta?: WorldMeta }
  | { type: 'world-meta'; meta: WorldMeta }
  | { type: 'server-full'; message?: string }
  | { type: 'interaction-rejected'; interactionId: string; targetId: string; reason: string }
  | { type: 'movement-correction'; player: Vec3; pet: Vec3; zoneId: string; reason?: string }
  | { type: 'moderation-state'; sanctionType: 'mute' | 'ban'; reason: string; expiresAt: number | null }
  | { type: 'moderation-enforced'; action: 'kick' | 'ban'; reason: string; expiresAt: number | null }

export interface MapEntity {
  id: string
  type: 'player' | 'pet'
  name: string
  ownerName?: string
  position: Vec3
  zoneId: string
  action: WorldAction
}

export interface WorldSnapshot {
  playerId: string
  petId: string
  player: Vec3
  playerRotation: number
  pet: Vec3
  petMode: PetTravelMode
  petDistance: number
  zoneId: string
  entities: MapEntity[]
  fps: number
  nearbyCount: number
  nearbySeat: SeatInfo | null
  seatedSeat: SeatInfo | null
}

export interface SeatInfo {
  id: string
  label: string
  position: Vec3
  rotation: number
}

export interface SelectedEntity {
  id: string
  type: 'player' | 'pet' | 'object'
  name: string
  ownerId?: string
  ownerName?: string
  position: Vec3
  distance: number
  allowPetting?: boolean
  action?: WorldAction
}

export const WORLD_BOUNDS = 84

export const WORLD_ZONES: WorldZone[] = [
  ...habitats.map(habitat => {
    const scene = doodleScenes.find(item => item.id === habitat.id)!
    return { id: habitat.id, name: scene.title, tagline: scene.description,
      center: { x: habitat.x, y: 0, z: habitat.z }, radius: 9, color: '#7fa07b', soft: '#e1eddb' }
  }),
  {
    id: 'plaza',
    name: 'Welcome Plaza',
    tagline: 'Map board, benches and the fountain',
    center: { x: 0, y: 0, z: 6 },
    radius: 6.6,
    color: '#d8b78b',
    soft: '#f3e7d5',
  },
  {
    id: 'meadow',
    name: 'Sunny Meadow',
    tagline: 'The open social lawn',
    center: { x: 0, y: 0, z: 0 },
    radius: 6.4,
    color: '#78a06b',
    soft: '#e5eedf',
  },
  {
    id: 'play',
    name: 'Play Garden',
    tagline: 'Tunnels, hoops and shared toys',
    center: { x: -11, y: 0, z: -2 },
    radius: 5.2,
    color: '#d69b5c',
    soft: '#f5e7d3',
  },
  {
    id: 'rest',
    name: 'Quiet Rest',
    tagline: 'Shade, beds and a slow moment',
    center: { x: 11, y: 0, z: -3 },
    radius: 5.2,
    color: '#8c9f79',
    soft: '#e8eddf',
  },
  {
    id: 'water',
    name: 'Ripple Pond',
    tagline: 'A shallow pond and lily stones',
    center: { x: 0, y: 0, z: -13 },
    radius: 6.2,
    color: '#72aeb8',
    soft: '#dceff1',
  },
  {
    id: 'stage',
    name: 'Little Stage',
    tagline: 'Events, tricks and group photos',
    center: { x: 0, y: 0, z: 11 },
    radius: 5.5,
    color: '#b57d78',
    soft: '#f2e2df',
  },
  {
    id: 'photo',
    name: 'Memory Corner',
    tagline: 'A bright frame for shared moments',
    center: { x: 14, y: 0, z: 8 },
    radius: 4.7,
    color: '#bc8fa8',
    soft: '#f3e4ed',
  },
  {
    id: 'woodland',
    name: 'Whisper Grove',
    tagline: 'Paths, trees and quiet discovery',
    center: { x: -15, y: 0, z: 10 },
    radius: 6,
    color: '#617b5d',
    soft: '#e1e8db',
  },
  {
    id: 'wildflower',
    name: 'Wildflower Rise',
    tagline: 'A bright slope alive with butterflies',
    center: { x: -21, y: 0, z: 20 },
    radius: 6.4,
    color: '#b77d9a',
    soft: '#f1dfea',
  },
  {
    id: 'orchard',
    name: 'Sunset Orchard',
    tagline: 'Fruit trees, hammocks and warm light',
    center: { x: 21, y: 0, z: -17 },
    radius: 6.2,
    color: '#b48647',
    soft: '#f3e6ce',
  },
  {
    id: 'great-oak',
    name: 'Great Oak',
    tagline: 'An old tree and a circle of quiet seats',
    center: { x: 20, y: 0, z: 19 },
    radius: 6.3,
    color: '#62805a',
    soft: '#e1eadc',
  },
  {
    id: 'willow-creek',
    name: 'Willow Creek',
    tagline: 'A narrow stream, reeds and a timber bridge',
    center: { x: -21, y: 0, z: -18 },
    radius: 6.3,
    color: '#5e9ba1',
    soft: '#dceced',
  },
  {
    id: 'moon-lake',
    name: 'Moon Lake',
    tagline: 'A wide evening lake with a timber dock',
    center: { x: 0, y: 0, z: -43 },
    radius: 9,
    color: '#668ca8',
    soft: '#dfe9f1',
  },
  {
    id: 'sunset-hill',
    name: 'Sunset Hill',
    tagline: 'A warm overlook above the western meadow',
    center: { x: -38, y: 0, z: 36 },
    radius: 8.5,
    color: '#b57f59',
    soft: '#f0e2d3',
  },
  {
    id: 'market-lane',
    name: 'Market Lane',
    tagline: 'Pavilions, lanterns and a lively social street',
    center: { x: 39, y: 0, z: 35 },
    radius: 8.5,
    color: '#b3716f',
    soft: '#f1dedd',
  },
  {
    id: 'moss-gate',
    name: 'Moss Gate',
    tagline: 'A quiet stone arch beyond the western woods',
    center: { x: -38, y: 0, z: -36 },
    radius: 8.5,
    color: '#537569',
    soft: '#dce8df',
  },
  {
    id: 'festival-green',
    name: 'Festival Green',
    tagline: 'Bunting, picnic blankets and a wide community lawn',
    center: { x: 2, y: 0, z: 56 },
    radius: 9.5,
    color: '#9fa65e',
    soft: '#edf0d8',
  },
  {
    id: 'lavender-farm',
    name: 'Lavender Farm',
    tagline: 'Fragrant rows, a greenhouse and a little windmill',
    center: { x: -56, y: 0, z: 4 },
    radius: 9.5,
    color: '#9a7eaa',
    soft: '#ece4f0',
  },
  {
    id: 'sunrise-terrace',
    name: 'Sunrise Terrace',
    tagline: 'A high stone lookout with a brass sky telescope',
    center: { x: 56, y: 0, z: 8 },
    radius: 9.5,
    color: '#b59561',
    soft: '#f1e9d7',
  },
  {
    id: 'crystal-falls',
    name: 'Crystal Falls',
    tagline: 'A bright waterfall, rocky pool and fern-lined trail',
    center: { x: 24, y: 0, z: -58 },
    radius: 10,
    color: '#5f9ca4',
    soft: '#dceff1',
  },
  {
    id: 'starfall-ridge',
    name: 'Starfall Ridge',
    tagline: 'A wind-swept overlook of tall grass, beacon stones and night flowers',
    center: { x: -68, y: 0, z: 65 },
    radius: 10,
    color: '#8b86a8',
    soft: '#e8e2ef',
  },
  {
    id: 'cedar-pass',
    name: 'Cedar Pass',
    tagline: 'A shaded trail beneath taller trees and lantern stones',
    center: { x: 69, y: 0, z: -64 },
    radius: 10,
    color: '#56775f',
    soft: '#dfe9df',
  },
  {
    id: 'jacaranda-station',
    name: 'Jacaranda Station',
    tagline: 'A blossom-lined tram stop with a lavender canopy and platform seats',
    center: { x: 64, y: 0, z: 36 },
    radius: 8.5,
    color: '#7567a8',
    soft: '#e9e3f2',
  },
  {
    id: 'spring-art-studio',
    name: 'Spring Art Studio',
    tagline: 'A cream cottage and glass-domed studio framed by cherry blossom and painting easels',
    center: { x: -66, y: 0, z: 32 },
    radius: 8.8,
    color: '#c87f8d',
    soft: '#f4e3e2',
  },
  {
    id: 'autumn-maple-island',
    name: 'Autumn Maple Island',
    tagline: 'Twin hex pavilions, a mirror lake and crimson maples wrapped in drifting leaves',
    center: { x: -66, y: 0, z: -24 },
    radius: 10.2,
    color: '#a74d32',
    soft: '#f0dfce',
  },
  {
    id: 'winter-hot-spring',
    name: 'Winter Hot Spring',
    tagline: 'A snowbound courtyard, steaming spring water and lantern-lit red plum branches',
    center: { x: -66, y: 0, z: -64 },
    radius: 10,
    color: '#667f9e',
    soft: '#e7edf4',
  },
  {
    id: 'sakura-waterside-room',
    name: 'Sakura Waterside Room',
    tagline: 'A blossom-framed tea house, arched bridge and clear stream under drifting pink petals',
    center: { x: 64, y: 0, z: -28 },
    radius: 10.2,
    color: '#c97d95',
    soft: '#f6e5eb',
  },
]

export const WORLD_POIS: WorldPoi[] = [
  ...habitats.map(habitat => {
    const scene = doodleScenes.find(item => item.id === habitat.id)!
    const position = { x: habitat.x + habitat.entryX * HABITAT_SCALE, y: 0, z: habitat.z + habitat.entryZ * HABITAT_SCALE }
    const point = worldToMap(position)
    return { id: habitat.id, zoneId: habitat.id, name: scene.title, description: scene.description,
      position, icon: habitat.icon, mapX: point.x, mapY: point.y }
  }),
  {
    id: 'map-board',
    zoneId: 'plaza',
    name: 'World map board',
    description: 'Start here. Every path in the meadow connects back to the plaza.',
    position: { x: 1.8, y: 0, z: 8.4 },
    icon: 'map',
    mapX: 52,
    mapY: 68,
  },
  {
    id: 'fountain',
    zoneId: 'meadow',
    name: 'Wish fountain',
    description: 'A central meeting point where companions often stop to say hello.',
    position: { x: 0, y: 0, z: 0 },
    icon: 'sparkles',
    mapX: 50,
    mapY: 50,
  },
  {
    id: 'fetch-field',
    zoneId: 'play',
    name: 'Fetch field',
    description: 'Throw the shared ball and let the nearest companions chase it.',
    position: { x: -11, y: 0, z: -2 },
    icon: 'ball',
    mapX: 26,
    mapY: 47,
  },
  {
    id: 'rest-canopy',
    zoneId: 'rest',
    name: 'Rest canopy',
    description: 'Pet beds, shaded benches and a calm corner away from the crowd.',
    position: { x: 11, y: 0, z: -3 },
    icon: 'moon',
    mapX: 74,
    mapY: 45,
  },
  {
    id: 'pond',
    zoneId: 'water',
    name: 'Ripple Pond',
    description: 'A shallow pond. Companions can walk the edge but not into deep water.',
    position: { x: 0, y: 0, z: -13 },
    icon: 'water',
    mapX: 50,
    mapY: 23,
  },
  {
    id: 'stage',
    zoneId: 'stage',
    name: 'Little Stage',
    description: 'World events and group tricks begin here.',
    position: { x: 0, y: 0, z: 11 },
    icon: 'star',
    mapX: 50,
    mapY: 74,
  },
  {
    id: 'photo-corner',
    zoneId: 'photo',
    name: 'Memory Corner',
    description: 'A photo frame, soft lights and room for four companions.',
    position: { x: 14, y: 0, z: 8 },
    icon: 'camera',
    mapX: 79,
    mapY: 69,
  },
  {
    id: 'grove',
    zoneId: 'woodland',
    name: 'Whisper Grove',
    description: 'A looping woodland path with lanterns and quiet discoveries.',
    position: { x: -15, y: 0, z: 10 },
    icon: 'tree',
    mapX: 28,
    mapY: 65,
  },
  {
    id: 'wildflower-rise',
    zoneId: 'wildflower',
    name: 'Wildflower Rise',
    description: 'A raised flower field where butterflies drift between bright beds.',
    position: { x: -21, y: 0, z: 20 },
    icon: 'flower',
    mapX: 19,
    mapY: 79,
  },
  {
    id: 'sunset-orchard',
    zoneId: 'orchard',
    name: 'Sunset Orchard',
    description: 'Fruit trees and a hammock terrace on the warm side of the meadow.',
    position: { x: 21, y: 0, z: -17 },
    icon: 'fruit',
    mapX: 81,
    mapY: 25,
  },
  {
    id: 'great-oak',
    zoneId: 'great-oak',
    name: 'Great Oak',
    description: 'The oldest tree in the meadow. Sit beneath its wide canopy.',
    position: { x: 20, y: 0, z: 19 },
    icon: 'tree',
    mapX: 79,
    mapY: 78,
  },
  {
    id: 'willow-creek',
    zoneId: 'willow-creek',
    name: 'Willow Creek',
    description: 'A timber bridge crosses the stream beside reeds and willow trees.',
    position: { x: -21, y: 0, z: -18 },
    icon: 'water',
    mapX: 19,
    mapY: 24,
  },
  {
    id: 'moon-lake',
    zoneId: 'moon-lake',
    name: 'Moon Lake',
    description: 'A broad lake with a dock, reeds and lantern reflections.',
    position: { x: 0, y: 0, z: -43 },
    icon: 'water',
    mapX: 50,
    mapY: 9,
  },
  {
    id: 'sunset-hill',
    zoneId: 'sunset-hill',
    name: 'Sunset Hill',
    description: 'A western overlook with warm stone terraces and long views.',
    position: { x: -38, y: 0, z: 36 },
    icon: 'star',
    mapX: 15,
    mapY: 84,
  },
  {
    id: 'market-lane',
    zoneId: 'market-lane',
    name: 'Market Lane',
    description: 'A row of striped pavilions and lanterns for social gatherings.',
    position: { x: 39, y: 0, z: 35 },
    icon: 'sparkles',
    mapX: 86,
    mapY: 84,
  },
  {
    id: 'moss-gate',
    zoneId: 'moss-gate',
    name: 'Moss Gate',
    description: 'An old stone arch at the edge of the western woods.',
    position: { x: -38, y: 0, z: -36 },
    icon: 'tree',
    mapX: 15,
    mapY: 9,
  },
  {
    id: 'festival-green',
    zoneId: 'festival-green',
    name: 'Festival Green',
    description: 'A broad lawn for picnics, group photos and seasonal community events.',
    position: { x: 2, y: 0, z: 56 },
    icon: 'star',
    mapX: 51,
    mapY: 91,
  },
  {
    id: 'lavender-farm',
    zoneId: 'lavender-farm',
    name: 'Lavender Farm',
    description: 'Rows of lavender, a glass greenhouse and a windmill at the western edge.',
    position: { x: -56, y: 0, z: 4 },
    icon: 'flower',
    mapX: 8,
    mapY: 54,
  },
  {
    id: 'sunrise-terrace',
    zoneId: 'sunrise-terrace',
    name: 'Sunrise Terrace',
    description: 'A raised lookout where residents watch clouds cross the eastern meadow.',
    position: { x: 56, y: 0, z: 8 },
    icon: 'sparkles',
    mapX: 92,
    mapY: 55,
  },
  {
    id: 'crystal-falls',
    zoneId: 'crystal-falls',
    name: 'Crystal Falls',
    description: 'A small waterfall spills into a clear pool beneath fern-covered rocks.',
    position: { x: 24, y: 0, z: -58 },
    icon: 'water',
    mapX: 61,
    mapY: 7,
  },
  {
    id: 'starfall-ridge',
    zoneId: 'starfall-ridge',
    name: 'Starfall Ridge',
    description: 'A newer overlook at the north-west edge of the meadow, with a stone beacon and wind-bent grass.',
    position: { x: -68, y: 0, z: 65 },
    icon: 'star',
    mapX: 15,
    mapY: 93,
  },
  {
    id: 'cedar-pass',
    zoneId: 'cedar-pass',
    name: 'Cedar Pass',
    description: 'A cooler trail through taller trees, fallen logs and small lantern stones.',
    position: { x: 69, y: 0, z: -64 },
    icon: 'tree',
    mapX: 92,
    mapY: 7,
  },
  {
    id: 'jacaranda-station',
    zoneId: 'jacaranda-station',
    name: 'Jacaranda Station',
    description: 'A blossom-lined tram stop where the meadow meets the purple platform.',
    position: { x: 64, y: 0, z: 36 },
    icon: 'sparkles',
    mapX: 88,
    mapY: 74,
  },
  {
    id: 'spring-art-studio',
    zoneId: 'spring-art-studio',
    name: 'Spring Art Studio',
    description: 'A glass-domed garden studio where cherry petals drift across easels and a quiet spring pond.',
    position: { x: -66, y: 0, z: 32 },
    icon: 'sparkles',
    mapX: 15,
    mapY: 67,
  },
  {
    id: 'autumn-maple-island',
    zoneId: 'autumn-maple-island',
    name: 'Autumn Maple Island',
    description: 'A mirror lake surrounds twin hexagonal pavilions beneath a glowing crimson maple canopy.',
    position: { x: -66, y: 0, z: -24 },
    icon: 'tree',
    mapX: 15,
    mapY: 37,
  },
  {
    id: 'winter-hot-spring',
    zoneId: 'winter-hot-spring',
    name: 'Winter Hot Spring',
    description: 'Steam curls from a stone spring beside a warm engawa, snow lanterns and red plum blossoms.',
    position: { x: -66, y: 0, z: -64 },
    icon: 'sparkles',
    mapX: 15,
    mapY: 18,
  },
  {
    id: 'sakura-waterside-room',
    zoneId: 'sakura-waterside-room',
    name: 'Sakura Waterside Room',
    description: 'A warm waterside tea room, arched bridge and clear stream framed by sculpted sakura blossoms.',
    position: { x: 64, y: 0, z: -28 },
    icon: 'tree',
    mapX: 88,
    mapY: 35,
  },
]

export const WEATHER_LABELS: Record<WeatherMode, string> = {
  day: 'Clear afternoon',
  sunset: 'Golden hour',
  rain: 'Soft rain',
  night: 'Lantern night',
}

export function distance2D(a: Vec3, b: Vec3) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

export function worldToMap(position: Vec3, padding = 6) {
  const size = 100 - padding * 2
  return {
    x: padding + ((position.x + WORLD_BOUNDS) / (WORLD_BOUNDS * 2)) * size,
    y: padding + ((position.z + WORLD_BOUNDS) / (WORLD_BOUNDS * 2)) * size,
  }
}

export function zoneAt(position: Vec3): WorldZone {
  let closest = WORLD_ZONES.find(zone => zone.id === 'plaza')!
  let best = Number.POSITIVE_INFINITY
  for (const zone of WORLD_ZONES) {
    const distance = distance2D(position, zone.center)
    const score = distance - zone.radius * 0.18
    if (score < best) {
      best = score
      closest = zone
    }
  }
  return closest
}

export function poiById(id: string) {
  return WORLD_POIS.find(poi => poi.id === id)
}

function pet(
  name: string,
  species: Species,
  color: string,
  accessory: Accessory,
): PetCustom {
  return {
    name,
    species,
    color,
    accessory,
    accessoryColor: undefined,
    accessoryPos: accessory === 'None'
      ? accessoryPositionFor(species, 'Bow')
      : accessoryPositionFor(species, accessory),
    size: 0.86,
    pronouns: 'they / them',
    traits: [55, 62, 58, 50],
    parts: {},
  }
}

export interface BotDefinition {
  id: string
  name: string
  color: string
  start: Vec3
  waypoints: Vec3[]
  pet: PetCustom
  allowPetting: boolean
  line: string
}

export const BOT_PLAYERS: BotDefinition[] = [
  {
    id: 'bot-aria',
    name: 'Aria',
    color: '#ba6658',
    start: { x: 4.8, y: 0, z: 2.2 },
    waypoints: [{ x: 4.8, y: 0, z: 2.2 }, { x: 6.6, y: 0, z: 4.5 }, { x: 4.1, y: 0, z: 6.8 }],
    pet: pet('Pip', 'MochiOrange', '#f5a858', 'Soft scarf'),
    allowPetting: true,
    line: 'Pip found the sunniest patch of grass again.',
  },
  {
    id: 'bot-noah',
    name: 'Noah',
    color: '#677f9b',
    start: { x: -10.8, y: 0, z: -2.2 },
    waypoints: [{ x: -10.8, y: 0, z: -2.2 }, { x: -12.5, y: 0, z: -4.1 }, { x: -9.3, y: 0, z: 0.35 }],
    pet: pet('Biscuit', 'MochiCorgi', '#e8a258', 'Knit hat'),
    allowPetting: true,
    line: 'Anyone up for a gentle fetch game?',
  },
  {
    id: 'bot-mina',
    name: 'Mina',
    color: '#7b6aa8',
    start: { x: 10.8, y: 0, z: -3.2 },
    waypoints: [{ x: 10.8, y: 0, z: -3.2 }, { x: 12.6, y: 0, z: -5.4 }, { x: 8.2, y: 0, z: -5.9 }],
    pet: pet('Clover', 'MochiLopBunny', '#f4dfd0', 'Bow'),
    allowPetting: false,
    line: 'Clover is taking a quiet minute by the beds.',
  },
  {
    id: 'bot-leo',
    name: 'Leo',
    color: '#b88b3e',
    start: { x: -12.5, y: 0, z: -42.0 },
    waypoints: [{ x: -12.5, y: 0, z: -42.0 }, { x: -12.0, y: 0, z: -47.5 }, { x: -13.6, y: 0, z: -49.0 }],
    pet: pet('Mochi', 'MochiCalico', '#ffffff', 'Round glasses'),
    allowPetting: true,
    line: 'Mochi keeps watching the fountain. Very serious business.',
  },
  {
    id: 'bot-sora',
    name: 'Sora',
    color: '#507d72',
    start: { x: -35.4, y: 0, z: 34.2 },
    waypoints: [{ x: -35.4, y: 0, z: 34.2 }, { x: -40.8, y: 0, z: 37.1 }, { x: -33.8, y: 0, z: 42.4 }],
    pet: pet('Ember', 'MochiCheeseMouse', '#f7cf78', 'Red scarf'),
    allowPetting: true,
    line: 'The grove is nicer when the lamps come on.',
  },
  {
    id: 'bot-ivy',
    name: 'Ivy',
    color: '#9a6077',
    start: { x: 36.4, y: 0, z: 33.5 },
    waypoints: [{ x: 36.4, y: 0, z: 33.5 }, { x: 41.7, y: 0, z: 36.2 }, { x: 36.8, y: 0, z: 40.1 }],
    pet: pet('Juniper', 'MochiCocoa', '#8c6244', 'Star clip'),
    allowPetting: false,
    line: 'We are waiting for the group photo to start.',
  },
  {
    id: 'bot-kai',
    name: 'Kai',
    color: '#527d9d',
    start: { x: 0.8, y: 0, z: 9.7 },
    waypoints: [{ x: 0.8, y: 0, z: 9.7 }, { x: -3.5, y: 0, z: 10.7 }, { x: 2.2, y: 0, z: 13.1 }],
    pet: pet('Pebble', 'MochiSamoyed', '#fffcf7', 'Round glasses'),
    allowPetting: true,
    line: 'Pebble has learned how to wave. Sort of.',
  },
  {
    id: 'bot-june',
    name: 'June',
    color: '#8d7454',
    start: { x: -6.4, y: 0, z: 2.2 },
    waypoints: [{ x: -6.4, y: 0, z: 2.2 }, { x: -5.2, y: 0, z: 4.8 }, { x: -7.2, y: 0, z: 6.1 }],
    pet: pet('Cloud', 'MochiSnowBunny', '#ffffff', 'Soft scarf'),
    allowPetting: true,
    line: 'Cloud says hello to every new face in the plaza.',
  },
  {
    id: 'bot-rosa',
    name: 'Rosa',
    color: '#a75f73',
    start: { x: -20.5, y: 0, z: 17.4 },
    waypoints: [{ x: -20.5, y: 0, z: 17.4 }, { x: -23.2, y: 0, z: 20.6 }, { x: -18.4, y: 0, z: 22.1 }],
    pet: pet('Marigold', 'MochiBerryMouse', '#f4c7d6', 'Star clip'),
    allowPetting: true,
    line: 'Marigold is trying to count every butterfly.',
  },
  {
    id: 'bot-oren',
    name: 'Oren',
    color: '#9b7440',
    start: { x: 19.5, y: 0, z: -20.2 },
    waypoints: [{ x: 19.5, y: 0, z: -20.2 }, { x: 22.4, y: 0, z: -19.2 }, { x: 18.7, y: 0, z: -15.2 }],
    pet: pet('Cider', 'MochiCocoaPup', '#9b6f4e', 'Red scarf'),
    allowPetting: false,
    line: 'Cider has decided this picnic bench is officially his.',
  },
  {
    id: 'bot-may',
    name: 'May',
    color: '#5b8064',
    start: { x: 17.0, y: 0, z: 14.9 },
    waypoints: [{ x: 17.0, y: 0, z: 14.9 }, { x: 21.2, y: 0, z: 25.4 }, { x: 23.1, y: 0, z: 18.6 }],
    pet: pet('Acorn', 'MochiCreamBunny', '#f5e6cc', 'Knit hat'),
    allowPetting: true,
    line: 'Acorn keeps listening to the wind in the old oak.',
  },
  {
    id: 'bot-finn',
    name: 'Finn',
    color: '#527c83',
    start: { x: -33.8, y: 0, z: -35.0 },
    waypoints: [{ x: -33.8, y: 0, z: -35.0 }, { x: -40.4, y: 0, z: -37.2 }, { x: -35.1, y: 0, z: -40.3 }],
    pet: pet('Moss', 'MochiSilverMouse', '#cfd5de', 'Round glasses'),
    allowPetting: true,
    line: 'Moss likes the sound the bridge makes under little paws.',
  },
  {
    id: 'bot-theo',
    name: 'Theo',
    color: '#6f885f',
    start: { x: 1.2, y: 0, z: 53.8 },
    waypoints: [{ x: 1.2, y: 0, z: 53.8 }, { x: 5.2, y: 0, z: 57.1 }, { x: -1.7, y: 0, z: 59.2 }],
    pet: pet('Pipkin', 'MochiLopBunny', '#f0d8c4', 'Bow'),
    allowPetting: true,
    line: 'Pipkin has claimed the checked picnic blanket as his kingdom.',
  },
  {
    id: 'bot-sage',
    name: 'Sage',
    color: '#8b719a',
    start: { x: -53.6, y: 0, z: 3.1 },
    waypoints: [{ x: -53.6, y: 0, z: 3.1 }, { x: -57.8, y: 0, z: 6.4 }, { x: -52.9, y: 0, z: 8.2 }],
    pet: pet('Thyme', 'MochiCalico', '#fff8ee', 'Knit hat'),
    allowPetting: false,
    line: 'Thyme keeps sneezing at the lavender. Very dramatic.',
  },
  {
    id: 'bot-lumi',
    name: 'Lumi',
    color: '#9c8149',
    start: { x: 53.7, y: 0, z: 6.8 },
    waypoints: [{ x: 53.7, y: 0, z: 6.8 }, { x: 58.3, y: 0, z: 9.1 }, { x: 54.1, y: 0, z: 11.6 }],
    pet: pet('Nova', 'MochiOrange', '#f6b36c', 'Star clip'),
    allowPetting: true,
    line: 'Nova thinks the telescope is a very tall friend.',
  },
  {
    id: 'bot-rin',
    name: 'Rin',
    color: '#4e8790',
    start: { x: 17.3, y: 0, z: -52.0 },
    waypoints: [{ x: 17.3, y: 0, z: -52.0 }, { x: 30.4, y: 0, z: -53.6 }, { x: 27.5, y: 0, z: -50.5 }],
    pet: pet('Frost', 'MochiSamoyed', '#f7fbff', 'Soft scarf'),
    allowPetting: true,
    line: 'Frost likes to sit beside the pool and listen to the waterfall.',
  },
]

export const PLAYER_COLORS = ['#315f56', '#a05b4b', '#5d7194', '#8b6c9e', '#9b7a3f', '#477b88']

export function playerColor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return PLAYER_COLORS[hash % PLAYER_COLORS.length]
}

export function createChatMessage(
  fromId: string,
  fromName: string,
  text: string,
  channel: ChatChannel,
  zoneId: string,
): ChatMessage {
  return {
    id: `${fromId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fromId,
    fromName,
    text: text.trim().slice(0, 100),
    channel,
    zoneId,
    ts: Date.now(),
  }
}
