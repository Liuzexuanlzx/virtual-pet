export type WorldSocketCloseDisposition = 'auth-required' | 'offline' | 'reconnect'

export function worldSocketCloseDisposition(code: number): WorldSocketCloseDisposition {
  if (code === 4001) return 'auth-required'
  if (code === 1008 || code === 1000) return 'offline'
  return 'reconnect'
}
