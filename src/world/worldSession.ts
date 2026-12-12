import type { Vec3, WeatherMode, WorldActivity, WorldViewMode } from './worldData'

export const WORLD_SESSION_KEY = 'virtual-pet-world-session-v1'

export interface StoredWorldSession {
  version: 1
  guestSessionId: string
  playerName: string
  player: Vec3
  pet: Vec3
  playerRotation: number
  zoneId: string
  viewMode: WorldViewMode
  weather: WeatherMode
  waypointId: string | null
  selectedId: string | null
  seatedSeatId: string | null
  activity: WorldActivity | null
  savedAt: number
}

function vec(value: unknown, fallback: Vec3): Vec3 {
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Record<string, unknown>
  const x = Number(raw.x)
  const y = Number(raw.y)
  const z = Number(raw.z)
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : fallback
}

export function readWorldSession(): StoredWorldSession | null {
  try {
    const raw = JSON.parse(localStorage.getItem(WORLD_SESSION_KEY) || 'null') as Partial<StoredWorldSession> | null
    if (!raw || raw.version !== 1 || typeof raw.guestSessionId !== 'string' || typeof raw.playerName !== 'string') return null
    let viewMode: WorldViewMode = raw.viewMode === 'third' ? 'third' : 'first'
    if (viewMode === 'third' && !localStorage.getItem('virtual-pet:world-first-restore-v1')) {
      localStorage.setItem('virtual-pet:world-first-restore-v1', '1')
      viewMode = 'first'
    }
    return {
      version: 1,
      guestSessionId: raw.guestSessionId.slice(0, 64),
      playerName: raw.playerName.normalize('NFKC').trim().slice(0, 18),
      player: vec(raw.player, { x: 0, y: 0, z: 8.8 }),
      pet: vec(raw.pet, { x: 0.9, y: 0, z: 9.4 }),
      playerRotation: Number.isFinite(Number(raw.playerRotation)) ? Number(raw.playerRotation) : Math.PI,
      zoneId: typeof raw.zoneId === 'string' ? raw.zoneId.slice(0, 64) : 'plaza',
      viewMode,
      weather: ['day', 'sunset', 'rain', 'night'].includes(String(raw.weather)) ? raw.weather as WeatherMode : 'day',
      waypointId: typeof raw.waypointId === 'string' ? raw.waypointId.slice(0, 80) : null,
      selectedId: typeof raw.selectedId === 'string' ? raw.selectedId.slice(0, 96) : null,
      seatedSeatId: typeof raw.seatedSeatId === 'string' ? raw.seatedSeatId.slice(0, 96) : null,
      activity: raw.activity && typeof raw.activity === 'object' && raw.activity.id === 'fetch' ? raw.activity : null,
      savedAt: Number.isFinite(Number(raw.savedAt)) ? Number(raw.savedAt) : 0,
    }
  } catch {
    return null
  }
}

export function writeWorldSession(session: Omit<StoredWorldSession, 'version' | 'savedAt'>) {
  try {
    localStorage.setItem(WORLD_SESSION_KEY, JSON.stringify({ ...session, version: 1, savedAt: Date.now() }))
  } catch {
    // Session continuity remains best-effort in hardened browser contexts.
  }
}

export function clearWorldSession() {
  try {
    localStorage.removeItem(WORLD_SESSION_KEY)
  } catch {
    // Ignore storage failures.
  }
}
