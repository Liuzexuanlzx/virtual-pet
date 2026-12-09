import { useEffect } from 'react'
import { toast } from 'sonner'
import { usePet } from '../lib/store'
import { isQuietTime, useCarePreferences, writeCarePreferences } from '../lib/care-preferences'

export default function FeedingReminder() {
  const { state } = usePet()
  const preferences = useCarePreferences()
  const { quiet, lastFedAt, fullness, custom: { name } } = state

  useEffect(() => {
    const baseline = Math.max(lastFedAt, preferences.reminderStartedAt)
    if (!preferences.reminders || baseline === preferences.remindedFor || fullness >= 100 || quiet) return
    const check = () => {
      const now = new Date()
      if (document.hidden || isQuietTime(preferences, now) || now.getTime() - baseline < preferences.reminderMinutes * 60_000) return
      if (writeCarePreferences({ remindedFor: baseline })) toast(`${name} might be ready for a snack.`)
    }
    const timer = window.setInterval(check, 5000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [fullness, lastFedAt, name, preferences, quiet])

  return null
}
