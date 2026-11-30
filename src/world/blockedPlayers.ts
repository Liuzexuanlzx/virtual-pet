import { WORLD_BLOCKED_PLAYERS_KEY } from './storageKeys'

export const BLOCKED_PLAYERS_CHANGED_EVENT = 'virtual-pet:blocked-players-changed'

function normalize(names: unknown): string[] {
  if (!Array.isArray(names)) return []
  return [...new Set(names
    .filter((name): name is string => typeof name === 'string')
    .map(name => name.trim())
    .filter(Boolean))].slice(0, 100)
}

export function readBlockedPlayers(): string[] {
  try {
    return normalize(JSON.parse(localStorage.getItem(WORLD_BLOCKED_PLAYERS_KEY) || '[]'))
  } catch {
    return []
  }
}

export function writeBlockedPlayers(names: unknown): string[] {
  const next = normalize(names)
  try { localStorage.setItem(WORLD_BLOCKED_PLAYERS_KEY, JSON.stringify(next)) } catch { /* private mode may reject writes */ }
  window.dispatchEvent(new CustomEvent(BLOCKED_PLAYERS_CHANGED_EVENT, { detail: next }))
  window.dispatchEvent(new Event('virtual-pet:world-sync'))
  return next
}

export function addBlockedPlayer(name: string): string[] {
  const clean = name.trim()
  if (!clean) return readBlockedPlayers()
  const current = readBlockedPlayers()
  return current.includes(clean) ? current : writeBlockedPlayers([...current, clean])
}

export function removeBlockedPlayer(name: string): string[] {
  return writeBlockedPlayers(readBlockedPlayers().filter(candidate => candidate !== name))
}

export function subscribeBlockedPlayers(listener: (names: string[]) => void) {
  const sync = (event: Event) => {
    if (event instanceof StorageEvent && event.key !== WORLD_BLOCKED_PLAYERS_KEY) return
    const detail = event instanceof CustomEvent ? event.detail : undefined
    listener(normalize(detail ?? readBlockedPlayers()))
  }
  window.addEventListener('storage', sync)
  window.addEventListener(BLOCKED_PLAYERS_CHANGED_EVENT, sync)
  return () => {
    window.removeEventListener('storage', sync)
    window.removeEventListener(BLOCKED_PLAYERS_CHANGED_EVENT, sync)
  }
}
