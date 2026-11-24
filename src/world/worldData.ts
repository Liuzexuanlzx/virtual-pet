import { accessoryPositionFor, type Accessory, type PetCustom, type Species } from '../types/pet'

export type Vec3 = { x: number; y: number; z: number }
export type WeatherMode = 'day' | 'sunset' | 'rain' | 'night'
export type PetMood = 'happy' | 'sleepy' | 'excited'
export type WorldAction = 'idle' | 'walk' | 'run' | 'wave' | 'pet' | 'play' | 'fetch' | 'sleep'
export type ChatChannel = 'nearby' | 'world' | 'system'
export type InteractionAction = 'pet' | 'play' | 'wave'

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
  duration: number
  ts: number
}

export type WorldPacket =
  | { type: 'presence'; presence: PeerPresence }
  | { type: 'leave'; sessionId: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'interaction'; interaction: InteractionEvent }
  | { type: 'weather'; sessionId: string; weather: WeatherMode; ts: number }
  | { type: 'activity'; sessionId: string; activity: WorldActivity; ts: number }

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
  zoneId: string
  entities: MapEntity[]
  fps: number
  nearbyCount: number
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

export const WORLD_BOUNDS = 23

export const WORLD_ZONES: WorldZone[] = [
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
    center: { x: -14, y: 0, z: 9 },
    radius: 5.5,
    color: '#617b5d',
    soft: '#e1e8db',
  },
]

export const WORLD_POIS: WorldPoi[] = [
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
    description: 'A looping woodland path with lamps and small discoveries.',
    position: { x: -14, y: 0, z: 9 },
    icon: 'tree',
    mapX: 22,
    mapY: 70,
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
  let closest = WORLD_ZONES[0]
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
    start: { x: 2.5, y: 0, z: 1.8 },
    waypoints: [{ x: 2.5, y: 0, z: 1.8 }, { x: 6.2, y: 0, z: 5.6 }, { x: 0.8, y: 0, z: 8.2 }],
    pet: pet('Pip', 'Fox', '#e4a265', 'Soft scarf'),
    allowPetting: true,
    line: 'Pip found the sunniest patch of grass again.',
  },
  {
    id: 'bot-noah',
    name: 'Noah',
    color: '#677f9b',
    start: { x: -8.5, y: 0, z: -2.6 },
    waypoints: [{ x: -8.5, y: 0, z: -2.6 }, { x: -12.5, y: 0, z: -4.1 }, { x: -9.3, y: 0, z: 0.7 }],
    pet: pet('Biscuit', 'Bear', '#b68a71', 'Knit hat'),
    allowPetting: true,
    line: 'Anyone up for a gentle fetch game?',
  },
  {
    id: 'bot-mina',
    name: 'Mina',
    color: '#7b6aa8',
    start: { x: 9.8, y: 0, z: -2.1 },
    waypoints: [{ x: 9.8, y: 0, z: -2.1 }, { x: 12.6, y: 0, z: -5.4 }, { x: 8.2, y: 0, z: -5.9 }],
    pet: pet('Clover', 'Rabbit', '#e9e3d6', 'Bow'),
    allowPetting: false,
    line: 'Clover is taking a quiet minute by the beds.',
  },
  {
    id: 'bot-leo',
    name: 'Leo',
    color: '#b88b3e',
    start: { x: -1.6, y: 0, z: -11.7 },
    waypoints: [{ x: -1.6, y: 0, z: -11.7 }, { x: 3.6, y: 0, z: -10.2 }, { x: 1.8, y: 0, z: -7.8 }],
    pet: pet('Mochi', 'Chubby', '#eee9df', 'Round glasses'),
    allowPetting: true,
    line: 'Mochi keeps watching the fountain. Very serious business.',
  },
  {
    id: 'bot-sora',
    name: 'Sora',
    color: '#507d72',
    start: { x: -11.7, y: 0, z: 8.8 },
    waypoints: [{ x: -11.7, y: 0, z: 8.8 }, { x: -16.2, y: 0, z: 10.4 }, { x: -12.9, y: 0, z: 13.1 }],
    pet: pet('Ember', 'Fox', '#d88755', 'Red scarf'),
    allowPetting: true,
    line: 'The grove is nicer when the lamps come on.',
  },
  {
    id: 'bot-ivy',
    name: 'Ivy',
    color: '#9a6077',
    start: { x: 12.2, y: 0, z: 7.1 },
    waypoints: [{ x: 12.2, y: 0, z: 7.1 }, { x: 15.5, y: 0, z: 9.2 }, { x: 11.4, y: 0, z: 10.3 }],
    pet: pet('Juniper', 'Bear', '#8f6e59', 'Star clip'),
    allowPetting: false,
    line: 'We are waiting for the group photo to start.',
  },
  {
    id: 'bot-kai',
    name: 'Kai',
    color: '#527d9d',
    start: { x: 0.8, y: 0, z: 9.7 },
    waypoints: [{ x: 0.8, y: 0, z: 9.7 }, { x: -3.5, y: 0, z: 10.7 }, { x: 2.2, y: 0, z: 13.1 }],
    pet: pet('Pebble', 'Rabbit', '#d7d2ca', 'Round glasses'),
    allowPetting: true,
    line: 'Pebble has learned how to wave. Sort of.',
  },
  {
    id: 'bot-june',
    name: 'June',
    color: '#8d7454',
    start: { x: -4.2, y: 0, z: 4.1 },
    waypoints: [{ x: -4.2, y: 0, z: 4.1 }, { x: -1.2, y: 0, z: 6.2 }, { x: 4.5, y: 0, z: 3.4 }],
    pet: pet('Cloud', 'Chubby', '#e8ded2', 'Soft scarf'),
    allowPetting: true,
    line: 'Cloud says hello to every new face in the plaza.',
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
