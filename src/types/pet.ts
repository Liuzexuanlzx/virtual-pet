export type Species =
  | 'Rabbit' | 'Fox' | 'Bear' | 'Chubby' | 'Calico' | 'Boo' | 'Wisp' | 'Bunny' | 'Axolotl' | 'Bitsy'
  | 'MochiOrange' | 'MochiCalico' | 'MochiCocoa'
  | 'MochiCheeseMouse' | 'MochiSilverMouse' | 'MochiBerryMouse'
  | 'MochiSamoyed' | 'MochiCorgi' | 'MochiCocoaPup'
  | 'MochiLopBunny' | 'MochiSnowBunny' | 'MochiCreamBunny'

export const CUSTOMIZE_SPECIES: Species[] = [
  'MochiOrange', 'MochiCalico', 'MochiCocoa',
  'MochiCheeseMouse', 'MochiSilverMouse', 'MochiBerryMouse',
  'MochiSamoyed', 'MochiCorgi', 'MochiCocoaPup',
  'MochiLopBunny', 'MochiSnowBunny', 'MochiCreamBunny',
]
export type Accessory =
  | 'Knit hat'
  | 'Beret'
  | 'Straw hat'
  | 'Crown'
  | 'Sprout'
  | 'Flower crown'
  | 'Round glasses'
  | 'Heart glasses'
  | 'Star shades'
  | 'Cat-eye glasses'
  | 'Square glasses'
  | 'Bow'
  | 'Star clip'
  | 'None'

export type AccessorySlot = 'hats' | 'glasses' | 'clips'
export type AccessoryCategory = 'all' | AccessorySlot

export interface EquippedAccessory {
  type: Exclude<Accessory, 'None'>
  color?: string
  pos: AccessoryPos
}

export const ACCESSORY_LIST: Array<{ id: Exclude<Accessory, 'None'>; category: AccessorySlot }> = [
  { id: 'Knit hat', category: 'hats' },
  { id: 'Beret', category: 'hats' },
  { id: 'Straw hat', category: 'hats' },
  { id: 'Crown', category: 'hats' },
  { id: 'Sprout', category: 'hats' },
  { id: 'Flower crown', category: 'hats' },
  { id: 'Round glasses', category: 'glasses' },
  { id: 'Square glasses', category: 'glasses' },
  { id: 'Heart glasses', category: 'glasses' },
  { id: 'Star shades', category: 'glasses' },
  { id: 'Cat-eye glasses', category: 'glasses' },
  { id: 'Bow', category: 'clips' },
  { id: 'Star clip', category: 'clips' },
]

export function isGlassesAccessory(a: string): boolean {
  return a === 'Round glasses' || a === 'Heart glasses' || a === 'Star shades' || a === 'Cat-eye glasses' || a === 'Square glasses'
}

export function isHatAccessory(a: string): boolean {
  return a === 'Knit hat' || a === 'Beret' || a === 'Straw hat' || a === 'Crown' || a === 'Sprout' || a === 'Flower crown'
}

export function accessorySlotFor(a: Exclude<Accessory, 'None'>): AccessorySlot {
  if (isHatAccessory(a)) return 'hats'
  if (isGlassesAccessory(a)) return 'glasses'
  return 'clips'
}

export function getEquippedAccessories(custom: PetCustom): Partial<Record<AccessorySlot, EquippedAccessory>> {
  if (custom.accessories) return custom.accessories
  if (custom.accessory && custom.accessory !== 'None') {
    const slot = accessorySlotFor(custom.accessory)
    return {
      [slot]: {
        type: custom.accessory,
        color: custom.accessoryColor,
        pos: custom.accessoryPos ?? accessoryPositionFor(custom.species, custom.accessory),
      },
    }
  }
  return {}
}
export type Pronouns = 'they / them' | 'she / her' | 'he / him' | 'use name only'

export type PartId = 'head' | 'body' | 'belly' | 'ears' | 'muzzle' | 'tail' | 'cheeks' | 'pillow' | 'accent' | 'fish' | 'eyes'

export const PART_LABELS: Record<PartId, string> = {
  head: 'Head', body: 'Body', belly: 'Belly', ears: 'Ears', muzzle: 'Muzzle', tail: 'Tail', cheeks: 'Cheeks', pillow: 'Pillow',
  accent: 'Accents', fish: 'Fish', eyes: 'Teeth',
}

/** which dye slots each companion actually has (sculpted models have their own zones) */
export const SPECIES_PARTS: Record<Species, PartId[]> = {
  Fox: ['head', 'body', 'belly', 'ears', 'muzzle', 'tail', 'cheeks'],
  Bear: ['head', 'body', 'belly', 'ears', 'muzzle', 'tail', 'cheeks'],
  Rabbit: ['head', 'body', 'belly', 'ears', 'muzzle', 'tail', 'cheeks'],
  Chubby: ['body', 'pillow'],
  Calico: ['body', 'ears', 'fish'],
  Bunny: ['body', 'accent'],
  Boo: ['body'],
  Wisp: ['body'],
  Axolotl: ['body', 'accent'],
  Bitsy: ['body', 'eyes'],
  MochiOrange: ['body', 'tail'],
  MochiCalico: ['body', 'tail'],
  MochiCocoa: ['body', 'tail'],
  MochiCheeseMouse: ['body', 'ears', 'tail'],
  MochiSilverMouse: ['body', 'ears', 'tail'],
  MochiBerryMouse: ['body', 'ears', 'tail'],
  MochiSamoyed: ['body', 'ears', 'tail'],
  MochiCorgi: ['body', 'ears', 'tail'],
  MochiCocoaPup: ['body', 'ears', 'tail'],
  MochiLopBunny: ['body', 'ears', 'tail'],
  MochiSnowBunny: ['body', 'ears', 'tail'],
  MochiCreamBunny: ['body', 'ears', 'tail'],
}

export interface PartColor {
  mode: 'solid' | 'vertical' | 'horizontal'
  /** solid color, or gradient start (top / left) */
  c1: string
  /** gradient end (bottom / right) */
  c2: string
}

export interface AccessoryPos {
  /** -1..1, around the body */
  x: number
  /** 0..1, bottom..top */
  y: number
}

export interface PetCustom {
  name: string
  species: Species
  /** hex color, e.g. #d8cfc4 */
  color: string
  accessory: Accessory
  /** custom tint for the accessory; falls back to each accessory's signature color */
  accessoryColor?: string
  accessoryPos: AccessoryPos
  /** up to one equipped accessory per category slot (hats, glasses, clips) */
  accessories?: Partial<Record<AccessorySlot, EquippedAccessory>>
  /** 0.7 – 1.4 */
  size: number
  pronouns: Pronouns
  /** four personality axes, each 0..100 */
  traits: [number, number, number, number]
  /** per-part dye overrides; missing parts derive from `color` */
  parts?: Partial<Record<PartId, PartColor>>
}

export interface Memory {
  id: string
  when: string
  activity: string
  friend: string
  petName: string
  gain: number
  diary: boolean
  note: string
  scene?: string
  petProfile?: PetCustom
}

export type DecorType =
  | 'rug' | 'plant' | 'lamp' | 'bed' | 'shelf' | 'window' | 'poster' | 'ball' | 'bowl' | 'cushion'
  | 'sofa' | 'table' | 'desk' | 'fireplace' | 'clock' | 'mirror' | 'garland'
  | 'hangingPlant' | 'vase' | 'catTree' | 'recordPlayer' | 'aquarium' | 'plushie'

export type DecorCategory = 'all' | 'seating' | 'wall' | 'plants' | 'play'

export interface DecorItem {
  id: string
  type: DecorType
  /** percent of the room box */
  x: number
  y: number
  quarterTurns?: number
  rotation?: number
  wall?: 'back' | 'left'
}

export type OnboardingStep = 'fed' | 'enteredWorld' | 'discovered' | 'social'
export type RenderQuality = 'auto' | 'detail' | 'performance'
export type RoomTheme = 'cozy' | 'studio' | 'cottage'
export type UiTheme = 'ice-neo' | 'mochi-clay' | 'meadow-cream'

export const UI_THEMES: Array<{
  id: UiTheme
  label: string
  tagline: string
  badge: string
  swatches: [string, string, string]
}> = [
  {
    id: 'ice-neo',
    label: 'Ice Neo',
    tagline: 'Cool mist glass-bevel Neomorphism with crisp blue-violet gradients.',
    badge: 'Modern studio',
    swatches: ['#EEF2FA', '#5E8BFF', '#7D53FC'],
  },
  {
    id: 'mochi-clay',
    label: 'Mochi Clay',
    tagline: 'Plump peachy-cream Claymorphism matching soft squishy mochi companions.',
    badge: 'Soft & squishy',
    swatches: ['#FAF1EC', '#FF8E72', '#F472B6'],
  },
  {
    id: 'meadow-cream',
    label: 'Meadow Cream',
    tagline: 'Botanical sage and warm linen tones inspired by sunlit cottage grass.',
    badge: 'Botanical cozy',
    swatches: ['#F2F4EA', '#4F9D7A', '#78B87E'],
  },
]

export interface OnboardingState {
  fed: boolean
  enteredWorld: boolean
  discovered: boolean
  social: boolean
  completedAt: number | null
}

export type RetentionKeepsakeId = 'first-hello' | 'three-day-ribbon' | 'week-one-medal'

export const RETENTION_KEEPSAKES: Array<{ id: RetentionKeepsakeId; day: 1 | 3 | 7; label: string; detail: string }> = [
  { id: 'first-hello', day: 1, label: 'First hello', detail: 'A tiny beginning kept forever.' },
  { id: 'three-day-ribbon', day: 3, label: 'Three-visit ribbon', detail: 'You found your way back twice more.' },
  { id: 'week-one-medal', day: 7, label: 'Week-one medal', detail: 'Seven days of small hellos.' },
]

export interface RetentionState {
  firstVisitAt: number
  lastVisitAt: number
  visitDays: number
  milestones: {
    day1: boolean
    day3: boolean
    day7: boolean
  }
  keepsakes: RetentionKeepsakeId[]
}

export interface AppState {
  version: 4
  fullness: number
  energy: number
  sleeping: boolean
  lastFedAt: number
  lastSeenAt: number
  retention: RetentionState
  custom: PetCustom
  bonds: Record<string, number>
  welcomed: Record<string, boolean>
  memories: Memory[]
  room: DecorItem[]
  looks?: { name: string; value: PetCustom }[]
  layouts?: { name: string; value: DecorItem[] }[]
  roomTheme: RoomTheme
  roomWallColor: string
  roomFloorTone: number
  desktop: boolean
  quiet: boolean
  motion: boolean
  colorSafe: boolean
  onboarding: OnboardingState
  renderQuality: RenderQuality
  uiTheme?: UiTheme
}

export interface Friend {
  species: Species
  color: string
  accessory: Accessory
  mood: string
}

export const FRIENDS: Record<string, Friend> = {
  Luna: { species: 'Rabbit', color: '#e6e2dc', accessory: 'Bow', mood: 'A little shy' },
  Milo: { species: 'Bitsy', color: '#e8e4de', accessory: 'Star clip', mood: 'Ready to play' },
  Cleo: { species: 'Calico', color: '#f2d7d5', accessory: 'Knit hat', mood: 'Ready to play' },
}

/** signature base color per species, applied when switching companions */
export const SPECIES_DEFAULT_COLOR: Record<Species, string> = {
  Fox: '#ebab63',
  Bear: '#b08872',
  Rabbit: '#e6e2dc',
  Chubby: '#f5f2ec',
  Calico: '#ffffff',
  Boo: '#eceae6',
  Wisp: '#d2e7ce',
  Bunny: '#fdf1da',
  Axolotl: '#ff9ed4',
  Bitsy: '#e8e4de',
  MochiOrange: '#ffffff',
  MochiCalico: '#ffffff',
  MochiCocoa: '#ffffff',
  MochiCheeseMouse: '#ffffff',
  MochiSilverMouse: '#ffffff',
  MochiBerryMouse: '#ffffff',
  MochiSamoyed: '#ffffff',
  MochiCorgi: '#ffffff',
  MochiCocoaPup: '#ffffff',
  MochiLopBunny: '#ffffff',
  MochiSnowBunny: '#ffffff',
  MochiCreamBunny: '#ffffff',
}

const SPECIES_LABELS: Partial<Record<Species, string>> = {
  MochiOrange: 'Orange Mochi',
  MochiCalico: 'Calico Mochi',
  MochiCocoa: 'Cocoa Mochi',
  MochiCheeseMouse: 'Cheese Mouse',
  MochiSilverMouse: 'Silver Mouse',
  MochiBerryMouse: 'Berry Mouse',
  MochiSamoyed: 'Samoyed Pup',
  MochiCorgi: 'Caramel Pup',
  MochiCocoaPup: 'Mocha Pup',
  MochiLopBunny: 'Strawberry Lop',
  MochiSnowBunny: 'Snow Bunny',
  MochiCreamBunny: 'Caramel Bunny',
}

export function speciesLabel(species: Species): string {
  return SPECIES_LABELS[species] ?? species
}

export const DEFAULT_ACCESSORY_POS: Record<Exclude<Accessory, 'None'>, AccessoryPos> = {
  'Knit hat': { x: 0, y: 0.97 },
  Beret: { x: 0.06, y: 0.96 },
  'Straw hat': { x: 0, y: 0.96 },
  Crown: { x: 0, y: 0.97 },
  Sprout: { x: 0, y: 0.98 },
  'Flower crown': { x: 0, y: 0.92 },
  'Round glasses': { x: 0, y: 0.62 },
  'Heart glasses': { x: 0, y: 0.62 },
  'Star shades': { x: 0, y: 0.62 },
  'Cat-eye glasses': { x: 0, y: 0.62 },
  'Square glasses': { x: 0, y: 0.62 },
  Bow: { x: 0.78, y: 0.97 },
  'Star clip': { x: 0.6, y: 0.85 },
}

const MOCHI_SLOT_POS: Partial<Record<Species, { hat: AccessoryPos; glasses: AccessoryPos; bow: AccessoryPos; clip: AccessoryPos }>> = {
  MochiOrange: { hat: { x: 0, y: 0.90 }, glasses: { x: 0, y: 0.28 }, bow: { x: 0.56, y: 0.86 }, clip: { x: 0.48, y: 0.76 } },
  MochiCalico: { hat: { x: 0, y: 0.90 }, glasses: { x: 0, y: 0.28 }, bow: { x: 0.56, y: 0.86 }, clip: { x: 0.48, y: 0.76 } },
  MochiCocoa: { hat: { x: 0, y: 0.90 }, glasses: { x: 0, y: 0.28 }, bow: { x: 0.56, y: 0.86 }, clip: { x: 0.48, y: 0.76 } },
  MochiLopBunny: { hat: { x: 0, y: 0.94 }, glasses: { x: 0, y: 0.30 }, bow: { x: 0.56, y: 0.88 }, clip: { x: 0.48, y: 0.78 } },
  MochiSamoyed: { hat: { x: 0, y: 0.94 }, glasses: { x: 0, y: 0.30 }, bow: { x: 0.56, y: 0.88 }, clip: { x: 0.48, y: 0.78 } },
  MochiCocoaPup: { hat: { x: 0, y: 0.94 }, glasses: { x: 0, y: 0.30 }, bow: { x: 0.56, y: 0.88 }, clip: { x: 0.48, y: 0.78 } },
  MochiCheeseMouse: { hat: { x: 0, y: 0.82 }, glasses: { x: 0, y: 0.25 }, bow: { x: 0.54, y: 0.76 }, clip: { x: 0.46, y: 0.68 } },
  MochiSilverMouse: { hat: { x: 0, y: 0.82 }, glasses: { x: 0, y: 0.25 }, bow: { x: 0.54, y: 0.76 }, clip: { x: 0.46, y: 0.68 } },
  MochiBerryMouse: { hat: { x: 0, y: 0.82 }, glasses: { x: 0, y: 0.25 }, bow: { x: 0.54, y: 0.76 }, clip: { x: 0.46, y: 0.68 } },
  MochiCorgi: { hat: { x: 0, y: 0.80 }, glasses: { x: 0, y: 0.24 }, bow: { x: 0.52, y: 0.74 }, clip: { x: 0.46, y: 0.66 } },
  MochiSnowBunny: { hat: { x: 0, y: 0.70 }, glasses: { x: 0, y: 0.21 }, bow: { x: 0.44, y: 0.86 }, clip: { x: 0.42, y: 0.60 } },
  MochiCreamBunny: { hat: { x: 0, y: 0.70 }, glasses: { x: 0, y: 0.21 }, bow: { x: 0.44, y: 0.86 }, clip: { x: 0.42, y: 0.60 } },
}

export function accessoryPositionFor(species: Species, accessory: Exclude<Accessory, 'None'>): AccessoryPos {
  if (species === 'Bitsy' && accessory === 'Bow') return { x: 0.47, y: 0.64 }
  if (species === 'Bitsy' && accessory === 'Star clip') return { x: 0.47, y: 0.66 }
  const slot = MOCHI_SLOT_POS[species]
  if (slot) {
    if (isHatAccessory(accessory)) return accessory === 'Beret' ? { x: 0.08, y: slot.hat.y } : { ...slot.hat }
    if (isGlassesAccessory(accessory)) return { ...slot.glasses }
    if (accessory === 'Bow') return { ...slot.bow }
    return { ...slot.clip }
  }
  return DEFAULT_ACCESSORY_POS[accessory]
}

/** signature color per accessory (user can re-tint) */
export const ACCESSORY_DEFAULT_COLOR: Record<Exclude<Accessory, 'None'>, string> = {
  'Knit hat': '#57575e',
  Beret: '#c96f55',
  'Straw hat': '#e5c687',
  Crown: '#eab949',
  Sprout: '#74b559',
  'Flower crown': '#f3a4b8',
  'Round glasses': '#2e2e33',
  'Square glasses': '#d9483b',
  'Heart glasses': '#eb6b8b',
  'Star shades': '#e8a838',
  'Cat-eye glasses': '#5e4b6e',
  Bow: '#c96f4a',
  'Star clip': '#d9a94a',
}

export const TRAITS: Array<{ key: string; low: string; high: string; stops: string[]; accent: string }> = [
  { key: 'Energy', low: 'Calm', high: 'Energetic', stops: ['Very calm', 'Easygoing', 'Lively', 'Energetic'], accent: '#c96f4a' },
  { key: 'Sociability', low: 'Reserved', high: 'Friendly', stops: ['Reserved', 'Thoughtful', 'Friendly', 'Outgoing'], accent: '#7d9168' },
  { key: 'Curiosity', low: 'Familiar', high: 'Adventurous', stops: ['Familiar', 'Curious', 'Exploring', 'Adventurous'], accent: '#7a9bb5' },
  { key: 'Independence', low: 'Supported', high: 'Self-directed', stops: ['Supported', 'Together', 'Independent', 'Self-directed'], accent: '#d9a94a' },
]

export function traitLabel(axis: number, value: number): string {
  const idx = Math.min(3, Math.floor(value / 25))
  return TRAITS[axis].stops[idx]
}

export const PRESET_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Ink', hex: '#8d8d94' },
  { name: 'Fog', hex: '#c9ced2' },
  { name: 'Oat', hex: '#d8cfc4' },
  { name: 'Clay', hex: '#c98a6e' },
  { name: 'Rose', hex: '#d9a8a2' },
  { name: 'Sage', hex: '#a9b89b' },
  { name: 'Sky', hex: '#9db8c9' },
  { name: 'Butter', hex: '#e0c98f' },
]

export const FOODS: Array<{ type: 'fish' | 'apple' | 'biscuit'; name: string; gain: number }> = [
  { type: 'fish', name: 'Fresh fish', gain: 60 },
  { type: 'apple', name: 'Apple slices', gain: 20 },
  { type: 'biscuit', name: 'Oat biscuit', gain: 15 },
]

export const DECOR_CATALOG: Array<{ type: DecorType; name: string; category: Exclude<DecorCategory, 'all'> }> = [
  { type: 'rug', name: 'Rug', category: 'plants' },
  { type: 'plant', name: 'Plant', category: 'plants' },
  { type: 'lamp', name: 'Lamp', category: 'wall' },
  { type: 'bed', name: 'Pet bed', category: 'seating' },
  { type: 'shelf', name: 'Shelf', category: 'wall' },
  { type: 'window', name: 'Window', category: 'wall' },
  { type: 'poster', name: 'Poster', category: 'wall' },
  { type: 'ball', name: 'Ball', category: 'play' },
  { type: 'bowl', name: 'Bowl', category: 'play' },
  { type: 'cushion', name: 'Armchair', category: 'seating' },
  { type: 'sofa', name: 'Loveseat', category: 'seating' },
  { type: 'table', name: 'Tea table', category: 'seating' },
  { type: 'desk', name: 'Writing desk', category: 'seating' },
  { type: 'fireplace', name: 'Fireplace', category: 'wall' },
  { type: 'clock', name: 'Wall clock', category: 'wall' },
  { type: 'mirror', name: 'Arched mirror', category: 'wall' },
  { type: 'garland', name: 'Fairy lights', category: 'wall' },
  { type: 'hangingPlant', name: 'Hanging ivy', category: 'plants' },
  { type: 'vase', name: 'Flower stand', category: 'plants' },
  { type: 'catTree', name: 'Cat tree', category: 'play' },
  { type: 'recordPlayer', name: 'Vinyl player', category: 'play' },
  { type: 'aquarium', name: 'Fishbowl', category: 'play' },
  { type: 'plushie', name: 'Bear plushie', category: 'play' },
]

export const DEFAULT_ROOM: DecorItem[] = [
  { id: 'd-window', type: 'window', x: 49, y: 26 },
  { id: 'd-poster', type: 'poster', x: 27, y: 26 },
  { id: 'd-shelf', type: 'shelf', x: 71, y: 34 },
  { id: 'd-lamp', type: 'lamp', x: 24, y: 66 },
  { id: 'd-cushion', type: 'cushion', x: 76, y: 70 },
  { id: 'd-rug', type: 'rug', x: 50, y: 78 },
  { id: 'd-plant', type: 'plant', x: 84, y: 80 },
  { id: 'd-bed', type: 'bed', x: 30, y: 84 },
]
