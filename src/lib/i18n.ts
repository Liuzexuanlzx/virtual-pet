import { useCallback } from 'react'

export function useTranslation() {
  return useCallback((text: string) => text, [])
}
