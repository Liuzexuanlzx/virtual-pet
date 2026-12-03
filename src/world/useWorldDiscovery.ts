import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { WORLD_ZONES, type WorldZone } from './worldData'
import { WORLD_DISCOVERY_KEY } from './storageKeys'

const STORAGE_KEY = WORLD_DISCOVERY_KEY
const CHANGE_EVENT = 'virtual-pet:world-discovery'
const EMPTY_ZONES: string[] = []
let cachedRaw: string | null = null
let cachedZones: string[] = EMPTY_ZONES

function readStoredZones(): string[] {
  if (typeof window === 'undefined') return EMPTY_ZONES
  let raw: string
  try {
    raw = profileStorage().getItem(STORAGE_KEY) ?? ''
  } catch {
    return EMPTY_ZONES
  }
  if (raw === cachedRaw) return cachedZones
  cachedRaw = raw
  try {
    const parsed = JSON.parse(raw)
    cachedZones = Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is string => typeof id === 'string' && WORLD_ZONES.some(zone => zone.id === id)))]
      : EMPTY_ZONES
  } catch {
    cachedZones = EMPTY_ZONES
  }
  return cachedZones
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, callback)
  }
}

export function recordZoneDiscovery(zoneId: string): boolean {
  if (!WORLD_ZONES.some(zone => zone.id === zoneId)) return false
  const current = readStoredZones()
  if (current.includes(zoneId)) return false
  try {
    profileStorage().setItem(STORAGE_KEY, JSON.stringify([...current, zoneId]))
    window.dispatchEvent(new Event(CHANGE_EVENT))
    window.dispatchEvent(new Event('virtual-pet:world-sync'))
  } catch {
    return false
  }
  return true
}

export function resetWorldDiscovery() {
  try {
    profileStorage().removeItem(STORAGE_KEY)
    window.dispatchEvent(new Event(CHANGE_EVENT))
    window.dispatchEvent(new Event('virtual-pet:world-sync'))
  } catch {
    // Local storage can be unavailable in hardened browser contexts.
  }
}

export function useWorldDiscovery() {
  const ids = useSyncExternalStore(subscribe, readStoredZones, () => EMPTY_ZONES)
  const discovered = useMemo(
    () => WORLD_ZONES.filter(zone => ids.includes(zone.id)),
    [ids],
  )
  const nextZone: WorldZone | null = useMemo(
    () => WORLD_ZONES.find(zone => !ids.includes(zone.id)) ?? null,
    [ids],
  )
  const record = useCallback((zoneId: string) => recordZoneDiscovery(zoneId), [])
  const progress = Math.round((discovered.length / WORLD_ZONES.length) * 100)
  return { discovered, discoveredIds: ids, nextZone, progress, record }
}
import { profileStorage } from '../lib/profile-storage'
