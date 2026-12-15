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
export type HeadwearAccessory =
  | 'Beret'
  | 'Knit hat'
  | 'Straw hat'
  | 'Chef hat'
  | 'Wizard hat'
  | 'Crown'
  | 'Flower crown'
  | 'Halo'
  | 'Sprout'
  | 'Bow'
  | 'Star clip'
  | 'Daisy clip'
  | 'Cherry clip'
  | 'Pearl headband'

export type Accessory = HeadwearAccessory | 'None'
export type HeadwearCategory = 'hat' | 'crown' | 'clip'

export const HEADWEAR_CATALOG: Array<{
  id: HeadwearAccessory
  label: string
  category: HeadwearCategory
  slot: 'top' | 'clip'
  defaultColor: string
}> = [
  { id: 'Beret', label: 'French Beret', category: 'hat', slot: 'top', defaultColor: '#c67c72' },
  { id: 'Knit hat', label: 'Knit Beanie', category: 'hat', slot: 'top', defaultColor: '#7d9168' },
  { id: 'Straw hat', label: 'Straw Sunhat', category: 'hat', slot: 'top', defaultColor: '#e5c98e' },
  { id: 'Chef hat', label: 'Chef Toque', category: 'hat', slot: 'top', defaultColor: '#faf6ee' },
  { id: 'Wizard hat', label: 'Star Wizard Hat', category: 'hat', slot: 'top', defaultColor: '#6d5e8a' },
  { id: 'Crown', label: 'Mini Gold Crown', category: 'crown', slot: 'top', defaultColor: '#e8bd5a' },
  { id: 'Flower crown', label: 'Wildflower Crown', category: 'crown', slot: 'top', defaultColor: '#f2a8b4' },
  { id: 'Halo', label: 'Angel Halo', category: 'crown', slot: 'top', defaultColor: '#ffe082' },
  { id: 'Sprout', label: 'Tiny Sprout', category: 'crown', slot: 'top', defaultColor: '#79a85d' },
  { id: 'Bow', label: 'Satin Bow', category: 'clip', slot: 'clip', defaultColor: '#c96f4a' },
  { id: 'Star clip', label: 'Star Hairpin', category: 'clip', slot: 'clip', defaultColor: '#e5ba56' },
  { id: 'Daisy clip', label: 'Daisy Hairpin', category: 'clip', slot: 'clip', defaultColor: '#f6c4cf' },
  { id: 'Cherry clip', label: 'Cherry Hairpin', category: 'clip', slot: 'clip', defaultColor: '#d9535c' },
  { id: 'Pearl headband', label: 'Pearl Headband', category: 'clip', slot: 'top', defaultColor: '#f7efe2' },
]

export const ALL_HEADWEAR: HeadwearAccessory[] = HEADWEAR_CATALOG.map(item => item.id)

export function isHeadwearAccessory(value: unknown): value is HeadwearAccessory {
  return typeof value === 'string' && HEADWEAR_CATALOG.some(item => item.id === value)
}

export function normalizeLegacyAccessory(value: unknown): Accessory {
  if (value === 'None') return 'None'
  if (isHeadwearAccessory(value)) return value
  if (value === 'Soft scarf') return 'Beret'
  if (value === 'Red scarf') return 'Flower crown'
  if (value === 'Round glasses') return 'Daisy clip'
  if (value === 'Bell collar') return 'Star clip'
  return 'None'
}

export function headwearLabel(accessory: Accessory): string {
  if (accessory === 'None') return 'None'
  return HEADWEAR_CATALOG.find(item => item.id === accessory)?.label ?? accessory
}

export const UPRIGHT_CROWN_HEADWEAR = new Set<HeadwearAccessory>([
  'Beret',
  'Knit hat',
  'Straw hat',
  'Chef hat',
  'Wizard hat',
  'Crown',
  'Flower crown',
  'Halo',
  'Sprout',
  'Pearl headband',
])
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

export type WornItem = { accessory: Exclude<Accessory, 'None'>; accessoryColor?: string; accessoryPos: AccessoryPos }
export function accessorySlot(a: Accessory): 'top' | 'clip' {
  const entry = HEADWEAR_CATALOG.find(item => item.id === a)
  return entry?.slot ?? 'top'
}

// Keep the selected item in the legacy fields for older clients.
export function wornItems(pet: PetCustom): WornItem[] {
  if (pet.accessory === 'None') return []
  return [{ accessory: pet.accessory, accessoryPos: pet.accessoryPos, accessoryColor: pet.accessoryColor }, ...pet.extraAccessories ?? []]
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
  extraAccessories?: WornItem[]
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
export type RoomTheme = 'dollhouse' | 'illustrated' | 'cozy' | 'studio' | 'cottage'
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
    label: 'Oat Cream',
    tagline: 'Signature warm linen, sage and soft storybook lighting.',
    badge: 'Signature',
    swatches: ['#fbf6ec', '#ceb291', '#674f40'],
  },
  {
    id: 'mochi-clay',
    label: 'Dusty Rose',
    tagline: 'Alternate lavender, peach and mint palette with molded edges.',
    badge: 'Alternate',
    swatches: ['#ae7672', '#f9dfd2', '#e9d2bb'],
  },
  {
    id: 'ice-neo',
    label: 'Mist Blue',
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
  Fish: 'Goldfish',
}

export function speciesLabel(species: Species): string {
  return SPECIES_LABELS[species] ?? species
}

export const DEFAULT_ACCESSORY_POS: Record<Exclude<Accessory, 'None'>, AccessoryPos> = {
  Beret: { x: 0.14, y: 0.90 },
  'Knit hat': { x: 0, y: 0.90 },
  'Straw hat': { x: 0, y: 0.90 },
  'Chef hat': { x: 0, y: 0.90 },
  'Wizard hat': { x: 0, y: 0.90 },
  Crown: { x: 0, y: 0.90 },
  'Flower crown': { x: 0, y: 0.88 },
  Halo: { x: 0, y: 0.94 },
  Sprout: { x: 0, y: 0.90 },
  'Pearl headband': { x: 0, y: 0.88 },
  Bow: { x: 0.46, y: 0.82 },
  'Star clip': { x: 0.44, y: 0.76 },
  'Daisy clip': { x: -0.44, y: 0.78 },
  'Cherry clip': { x: 0.42, y: 0.78 },
}

const MOCHI_CROWN_Y: Partial<Record<Species, { topY: number; clipX: number; clipY: number }>> = {
  MochiOrange: { topY: 0.86, clipX: 0.48, clipY: 0.78 },
  MochiCalico: { topY: 0.86, clipX: 0.48, clipY: 0.78 },
  MochiCocoa: { topY: 0.86, clipX: 0.48, clipY: 0.78 },
  MochiLopBunny: { topY: 0.90, clipX: 0.48, clipY: 0.80 },
  MochiSamoyed: { topY: 0.90, clipX: 0.48, clipY: 0.80 },
  MochiCocoaPup: { topY: 0.90, clipX: 0.48, clipY: 0.80 },
  MochiCheeseMouse: { topY: 0.80, clipX: 0.46, clipY: 0.72 },
  MochiSilverMouse: { topY: 0.80, clipX: 0.46, clipY: 0.72 },
  MochiBerryMouse: { topY: 0.80, clipX: 0.46, clipY: 0.72 },
  MochiCorgi: { topY: 0.78, clipX: 0.46, clipY: 0.70 },
  MochiSnowBunny: { topY: 0.68, clipX: 0.62, clipY: 0.50 },
  MochiCreamBunny: { topY: 0.68, clipX: 0.62, clipY: 0.50 },
}

export function accessoryPositionFor(species: Species, accessory: Exclude<Accessory, 'None'>): AccessoryPos {
  if (species === 'Bitsy' && accessory === 'Bow') return { x: 0.47, y: 0.64 }
  if (species === 'Bitsy' && accessory === 'Star clip') return { x: 0.47, y: 0.66 }
  const mochi = MOCHI_CROWN_Y[species]
  if (mochi) {
    if (accessory === 'Daisy clip') return { x: -mochi.clipX, y: mochi.clipY }
    if (accessory === 'Bow' || accessory === 'Star clip' || accessory === 'Cherry clip') {
      return { x: mochi.clipX, y: mochi.clipY }
    }
    if (accessory === 'Beret') return { x: 0.14, y: mochi.topY }
    if (accessory === 'Halo') return { x: 0, y: Math.min(0.96, mochi.topY + 0.04) }
    return { x: 0, y: mochi.topY }
  }
  return DEFAULT_ACCESSORY_POS[accessory]
}

/** signature color per accessory (user can re-tint) */
export const ACCESSORY_DEFAULT_COLOR: Record<Exclude<Accessory, 'None'>, string> = Object.fromEntries(
  HEADWEAR_CATALOG.map(item => [item.id, item.defaultColor]),
) as Record<Exclude<Accessory, 'None'>, string>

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
  { type: 'fish', name: 'Fresh Fish', gain: 60 },
  { type: 'apple', name: 'Apple Slices', gain: 20 },
  { type: 'biscuit', name: 'Oat Biscuit', gain: 15 },
]

export const DECOR_CATALOG: Array<{ type: DecorType; name: string }> = [
  { type: 'rug', name: 'Woven Rug' },
  { type: 'plant', name: 'Plant' },
  { type: 'lamp', name: 'Floor Lamp' },
  { type: 'bed', name: 'Pet Bed' },
  { type: 'shelf', name: 'Shelf' },
  { type: 'window', name: 'Window' },
  { type: 'poster', name: 'Frame' },
  { type: 'ball', name: 'Yarn Ball' },
  { type: 'bowl', name: 'Bowl' },
  { type: 'cushion', name: 'Cushion' },
]

export const DEFAULT_ROOM: DecorItem[] = [
  { id: 'd-rug', type: 'rug', x: 50, y: 82 },
  { id: 'd-plant', type: 'plant', x: 12, y: 62 },
  { id: 'd-window', type: 'window', x: 80, y: 26 },
  { id: 'd-bed', type: 'bed', x: 84, y: 76 },
]
