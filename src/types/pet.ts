export type Species =
  | 'Rabbit' | 'Fox' | 'Bear' | 'Chubby' | 'Calico' | 'Boo' | 'Wisp' | 'Bunny' | 'Axolotl' | 'Bitsy' | 'Fish'
  | 'MochiOrange' | 'MochiCalico' | 'MochiCocoa'
  | 'MochiCheeseMouse' | 'MochiSilverMouse' | 'MochiBerryMouse'
  | 'MochiSamoyed' | 'MochiCorgi' | 'MochiCocoaPup'
  | 'MochiLopBunny' | 'MochiSnowBunny' | 'MochiCreamBunny'

export const CUSTOMIZE_SPECIES: Species[] = [
  'MochiOrange', 'MochiCalico', 'MochiCocoa',
  'MochiCheeseMouse', 'MochiSilverMouse', 'MochiBerryMouse',
  'MochiSamoyed', 'MochiCorgi', 'MochiCocoaPup',
  'MochiLopBunny', 'MochiSnowBunny', 'MochiCreamBunny',
  'Fish',
]
export type Accessory = 'Knit hat' | 'Bow' | 'Round glasses' | 'Soft scarf' | 'Red scarf' | 'Star clip' | 'None'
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
  Fish: ['body', 'tail'],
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

export type DecorType = 'rug' | 'plant' | 'lamp' | 'bed' | 'shelf' | 'window' | 'poster' | 'ball' | 'bowl' | 'cushion'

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
export const DEFAULT_UI_THEME: UiTheme = 'meadow-cream'

export const UI_THEMES: Array<{
  id: UiTheme
  label: string
  tagline: string
  badge: string
  swatches: [string, string, string]
}> = [
  {
    id: 'meadow-cream',
    label: 'Meadow Cream',
    tagline: 'Signature warm linen, sage and soft storybook lighting.',
    badge: 'Signature',
    swatches: ['#F2F4EA', '#4F9D7A', '#78B87E'],
  },
  {
    id: 'mochi-clay',
    label: 'Toy Box',
    tagline: 'Alternate lavender, peach and mint palette with molded edges.',
    badge: 'Alternate',
    swatches: ['#8054AE', '#F9DFD2', '#D7EDBF'],
  },
  {
    id: 'ice-neo',
    label: 'Ice Neo',
    tagline: 'Alternate cool-mist palette for high-contrast previews.',
    badge: 'Alternate',
    swatches: ['#EEF2FA', '#5E8BFF', '#7D53FC'],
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
  Fish: '#efa767',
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
  Bow: { x: 0.78, y: 0.97 },
  'Round glasses': { x: 0, y: 0.62 },
  'Soft scarf': { x: 0.35, y: 0.32 },
  'Red scarf': { x: 0, y: 0.34 },
  'Star clip': { x: 0.6, y: 0.85 },
}

const MOCHI_HEAD_ACCESSORY_POS: Partial<Record<Species, Record<Exclude<Accessory, 'None'>, AccessoryPos>>> = {
  MochiOrange: {
    'Knit hat': { x: 0, y: 0.90 }, Bow: { x: 0.56, y: 0.86 }, 'Star clip': { x: 0.48, y: 0.76 },
    'Round glasses': { x: 0, y: 0.28 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiCalico: {
    'Knit hat': { x: 0, y: 0.90 }, Bow: { x: 0.56, y: 0.86 }, 'Star clip': { x: 0.48, y: 0.76 },
    'Round glasses': { x: 0, y: 0.28 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiCocoa: {
    'Knit hat': { x: 0, y: 0.90 }, Bow: { x: 0.56, y: 0.86 }, 'Star clip': { x: 0.48, y: 0.76 },
    'Round glasses': { x: 0, y: 0.28 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiLopBunny: {
    'Knit hat': { x: 0, y: 0.94 }, Bow: { x: 0.56, y: 0.88 }, 'Star clip': { x: 0.48, y: 0.78 },
    'Round glasses': { x: 0, y: 0.30 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiSamoyed: {
    'Knit hat': { x: 0, y: 0.94 }, Bow: { x: 0.56, y: 0.88 }, 'Star clip': { x: 0.48, y: 0.78 },
    'Round glasses': { x: 0, y: 0.30 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiCocoaPup: {
    'Knit hat': { x: 0, y: 0.94 }, Bow: { x: 0.56, y: 0.88 }, 'Star clip': { x: 0.48, y: 0.78 },
    'Round glasses': { x: 0, y: 0.30 }, 'Soft scarf': { x: 0.16, y: 0.10 }, 'Red scarf': { x: 0, y: 0.10 },
  },
  MochiCheeseMouse: {
    'Knit hat': { x: 0, y: 0.82 }, Bow: { x: 0.54, y: 0.76 }, 'Star clip': { x: 0.46, y: 0.68 },
    'Round glasses': { x: 0, y: 0.25 }, 'Soft scarf': { x: 0.16, y: 0.09 }, 'Red scarf': { x: 0, y: 0.09 },
  },
  MochiSilverMouse: {
    'Knit hat': { x: 0, y: 0.82 }, Bow: { x: 0.54, y: 0.76 }, 'Star clip': { x: 0.46, y: 0.68 },
    'Round glasses': { x: 0, y: 0.25 }, 'Soft scarf': { x: 0.16, y: 0.09 }, 'Red scarf': { x: 0, y: 0.09 },
  },
  MochiBerryMouse: {
    'Knit hat': { x: 0, y: 0.82 }, Bow: { x: 0.54, y: 0.76 }, 'Star clip': { x: 0.46, y: 0.68 },
    'Round glasses': { x: 0, y: 0.25 }, 'Soft scarf': { x: 0.16, y: 0.09 }, 'Red scarf': { x: 0, y: 0.09 },
  },
  MochiCorgi: {
    'Knit hat': { x: 0, y: 0.80 }, Bow: { x: 0.52, y: 0.74 }, 'Star clip': { x: 0.46, y: 0.66 },
    'Round glasses': { x: 0, y: 0.24 }, 'Soft scarf': { x: 0.16, y: 0.09 }, 'Red scarf': { x: 0, y: 0.09 },
  },
  MochiSnowBunny: {
    'Knit hat': { x: 0, y: 0.70 }, Bow: { x: 0.44, y: 0.86 }, 'Star clip': { x: 0.42, y: 0.60 },
    'Round glasses': { x: 0, y: 0.21 }, 'Soft scarf': { x: 0.16, y: 0.08 }, 'Red scarf': { x: 0, y: 0.08 },
  },
  MochiCreamBunny: {
    'Knit hat': { x: 0, y: 0.70 }, Bow: { x: 0.44, y: 0.86 }, 'Star clip': { x: 0.42, y: 0.60 },
    'Round glasses': { x: 0, y: 0.21 }, 'Soft scarf': { x: 0.16, y: 0.08 }, 'Red scarf': { x: 0, y: 0.08 },
  },
}

export function accessoryPositionFor(species: Species, accessory: Exclude<Accessory, 'None'>): AccessoryPos {
  if (species === 'Bitsy' && accessory === 'Bow') return { x: 0.47, y: 0.64 }
  if (species === 'Bitsy' && accessory === 'Star clip') return { x: 0.47, y: 0.66 }
  return MOCHI_HEAD_ACCESSORY_POS[species]?.[accessory] ?? DEFAULT_ACCESSORY_POS[accessory]
}

/** signature color per accessory (user can re-tint) */
export const ACCESSORY_DEFAULT_COLOR: Record<Exclude<Accessory, 'None'>, string> = {
  'Knit hat': '#57575e',
  Bow: '#c96f4a',
  'Round glasses': '#2e2e33',
  'Soft scarf': '#7d9168',
  'Red scarf': '#d4604e',
  'Star clip': '#d9a94a',
}

export const TRAITS: Array<{ key: string; low: string; high: string; stops: string[]; accent: string }> = [
  { key: 'Energy', low: 'Calm', high: 'Energetic', stops: ['Very calm', 'Soft-spoken', 'Easygoing', 'Balanced', 'Upbeat', 'Lively', 'Energetic'], accent: '#c96f4a' },
  { key: 'Sociability', low: 'Reserved', high: 'Friendly', stops: ['Very reserved', 'Shy', 'Quietly friendly', 'Approachable', 'Affectionate', 'Outgoing', 'Very expressive'], accent: '#7d9168' },
  { key: 'Curiosity', low: 'Familiar', high: 'Adventurous', stops: ['Routine-loving', 'Cautious', 'Observant', 'Curious', 'Inquisitive', 'Exploratory', 'Adventurous'], accent: '#7a9bb5' },
  { key: 'Independence', low: 'Supported', high: 'Self-directed', stops: ['Seeks reassurance', 'Companion-seeking', 'Together', 'Balanced', 'Self-reliant', 'Independent', 'Self-directed'], accent: '#d9a94a' },
]

export function traitBand(value: number): number {
  const boundaries = [11, 26, 41, 60, 75, 90]
  const index = boundaries.findIndex(boundary => value < boundary)
  return index === -1 ? boundaries.length : index
}

export function traitLabel(axis: number, value: number): string {
  return TRAITS[axis].stops[traitBand(value)]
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

export const DECOR_CATALOG: Array<{ type: DecorType; name: string }> = [
  { type: 'rug', name: 'Rug' },
  { type: 'plant', name: 'Plant' },
  { type: 'lamp', name: 'Lamp' },
  { type: 'bed', name: 'Pet bed' },
  { type: 'shelf', name: 'Shelf' },
  { type: 'window', name: 'Window' },
  { type: 'poster', name: 'Poster' },
  { type: 'ball', name: 'Ball' },
  { type: 'bowl', name: 'Bowl' },
  { type: 'cushion', name: 'Cushion' },
]

export const DEFAULT_ROOM: DecorItem[] = [
  { id: 'd-rug', type: 'rug', x: 50, y: 82 },
  { id: 'd-plant', type: 'plant', x: 12, y: 62 },
  { id: 'd-window', type: 'window', x: 80, y: 26 },
  { id: 'd-bed', type: 'bed', x: 84, y: 76 },
]
