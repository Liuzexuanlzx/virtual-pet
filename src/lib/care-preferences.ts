import { useSyncExternalStore } from 'react'

const KEY = 'virtual-pet-care-preferences-v1'
const CHANGED = 'virtual-pet-care-preferences-changed'
const defaults = {
  quietHours: false,
  quietStart: '22:00',
  quietEnd: '08:00',
  reminders: false,
  reminderMinutes: 60,
  reminderStartedAt: 0,
  remindedFor: 0,
  lastRestAt: 0,
  roomLight: 'day' as 'auto' | 'day' | 'dusk' | 'night',
  interactionSounds: false,
  language: 'en' as 'en' | 'zh',
  foodNames: { fish: '', apple: '', biscuit: '' },
}
type CarePreferences = typeof defaults
let cachedText: string | null | undefined
let cachedPreferences = defaults

function snapshot(): CarePreferences {
  try {
    const text = profileStorage().getItem(KEY)
    if (text === cachedText) return cachedPreferences
    const saved = JSON.parse(text ?? 'null') as Partial<CarePreferences> | null
    cachedPreferences = { ...defaults, ...saved, language: 'en', foodNames: { ...defaults.foodNames, ...saved?.foodNames } }
    cachedText = text
  } catch {
    return defaults
  }
  return cachedPreferences
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) notify() }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGED, notify)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGED, notify)
  }
}

export function useCarePreferences() {
  return useSyncExternalStore(subscribe, snapshot)
}

export function writeCarePreferences(patch: Partial<CarePreferences>) {
  try {
    profileStorage().setItem(KEY, JSON.stringify({ ...snapshot(), ...patch }))
    window.dispatchEvent(new Event(CHANGED))
    return true
  } catch {
    return false
  }
}

export function recordRest() {
  try {
    const next = { ...snapshot(), lastRestAt: Date.now() }
    const text = JSON.stringify(next)
    cachedPreferences = next
    cachedText = text
    profileStorage().setItem(KEY, text)
  } catch {
    // Best-effort persistence; avoid dispatching a synchronous external-store render mid-Rest toggle.
  }
}

export function isQuietTime(preferences: CarePreferences, time: Date) {
  if (!preferences.quietHours) return false
  const local = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
  const { quietStart: start, quietEnd: end } = preferences
  return start < end ? local >= start && local < end : local >= start || local < end
}
import { profileStorage } from './profile-storage'
