import { HEIGHT, WIDTH, type Animal, type Bone, type Point, type Stroke } from './doodle'
import { species } from './doodle-ecosystem'
import { doodleScenes } from './doodle-scenes'

const KEY = 'virtual-pet-doodles-v1'
const LEGACY_KEY = 'momo-studio-v2'
export const ANIMAL_LIMIT = 20
export const STROKE_LIMIT = 160
export const POINT_LIMIT = 900
export const NAME_LIMIT = 24

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object'
}

function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= limit
}

function isPoint(value: unknown): value is Point {
  return isRecord(value) && isCoordinate(value.x, WIDTH) && isCoordinate(value.y, HEIGHT)
}

function isStroke(value: unknown): value is Stroke {
  return isRecord(value) && typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) &&
    Array.isArray(value.points) && value.points.length > 0 && value.points.length <= POINT_LIMIT && value.points.every(isPoint)
}

function isBone(value: unknown): value is Bone {
  return isRecord(value) && isPoint(value.root) && isPoint(value.tip)
}

function isAnimal(value: unknown): value is Animal {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || value.id.length > 120 ||
      !Array.isArray(value.strokes) || !value.strokes.length || value.strokes.length > STROKE_LIMIT ||
      !value.strokes.every(isStroke) || !isRecord(value.rig)) return false
  if (value.name !== undefined && (typeof value.name !== 'string' || !value.name.trim() || value.name.length > NAME_LIMIT)) return false
  if (value.species !== undefined && !species.some(kind => kind === value.species)) return false
  if (value.eaten !== undefined && typeof value.eaten !== 'boolean') return false
  if (value.shared !== undefined && typeof value.shared !== 'boolean') return false
  if (value.worldZoneId !== undefined && (typeof value.worldZoneId !== 'string' || value.worldZoneId.length > 70)) return false
  if (value.publishedBy !== undefined && (typeof value.publishedBy !== 'string' || value.publishedBy.length > 120)) return false
  if (value.sceneId !== undefined && !doodleScenes.some(scene => scene.id === value.sceneId)) return false
  const { kind, headSide, spine, legs } = value.rig
  return (kind === 'walker' || kind === 'fish') &&
    (headSide === undefined || headSide === 'left' || headSide === 'right') &&
    Array.isArray(spine) && spine.length === 3 && spine.every(isPoint) &&
    Array.isArray(legs) && legs.length <= 8 && legs.every(isBone)
}

export function loadAnimals(): Animal[] {
  try {
    const saved = profileStorage().getItem(KEY)
    const legacy: unknown = saved === null ? JSON.parse(profileStorage().getItem(LEGACY_KEY) ?? 'null') : null
    const value: unknown = saved === null ? (isRecord(legacy) ? legacy.doodles : null) : JSON.parse(saved)
    if (!Array.isArray(value)) return []
    const unique = new Map<string, Animal>()
    for (const animal of value) {
      if (isAnimal(animal) && !unique.has(animal.id)) unique.set(animal.id, animal)
      if (unique.size === ANIMAL_LIMIT) break
    }
    return [...unique.values()]
  } catch {
    return []
  }
}

export function saveAnimal(animal: Animal, editing: boolean): Animal[] {
  const residents = loadAnimals()
  const index = residents.findIndex(item => item.id === animal.id)
  if (editing ? index < 0 : residents.length >= ANIMAL_LIMIT) throw new Error('Habitat changed')
  if (editing) residents[index] = animal
  else residents.push(animal)
  profileStorage().setItem(KEY, JSON.stringify(residents))
  return residents
}

export function setAnimalEaten(id: string, eaten: boolean): Animal[] {
  const residents = loadAnimals()
  const animal = residents.find(item => item.id === id)
  if (!animal) throw new Error('Animal is missing from the park')
  animal.eaten = eaten
  profileStorage().setItem(KEY, JSON.stringify(residents))
  return residents
}
import { profileStorage } from './profile-storage'
