import { distance, type Animal, type Point, type Rig } from './doodle'

export const species = ['fish', 'duck', 'cat', 'sheep', 'rabbit', 'fox', 'wolf', 'other'] as const
export type Species = typeof species[number]
export const speciesLabel: Record<Species, string> = {
  fish: 'Fish', duck: 'Duck', cat: 'Cat', sheep: 'Sheep', rabbit: 'Rabbit', fox: 'Fox', wolf: 'Wolf', other: 'Other land animal',
}

export const parkPond = { x: 659, y: 407, width: 177, height: 93 }
const pondDistance = ({ x, y }: Point) => Math.hypot((x - parkPond.x) / parkPond.width, (y - parkPond.y) / parkPond.height)
export const inParkPond = (point: Point) => pondDistance(point) <= 1
export const animalSpecies = (animal: Animal): Species => animal.species ?? (animal.rig.kind === 'fish' ? 'fish' : 'other')
export const suggestedSpecies = (rig: Rig): Species =>
  rig.kind === 'fish' ? 'fish' : rig.legs.length === 2 ? 'duck' : 'other'

const prey: Partial<Record<Species, readonly Species[]>> = {
  duck: ['fish'],
  fox: ['duck', 'rabbit'],
  wolf: ['sheep', 'rabbit'],
}
const grazes = (kind: Species) => kind === 'sheep' || kind === 'rabbit'
export const meadowGrass = [
  { x: 201, y: 363 }, { x: 295, y: 413 }, { x: 411, y: 465 },
  { x: 348, y: 334 }, { x: 149, y: 460 }, { x: 451, y: 375 },
]

type Resident = { id: string; kind: Species; position: Point; facing: number; hungryAt: number; grazedUntil: number; phase: number }
export type ParkMeal = { eater: string; prey?: string }
export type Ecosystem = { residents: Map<string, Resident>; growingUntil: number[] }
export const createEcosystem = (): Ecosystem => ({ residents: new Map(), growingUntil: meadowGrass.map(() => 0) })

export function syncEcosystem(world: Ecosystem, animals: Animal[], time: number) {
  const active = new Set(animals.filter(animal => !animal.eaten).map(animal => animal.id))
  for (const id of world.residents.keys()) if (!active.has(id)) world.residents.delete(id)
  animals.forEach((animal, index) => {
    if (animal.eaten) return
    const kind = animalSpecies(animal)
    if (world.residents.get(animal.id)?.kind === kind) return
    const phase = index * 2.39996
    const position = kind === 'fish' ? { x: 659 + Math.cos(phase) * 85, y: 407 + Math.sin(phase) * 37 }
      : kind === 'duck' ? { x: 455 + index % 3 * 19, y: 400 + index % 4 * 17 }
      : { x: 195 + index % 5 * 52, y: 342 + index % 4 * 30 }
    world.residents.set(animal.id, { id: animal.id, kind, position, facing: Math.cos(phase), hungryAt: time + 5 + index % 4, grazedUntil: 0, phase })
  })
}

function roam(animal: Resident, time: number): Point {
  const phase = time * 0.31 + animal.phase
  if (animal.kind === 'fish') return { x: 659 + Math.sin(phase) * 119, y: 407 + Math.cos(phase * 1.3) * 49 }
  if (animal.kind === 'duck') return { x: 575 + Math.sin(phase) * 135, y: 404 + Math.cos(phase * 1.3) * 54 }
  return { x: 315 + Math.sin(phase) * 158, y: 403 + Math.cos(phase * 1.3) * 62 }
}

export function stepEcosystem(world: Ecosystem, time: number, dt: number, onMeal: (meal: ParkMeal) => boolean) {
  for (const animal of world.residents.values()) {
    if (time < animal.grazedUntil) continue
    const allowed = prey[animal.kind]
    const hungry = time >= animal.hungryAt
    let target = roam(animal, time)
    let victim: Resident | undefined
    let grassIndex = -1
    let closest = Infinity
    if (hungry && allowed) {
      for (const other of world.residents.values()) {
        if (!allowed.includes(other.kind)) continue
        if (animal.kind !== 'duck' && (inParkPond(other.position) || other.position.x > 473)) continue
        const gap = distance(animal.position, other.position)
        if (gap < closest) { victim = other; closest = gap }
      }
      if (victim) target = victim.position
    }
    if (hungry && grazes(animal.kind)) {
      meadowGrass.forEach((point, index) => {
        if (time < world.growingUntil[index]) return
        const gap = distance(animal.position, point)
        if (gap < closest) { grassIndex = index; closest = gap; target = point }
      })
    }
    if (closest < (victim ? 26 : 9)) {
      if (onMeal({ eater: animal.id, prey: victim?.id })) {
        if (victim) world.residents.delete(victim.id)
        if (grassIndex >= 0) world.growingUntil[grassIndex] = time + 12
        animal.grazedUntil = time + 1.35
        animal.hungryAt = time + 18
      } else {
        animal.hungryAt = time + 5
      }
      continue
    }
    const dx = target.x - animal.position.x
    const dy = target.y - animal.position.y
    const travel = Math.min(1, dt * (victim ? 83 : grassIndex >= 0 ? 54 : 47) / Math.max(1, Math.hypot(dx, dy)))
    if (Math.abs(dx) > 2) animal.facing = dx
    animal.position = { x: animal.position.x + dx * travel, y: animal.position.y + dy * travel }
  }
}
