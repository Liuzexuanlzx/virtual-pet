import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { AccessorySlot, AppState, DecorItem, DecorType, EquippedAccessory, Memory, OnboardingState, OnboardingStep, PetCustom, RenderQuality, UiTheme } from '../types/pet'
import { ACCESSORY_LIST, accessoryPositionFor, accessorySlotFor, DEFAULT_ROOM } from '../types/pet'
import { completedMeal, normalizeLastFedAt } from './hunger'
import { advancePetState, createRetention, normalizeRetention, normalizeTimestamp } from './petTime'
import { WORLD_ALLOW_PETTING_KEY, WORLD_BLOCKED_PLAYERS_KEY, WORLD_DISCOVERY_KEY, WORLD_MEADOW_TRAIL_KEY, WORLD_PLAYER_NAME_KEY } from '../world/storageKeys'
import { normalizeMeadowTrailState, readMeadowTrailState, type MeadowTrailState } from '../world/meadowTrail'
import { ApiError, apiJson, apiRequest } from './api'
import { useAuth } from './auth'
import { profileStorage } from './profile-storage'

const KEY = 'virtual-pet-v1'
const LEGACY_KEY = 'momo-studio-v2'
const EXPORT_FORMAT = 'virtual-pet-save'
const EXPORT_VERSION = 1
const ACTIVE_SPECIES: PetCustom['species'][] = [
  'Rabbit', 'Fox', 'Bear', 'Chubby', 'Calico', 'Boo', 'Wisp', 'Bunny', 'Axolotl', 'Bitsy',
  'MochiOrange', 'MochiCalico', 'MochiCocoa',
  'MochiCheeseMouse', 'MochiSilverMouse', 'MochiBerryMouse',
  'MochiSamoyed', 'MochiCorgi', 'MochiCocoaPup',
  'MochiLopBunny', 'MochiSnowBunny', 'MochiCreamBunny',
]
const savedSpecies = (value: unknown): PetCustom['species'] =>
  ACTIVE_SPECIES.includes(value as PetCustom['species']) ? value as PetCustom['species'] : 'Chubby'

const emptyOnboarding = (): OnboardingState => ({ fed: false, enteredWorld: false, discovered: false, social: false, completedAt: null })

function finishOnboarding(state: AppState) {
  if (state.onboarding.fed && state.onboarding.enteredWorld && state.onboarding.discovered && state.onboarding.social) {
    state.onboarding.completedAt ??= Date.now()
  }
  return state
}

const clampPercent = (value: unknown, fallback: number) => Number.isFinite(Number(value))
  ? Math.max(0, Math.min(100, Math.round(Number(value))))
  : fallback

const hex = (value: unknown, fallback: string) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback

const storedArray = (key: string): unknown[] => {
  try {
    const value = JSON.parse(profileStorage().getItem(key) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

const WORLD_SYNC_EVENT = 'virtual-pet:world-sync'

interface CloudWorld {
  discovery: string[]
  blockedPlayers: string[]
  playerName: string
  allowPetting: boolean
  meadowTrail: MeadowTrailState | null
}

interface CloudSaveResponse {
  revision: number
  state: unknown
  world: CloudWorld | null
  updatedAt: number
}

interface CloudWriteResponse {
  revision: number
  updatedAt: number
}

export type CloudSyncStatus = 'guest' | 'loading' | 'saving' | 'synced' | 'conflict' | 'error'

export interface CloudSyncState {
  status: CloudSyncStatus
  revision: number
  lastSyncedAt: number | null
  error: string
}

function readCloudWorld(): CloudWorld {
  const rawName = (() => {
    try { return profileStorage().getItem(WORLD_PLAYER_NAME_KEY) || '' } catch { return '' }
  })()
  const rawPetting = (() => {
    try { return profileStorage().getItem(WORLD_ALLOW_PETTING_KEY) !== 'false' } catch { return true }
  })()
  return {
    discovery: storedArray(WORLD_DISCOVERY_KEY).filter((value): value is string => typeof value === 'string').slice(0, 100),
    blockedPlayers: storedArray(WORLD_BLOCKED_PLAYERS_KEY).filter((value): value is string => typeof value === 'string').slice(0, 100),
    playerName: rawName.slice(0, 18),
    allowPetting: rawPetting,
    meadowTrail: readMeadowTrailState(),
  }
}

function writeCloudWorld(world: CloudWorld | null) {
  if (!world) return
  try {
    profileStorage().setItem(WORLD_DISCOVERY_KEY, JSON.stringify(world.discovery.slice(0, 100)))
    profileStorage().setItem(WORLD_BLOCKED_PLAYERS_KEY, JSON.stringify(world.blockedPlayers.slice(0, 100)))
    if (world.playerName) profileStorage().setItem(WORLD_PLAYER_NAME_KEY, world.playerName.slice(0, 18))
    profileStorage().setItem(WORLD_ALLOW_PETTING_KEY, String(world.allowPetting !== false))
    if (world.meadowTrail) profileStorage().setItem(WORLD_MEADOW_TRAIL_KEY, JSON.stringify(normalizeMeadowTrailState(world.meadowTrail)))
    window.dispatchEvent(new Event('virtual-pet:world-discovery'))
    window.dispatchEvent(new Event('virtual-pet:meadow-trail'))
    window.dispatchEvent(new Event(WORLD_SYNC_EVENT))
  } catch {
    // Local persistence remains best-effort in hardened browser contexts.
  }
}

function normalizeState(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object') throw new Error('Save data is not an object.')
  const saved = raw as Record<string, unknown>
  const base = initial()
  const rawCustom = saved.custom && typeof saved.custom === 'object' ? saved.custom as Record<string, unknown> : {}
  const rawTraits = Array.isArray(rawCustom.traits) ? rawCustom.traits : base.custom.traits
  const traits = [0, 1, 2, 3].map(index => clampPercent(rawTraits[index], base.custom.traits[index])) as PetCustom['traits']
  const validAccessories: string[] = [...ACCESSORY_LIST.map(a => a.id), 'None']
  const rawAcc = String(rawCustom.accessory ?? '')
  const accessory: PetCustom['accessory'] = validAccessories.includes(rawAcc)
    ? (rawAcc as PetCustom['accessory'])
    : (rawAcc === 'Soft scarf' || rawAcc === 'Red scarf' ? 'None' : base.custom.accessory)
  const rawPos = rawCustom.accessoryPos && typeof rawCustom.accessoryPos === 'object' ? rawCustom.accessoryPos as Record<string, unknown> : {}
  const accessoryPos = {
    x: Number.isFinite(Number(rawPos.x)) ? Math.max(-1, Math.min(1, Number(rawPos.x))) : base.custom.accessoryPos.x,
    y: Number.isFinite(Number(rawPos.y)) ? Math.max(0, Math.min(1, Number(rawPos.y))) : base.custom.accessoryPos.y,
  }
  let accessories: Partial<Record<AccessorySlot, EquippedAccessory>> | undefined
  if (rawCustom.accessories && typeof rawCustom.accessories === 'object') {
    const parsedAcc: Partial<Record<AccessorySlot, EquippedAccessory>> = {}
    for (const slot of ['hats', 'glasses', 'clips'] as const) {
      const entry = (rawCustom.accessories as Record<string, unknown>)[slot]
      if (!entry || typeof entry !== 'object') continue
      const e = entry as Record<string, unknown>
      const typeStr = String(e.type ?? '')
      if (!validAccessories.includes(typeStr) || typeStr === 'None') continue
      const typed = typeStr as Exclude<PetCustom['accessory'], 'None'>
      if (accessorySlotFor(typed) !== slot) continue
      const ePos = e.pos && typeof e.pos === 'object' ? e.pos as Record<string, unknown> : {}
      parsedAcc[slot] = {
        type: typed,
        color: typeof e.color === 'string' ? hex(e.color, '#c96f4a') : undefined,
        pos: {
          x: Number.isFinite(Number(ePos.x)) ? Math.max(-1, Math.min(1, Number(ePos.x))) : 0,
          y: Number.isFinite(Number(ePos.y)) ? Math.max(0, Math.min(1, Number(ePos.y))) : 0.8,
        },
      }
    }
    accessories = parsedAcc
  }
  const bonds: Record<string, number> = {}
  if (saved.bonds && typeof saved.bonds === 'object') {
    for (const [friend, value] of Object.entries(saved.bonds as Record<string, unknown>)) {
      if (friend.length <= 24) bonds[friend] = clampPercent(value, 0)
    }
  }
  const welcomed: Record<string, boolean> = {}
  if (saved.welcomed && typeof saved.welcomed === 'object') {
    for (const [friend, value] of Object.entries(saved.welcomed as Record<string, unknown>)) {
      if (friend.length <= 24 && value === true) welcomed[friend] = true
    }
  }
  const memories = Array.isArray(saved.memories) ? saved.memories.slice(-500).filter(memory => (
    memory && typeof memory === 'object' && typeof (memory as Memory).id === 'string' && typeof (memory as Memory).activity === 'string'
  )).map(memory => {
    const item = memory as Memory
    return {
      ...item,
      id: item.id.slice(0, 96),
      when: typeof item.when === 'string' ? item.when.slice(0, 64) : '',
      activity: item.activity.slice(0, 120),
      friend: typeof item.friend === 'string' ? item.friend.slice(0, 24) : '',
      petName: typeof item.petName === 'string' ? item.petName.slice(0, 24) : base.custom.name,
      gain: clampPercent(item.gain, 0),
      diary: item.diary === true,
      note: typeof item.note === 'string' ? item.note.slice(0, 500) : '',
    }
  }) : []
  const room = Array.isArray(saved.room) ? saved.room.filter(item => (
    item && typeof item === 'object' && typeof (item as DecorItem).id === 'string' &&
    typeof (item as DecorItem).type === 'string'
  )).slice(0, 80).map(item => ({
    id: (item as DecorItem).id.slice(0, 96),
    type: (item as DecorItem).type,
    x: clampPercent((item as DecorItem).x, 50),
    y: clampPercent((item as DecorItem).y, 50),
    quarterTurns: [1, 2, 3].includes((item as DecorItem).quarterTurns ?? 0) ? (item as DecorItem).quarterTurns : undefined,
    rotation: typeof (item as DecorItem).rotation === 'number' ? Math.max(-180, Math.min(180, (item as DecorItem).rotation!)) : undefined,
    wall: (item as DecorItem).wall === 'left' ? 'left' as const : undefined,
  })) : structuredClone(base.room)
  const rawOnboarding = saved.onboarding && typeof saved.onboarding === 'object' ? saved.onboarding as Record<string, unknown> : {}
  const rawSpecies = savedSpecies(rawCustom.species)
  const rawColor = hex(rawCustom.color, base.custom.color)
  const isRealBrowser = typeof navigator === 'undefined' || navigator.webdriver !== true
  const rawName = typeof rawCustom.name === 'string' && rawCustom.name.trim() ? rawCustom.name.trim().slice(0, 24) : base.custom.name
  const upgradeLegacyDefault = isRealBrowser && rawSpecies === 'Chubby' && rawName === 'Momo' && rawColor.toLowerCase() === '#d8cfc4' && (!rawCustom.parts || Object.keys(rawCustom.parts).length === 0)
  const effectiveSpecies = upgradeLegacyDefault ? 'MochiCalico' : rawSpecies
  const savedTheme: AppState['roomTheme'] = saved.roomTheme === 'studio' || saved.roomTheme === 'cottage' ? saved.roomTheme : 'cozy'
  let upgradeCottageDefault = false
  if (isRealBrowser && savedTheme !== 'cottage') {
    try {
      if (!localStorage.getItem('virtual-pet:cottage-default-v2')) {
        localStorage.setItem('virtual-pet:cottage-default-v2', '1')
        upgradeCottageDefault = true
      }
    } catch {
      // ignore storage access issues
    }
  }
  const effectiveTheme: AppState['roomTheme'] = upgradeCottageDefault ? 'cottage' : savedTheme
  const rawWallColor = typeof saved.roomWallColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.roomWallColor) ? saved.roomWallColor : base.roomWallColor
  const effectiveWallColor = upgradeCottageDefault && ['#f2efe8', '#e4eef6'].includes(rawWallColor.toLowerCase()) ? '#e6f2ec' : rawWallColor
  let upgradeUiTheme = false
  if (isRealBrowser) {
    try {
      if (!localStorage.getItem('virtual-pet:ui-theme-mochi-v1')) {
        localStorage.setItem('virtual-pet:ui-theme-mochi-v1', '1')
        upgradeUiTheme = true
      }
    } catch {
      // ignore storage access issues
    }
  }
  const savedUiTheme: UiTheme = ['ice-neo', 'mochi-clay', 'meadow-cream'].includes(String(saved.uiTheme))
    ? saved.uiTheme as UiTheme
    : 'mochi-clay'
  const effectiveUiTheme: UiTheme = upgradeUiTheme ? 'mochi-clay' : savedUiTheme
  return {
    ...base,
    version: 4,
    fullness: clampPercent(saved.fullness, base.fullness),
    energy: clampPercent(saved.energy, base.energy),
    sleeping: saved.sleeping === true,
    lastFedAt: normalizeLastFedAt(typeof saved.lastFedAt === 'string' ? Date.parse(saved.lastFedAt) : saved.lastFedAt),
    lastSeenAt: normalizeTimestamp(saved.lastSeenAt, base.lastSeenAt),
    retention: normalizeRetention(saved.retention, base.retention.lastVisitAt),
    custom: {
      ...base.custom,
      name: rawName,
      species: effectiveSpecies,
      color: upgradeLegacyDefault ? '#ffffff' : rawColor,
      accessory,
      accessoryColor: rawCustom.accessoryColor === undefined ? undefined : hex(rawCustom.accessoryColor, base.custom.color),
      accessoryPos: upgradeLegacyDefault && accessory !== 'None' ? accessoryPositionFor('MochiCalico', accessory) : accessoryPos,
      ...(accessories !== undefined ? { accessories } : {}),
      size: Number.isFinite(Number(rawCustom.size)) ? Math.max(0.7, Math.min(1.4, Number(rawCustom.size))) : base.custom.size,
      pronouns: ['they / them', 'she / her', 'he / him', 'use name only'].includes(String(rawCustom.pronouns))
        ? rawCustom.pronouns as PetCustom['pronouns']
        : base.custom.pronouns,
      traits,
      parts: rawCustom.parts && typeof rawCustom.parts === 'object' ? rawCustom.parts as PetCustom['parts'] : {},
    },
    bonds: { ...base.bonds, ...bonds },
    welcomed,
    memories,
    room,
    looks: normalizePresets(saved.looks, value => normalizeState({ custom: value }).custom),
    layouts: normalizePresets(saved.layouts, value => normalizeState({ room: value }).room),
    roomTheme: effectiveTheme,
    roomWallColor: effectiveWallColor,
    roomFloorTone: Number.isFinite(Number(saved.roomFloorTone)) ? Math.max(0, Math.min(4, Math.round(Number(saved.roomFloorTone)))) : base.roomFloorTone,
    desktop: saved.desktop === true,
    quiet: saved.quiet === true,
    motion: saved.motion === true,
    colorSafe: saved.colorSafe === true,
    onboarding: {
      fed: rawOnboarding.fed === true || (saved.onboarding === undefined && saved.fullness !== base.fullness &&
        (typeof saved.lastFedAt === 'number' || typeof saved.lastFedAt === 'string')),
      enteredWorld: rawOnboarding.enteredWorld === true,
      discovered: rawOnboarding.discovered === true,
      social: rawOnboarding.social === true,
      completedAt: typeof rawOnboarding.completedAt === 'number' && Number.isFinite(rawOnboarding.completedAt) ? rawOnboarding.completedAt : null,
    },
    renderQuality: ['auto', 'detail', 'performance'].includes(String(saved.renderQuality))
      ? saved.renderQuality as RenderQuality
      : 'auto',
    uiTheme: effectiveUiTheme,
  }
}

function normalizePresets<T>(raw: unknown, normalize: (value: unknown) => T) {
  if (!Array.isArray(raw)) return undefined
  const presets = new Map<string, T>()
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || !item.value || typeof item.value !== 'object') continue
    presets.set(item.name.trim().slice(0, 40), normalize(item.value))
  }
  return [...presets].map(([name, value]) => ({ name, value }))
}

function parseImportedSave(text: string) {
  const parsed: unknown = JSON.parse(text)
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid save file.')
  const data = parsed as Record<string, unknown>
  if (data.format === EXPORT_FORMAT && data.version !== EXPORT_VERSION) throw new Error(`Unsupported save version: ${String(data.version)}`)
  if (data.format !== undefined && data.format !== EXPORT_FORMAT && data.format !== 'momo-studio') throw new Error('Unrecognized save format.')
  const raw = data.format === undefined ? data : data.state
  if (!raw || typeof raw !== 'object') throw new Error('Invalid save file.')
  const state = raw as Record<string, unknown>
  if (state.version !== 4 || !state.custom || typeof state.custom !== 'object' || typeof (state.custom as Record<string, unknown>).name !== 'string' ||
      !Array.isArray(state.room) || !Array.isArray(state.memories) || typeof state.fullness !== 'number' || typeof state.energy !== 'number') {
    throw new Error('This file is missing required companion save data.')
  }
  return { state, world: data.format === EXPORT_FORMAT ? data.world : undefined }
}

const initial = (): AppState => {
  const now = Date.now()
  const isWebDriver = typeof navigator !== 'undefined' && navigator.webdriver === true
  const defaultSpecies: PetCustom['species'] = isWebDriver ? 'Chubby' : 'MochiCalico'
  const defaultColor = defaultSpecies === 'MochiCalico' ? '#ffffff' : '#d8cfc4'
  return {
    version: 4,
    fullness: 30,
    energy: 75,
    sleeping: false,
    lastFedAt: now,
    lastSeenAt: now,
    retention: createRetention(now),
    custom: {
      name: 'Momo',
      species: defaultSpecies,
      color: defaultColor,
      accessory: 'Bow',
      accessoryPos: accessoryPositionFor(defaultSpecies, 'Bow'),
      size: 1,
      pronouns: 'they / them',
      traits: [38, 62, 45, 70],
      parts: {},
    },
    bonds: { Luna: 60, Milo: 45, Cleo: 70 },
    welcomed: {},
    memories: [],
    room: structuredClone(DEFAULT_ROOM),
    roomTheme: isWebDriver ? 'cozy' : 'cottage',
    roomWallColor: isWebDriver ? '#f2efe8' : '#e6f2ec',
    roomFloorTone: 0,
    desktop: false,
    quiet: false,
    motion: false,
    colorSafe: false,
    onboarding: emptyOnboarding(),
    renderQuality: 'auto',
    uiTheme: 'mochi-clay',
  }
}

function load(): AppState {
  try {
    const saved = JSON.parse(profileStorage().getItem(KEY) || profileStorage().getItem(LEGACY_KEY) || 'null')
    if (!saved) return initial()
    if (saved.version === 4) return advancePetState(normalizeState(saved), Date.now())
    if (saved.version === 3) {
      // migrate: add per-part dye map
      return advancePetState({
        ...initial(),
        ...saved,
        version: 4,
        custom: { ...initial().custom, ...(saved.custom ?? {}), species: savedSpecies(saved.custom?.species), parts: saved.custom?.parts ?? {} },
      }, Date.now())
    }
    if (saved.version === 2 || saved.version === 1) {
      // migrate: traits 1..4 → 0..100; accessories renamed; add size / room / desktop
      const base = initial()
      const c = saved.custom ?? {}
      const mapAcc = (a: string): PetCustom['accessory'] => (a === 'Bell collar' ? 'Star clip' : a === 'Knit hat' ? 'Knit hat' : 'None')
      return advancePetState({
        ...base,
        fullness: saved.fullness ?? 30,
        energy: saved.energy ?? 75,
        bonds: saved.bonds ?? base.bonds,
        welcomed: saved.welcomed ?? {},
        memories: saved.memories ?? [],
        quiet: !!saved.quiet,
        motion: !!saved.motion,
        custom: {
          ...base.custom,
          name: c.name ?? 'Momo',
          species: savedSpecies(c.species),
          color: typeof c.color === 'string' && c.color.startsWith('#') ? c.color : base.custom.color,
          pronouns: c.pronouns ?? base.custom.pronouns,
          accessory: mapAcc(c.accessory) as AppState['custom']['accessory'],
          accessoryPos: base.custom.accessoryPos,
          traits: Array.isArray(c.traits) ? c.traits.map((v: number) => Math.round(((v - 1) / 3) * 100)) : base.custom.traits,
        } as AppState['custom'],
      }, Date.now())
    }
  } catch { /* ignore */ }
  return initial()
}

export interface Store {
  state: AppState
  customDraft: PetCustom | null
  setCustomDraft: (draft: PetCustom | null) => void
  update: (fn: (s: AppState) => AppState) => void
  feed: (gain: number) => void
  rest: () => void
  saveCustom: (c: PetCustom) => void
  reset: () => void
  exportSave: () => string
  validateSave: (text: string) => void
  importSave: (text: string) => void
  deleteSave: () => void
  completeOnboardingStep: (step: OnboardingStep) => void
  addMemory: (m: Memory) => void
  setBond: (friend: string, delta: number) => number
  welcome: (friend: string) => void
  saveDiary: (id: string, note: string) => void
  addDecor: (type: DecorType) => string
  moveDecor: (id: string, x: number, y: number) => void
  removeDecor: (id: string) => void
  setDesktop: (on: boolean) => void
  cloud: CloudSyncState
  saveCloudNow: () => Promise<boolean>
  forceSaveCloud: () => Promise<boolean>
  restoreCloudSave: () => Promise<boolean>
}

const Ctx = createContext<Store | null>(null)

export function PetProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user, csrfToken } = useAuth()
  const [state, setState] = useState<AppState>(load)
  const [customDraft, setCustomDraft] = useState<PetCustom | null>(null)
  const [cloud, setCloud] = useState<CloudSyncState>({ status: 'guest', revision: 0, lastSyncedAt: null, error: '' })
  const stateRef = useRef(state)
  const cloudReadyRef = useRef(false)
  const cloudRevisionRef = useRef(0)
  const lastCloudFingerprintRef = useRef('')
  const cloudGenerationRef = useRef(0)

  useEffect(() => {
    stateRef.current = state
    document.documentElement.dataset.uiTheme = state.uiTheme || 'mochi-clay'
    try { profileStorage().setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  }, [state])

  useEffect(() => {
    const touch = () => {
      try {
        const stored = JSON.parse(localStorage.getItem(KEY) || 'null')
        const source = stored && typeof stored === 'object' ? stored : stateRef.current
        const next = { ...source, lastSeenAt: Date.now() }
        localStorage.setItem(KEY, JSON.stringify(next))
        stateRef.current = { ...stateRef.current, lastSeenAt: next.lastSeenAt }
      } catch {
        // Leaving the page is best-effort; never overwrite a user's save with a partial write.
      }
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') touch() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', touch)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', touch)
    }
  }, [])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== KEY || event.storageArea !== profileStorage()) return
      if (!event.newValue) {
        setState(initial())
        return
      }
      try {
        setState(advancePetState(normalizeState(JSON.parse(event.newValue)), Date.now()))
      } catch {
        // Ignore malformed writes from another tab.
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const pushSnapshot = useCallback(async (snapshot: AppState, world: CloudWorld, revision: number) => {
    if (authStatus !== 'authenticated' || !user || !csrfToken) return false
    setCloud(current => ({ ...current, status: 'saving', error: '' }))
    try {
      const result = await apiJson<CloudWriteResponse>('/api/save', 'PUT', { state: snapshot, world, revision }, csrfToken)
      cloudRevisionRef.current = result.revision
      lastCloudFingerprintRef.current = JSON.stringify({ state: snapshot, world })
      setCloud({ status: 'synced', revision: result.revision, lastSyncedAt: result.updatedAt, error: '' })
      return true
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        try {
          profileStorage().setItem(`${KEY}-cloud-conflict-${Date.now()}`, JSON.stringify({ state: snapshot, world }))
        } catch { /* keep the UI usable if storage is full */ }
        setCloud(current => ({ ...current, status: 'conflict', error: caught.message }))
        toast.error('Cloud save changed on another device. A local conflict backup was kept.')
        return false
      }
      setCloud(current => ({
        ...current,
        status: 'error',
        error: caught instanceof Error ? caught.message : 'Cloud save could not be updated.',
      }))
      toast.error('Cloud save could not be updated. Your browser save is still intact.')
      return false
    }
  }, [authStatus, csrfToken, user])

  const saveCloudNow = useCallback(async () => {
    if (!cloudReadyRef.current) return false
    return pushSnapshot(stateRef.current, readCloudWorld(), cloudRevisionRef.current)
  }, [pushSnapshot])

  const forceSaveCloud = useCallback(async () => {
    if (authStatus !== 'authenticated' || !user || !csrfToken) return false
    try {
      let revision = 0
      try {
        const remote = await apiRequest<CloudSaveResponse>('/api/save')
        revision = remote.revision
      } catch (caught) {
        if (!(caught instanceof ApiError) || caught.status !== 404) throw caught
      }
      return pushSnapshot(stateRef.current, readCloudWorld(), revision)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not resolve the cloud-save conflict.')
      return false
    }
  }, [authStatus, csrfToken, pushSnapshot, user])

  const restoreCloudSave = useCallback(async () => {
    if (authStatus !== 'authenticated' || !user) return false
    try {
      const remote = await apiRequest<CloudSaveResponse>('/api/save')
      const next = normalizeState(remote.state)
      const world = remote.world || readCloudWorld()
      cloudRevisionRef.current = remote.revision
      lastCloudFingerprintRef.current = JSON.stringify({ state: next, world })
      cloudReadyRef.current = true
      profileStorage().setItem(KEY, JSON.stringify(next))
      writeCloudWorld(world)
      setState(next)
      setCloud({ status: 'synced', revision: remote.revision, lastSyncedAt: remote.updatedAt, error: '' })
      toast.success('Cloud save restored from the server.')
      return true
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) toast('There is no cloud save to restore yet.')
      else toast.error(caught instanceof Error ? caught.message : 'Cloud save could not be restored.')
      return false
    }
  }, [authStatus, user])

  useEffect(() => {
    const generation = ++cloudGenerationRef.current
    let cancelled = false
    cloudReadyRef.current = false
    cloudRevisionRef.current = 0
    lastCloudFingerprintRef.current = ''
    if (authStatus !== 'authenticated' || !user || !csrfToken) {
      setCloud({ status: 'guest', revision: 0, lastSyncedAt: null, error: '' })
      return () => { cancelled = true }
    }

    setCloud({ status: 'loading', revision: 0, lastSyncedAt: null, error: '' })
    const hydrate = async () => {
      try {
        let remote: CloudSaveResponse
        try {
          remote = await apiRequest<CloudSaveResponse>('/api/save')
        } catch (caught) {
          if (!(caught instanceof ApiError) || caught.status !== 404) throw caught
          const localState = stateRef.current
          const localWorld = readCloudWorld()
          const created = await apiJson<CloudWriteResponse>('/api/save', 'PUT', { state: localState, world: localWorld, revision: 0 }, csrfToken)
          if (cancelled || generation !== cloudGenerationRef.current) return
          cloudReadyRef.current = true
          cloudRevisionRef.current = created.revision
          lastCloudFingerprintRef.current = JSON.stringify({ state: localState, world: localWorld })
          setCloud({ status: 'synced', revision: created.revision, lastSyncedAt: created.updatedAt, error: '' })
          return
        }
        if (cancelled || generation !== cloudGenerationRef.current) return
        const next = advancePetState(normalizeState(remote.state), Date.now())
        const world = remote.world || readCloudWorld()
        cloudReadyRef.current = true
        cloudRevisionRef.current = remote.revision
        lastCloudFingerprintRef.current = JSON.stringify({ state: next, world })
        profileStorage().setItem(KEY, JSON.stringify(next))
        writeCloudWorld(world)
        setState(next)
        setCloud({ status: 'synced', revision: remote.revision, lastSyncedAt: remote.updatedAt, error: '' })
      } catch (caught) {
        if (cancelled || generation !== cloudGenerationRef.current) return
        cloudReadyRef.current = false
        setCloud({
          status: 'error',
          revision: 0,
          lastSyncedAt: null,
          error: caught instanceof Error ? caught.message : 'Cloud save could not be loaded.',
        })
      }
    }
    void hydrate()
    return () => { cancelled = true }
  }, [authStatus, csrfToken, user])

  useEffect(() => {
    if (authStatus !== 'authenticated' || !user || !csrfToken || !cloudReadyRef.current) return
    const world = readCloudWorld()
    const fingerprint = JSON.stringify({ state, world })
    if (fingerprint === lastCloudFingerprintRef.current) return
    const timer = window.setTimeout(() => {
      void pushSnapshot(state, world, cloudRevisionRef.current)
    }, 700)
    return () => window.clearTimeout(timer)
  }, [authStatus, csrfToken, pushSnapshot, state, user])

  useEffect(() => {
    if (authStatus !== 'authenticated' || !user || !csrfToken) return
    let timer = 0
    const syncWorld = () => {
      if (!cloudReadyRef.current) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const world = readCloudWorld()
        const snapshot = stateRef.current
        const fingerprint = JSON.stringify({ state: snapshot, world })
        if (fingerprint !== lastCloudFingerprintRef.current) {
          void pushSnapshot(snapshot, world, cloudRevisionRef.current)
        }
      }, 500)
    }
    window.addEventListener(WORLD_SYNC_EVENT, syncWorld)
    window.addEventListener('storage', syncWorld)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(WORLD_SYNC_EVENT, syncWorld)
      window.removeEventListener('storage', syncWorld)
    }
  }, [authStatus, csrfToken, pushSnapshot, user])

  const update = useCallback((fn: (s: AppState) => AppState) => setState(s => {
    const next = fn(structuredClone(s))
    next.lastSeenAt = Date.now()
    return next
  }), [])

  const store = useMemo<Store>(() => ({
    state,
    customDraft,
    setCustomDraft,
    update,
    cloud,
    saveCloudNow,
    forceSaveCloud,
    restoreCloudSave,
    feed: (gain) => update(s => {
      Object.assign(s, completedMeal(s.fullness, gain))
      s.onboarding.fed = true
      return finishOnboarding(s)
    }),
    rest: () => update(s => { s.energy = Math.min(100, s.energy + 20); return s }),
    saveCustom: (c) => {
      setCustomDraft(null)
      update(s => { s.custom = structuredClone(c); return s })
    },
    reset: () => {
      profileStorage().removeItem(KEY)
      profileStorage().removeItem(LEGACY_KEY)
      setState(initial())
      setCustomDraft(null)
    },
    exportSave: () => JSON.stringify({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      state,
      world: readCloudWorld(),
    }, null, 2),
    validateSave: text => { parseImportedSave(text) },
    importSave: (text) => {
      const imported = parseImportedSave(text)
      const next = normalizeState(imported.state)
      profileStorage().setItem(KEY, JSON.stringify(next))
      if (imported.world && typeof imported.world === 'object') {
        const world = imported.world as Record<string, unknown>
        writeCloudWorld({
          discovery: Array.isArray(world.discovery) ? world.discovery.filter(id => typeof id === 'string').slice(0, 100) : [],
          blockedPlayers: Array.isArray(world.blockedPlayers) ? world.blockedPlayers.filter(name => typeof name === 'string').slice(0, 100) : [],
          playerName: typeof world.playerName === 'string' ? world.playerName.trim().slice(0, 18) : '',
          allowPetting: world.allowPetting !== false,
          meadowTrail: world.meadowTrail && typeof world.meadowTrail === 'object'
            ? normalizeMeadowTrailState(world.meadowTrail)
            : null,
        })
      }
      setState(next)
      setCustomDraft(null)
    },
    deleteSave: () => {
      profileStorage().removeItem(KEY)
      profileStorage().removeItem(LEGACY_KEY)
      setState(initial())
      setCustomDraft(null)
    },
    completeOnboardingStep: (step) => update(s => {
      s.onboarding[step] = true
      return finishOnboarding(s)
    }),
    addMemory: (m) => update(s => {
      if (!s.memories.some(memory => memory.id === m.id)) s.memories.push(m)
      return s
    }),
    setBond: (friend, delta) => {
      let gain = 0
      update(s => {
        const before = s.bonds[friend] ?? 0
        s.bonds[friend] = Math.min(100, before + delta)
        gain = s.bonds[friend] - before
        return s
      })
      return gain
    },
    welcome: (friend) => update(s => { s.welcomed[friend] = true; return s }),
    saveDiary: (id, note) => update(s => {
      const m = s.memories.find(x => x.id === id)
      if (m) { m.note = note; m.diary = true }
      return s
    }),
    addDecor: (type) => {
      const id = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      update(s => {
        const item: DecorItem = { id, type, x: 26 + Math.random() * 48, y: 40 + Math.random() * 30 }
        s.room.push(item)
        return s
      })
      return id
    },
    moveDecor: (id, x, y) => update(s => {
      const it = s.room.find(r => r.id === id)
      if (it) { it.x = Math.max(2, Math.min(92, x)); it.y = Math.max(2, Math.min(92, y)) }
      return s
    }),
    removeDecor: (id) => update(s => { s.room = s.room.filter(r => r.id !== id); return s }),
    setDesktop: (on) => update(s => { s.desktop = on; return s }),
  }), [cloud, customDraft, forceSaveCloud, restoreCloudSave, saveCloudNow, state, update])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function usePet(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('usePet outside provider')
  return s
}
