export const trialMode = (() => {
  try { return typeof window !== 'undefined' && sessionStorage.getItem('virtual-pet-trial') === '1' } catch { return false }
})()

export function profileStorage(): Storage {
  return trialMode ? sessionStorage : localStorage
}

export function startTrial() {
  sessionStorage.setItem('virtual-pet-trial', '1')
  location.assign('/')
}

export function endTrial() {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('virtual-pet-') || key === 'momo-studio-v2') sessionStorage.removeItem(key)
  }
  location.assign('/')
}
