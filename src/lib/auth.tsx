import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, apiJson, apiRequest } from './api'
import { trialMode } from './profile-storage'

export interface AuthUser {
  id: string
  email: string
  displayName: string
  avatarUrl: string
  providers: string[]
  moderator: boolean
}

export interface AuthProviders {
  email: boolean
  github: boolean
}

interface AuthSessionResponse {
  authenticated: boolean
  user: AuthUser | null
  csrfToken: string
  providers: AuthProviders
  authRequiredForWorld: boolean
  devMode: boolean
  sessionExpiresAt: number | null
}

interface MagicLinkResponse {
  ok: boolean
  devMode: boolean
  message: string
  devLink?: string
}

interface WsTicketResponse {
  ok: boolean
  ticket: string
  sessionId: string
  expiresInMs: number
}

export type AuthStatus = 'loading' | 'guest' | 'authenticated' | 'error'

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  csrfToken: string
  providers: AuthProviders
  authRequiredForWorld: boolean
  devMode: boolean
  error: string
  refresh: () => Promise<void>
  requestMagicLink: (email: string, returnTo?: string) => Promise<MagicLinkResponse>
  signOut: (allDevices?: boolean) => Promise<void>
  deleteAccount: () => Promise<void>
  getWsTicket: () => Promise<WsTicketResponse | null>
}

const EMPTY_PROVIDERS: AuthProviders = { email: false, github: false }
const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(trialMode ? 'guest' : 'loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [csrfToken, setCsrfToken] = useState('')
  const [providers, setProviders] = useState<AuthProviders>(EMPTY_PROVIDERS)
  const [authRequiredForWorld, setAuthRequiredForWorld] = useState(false)
  const [devMode, setDevMode] = useState(false)
  const [error, setError] = useState('')

  const applySession = useCallback((session: AuthSessionResponse) => {
    setUser(session.authenticated ? session.user : null)
    setCsrfToken(session.authenticated ? session.csrfToken : '')
    setProviders(session.providers)
    setAuthRequiredForWorld(session.authRequiredForWorld)
    setDevMode(session.devMode)
    setStatus(session.authenticated ? 'authenticated' : 'guest')
    setError('')
  }, [])

  const refresh = useCallback(async () => {
    if (trialMode) return
    try {
      const session = await apiRequest<AuthSessionResponse>('/api/auth/session')
      applySession(session)
    } catch (caught) {
      setUser(null)
      setCsrfToken('')
      setProviders(EMPTY_PROVIDERS)
      setAuthRequiredForWorld(false)
      setStatus('error')
      setError(caught instanceof Error ? caught.message : 'The account service is unavailable.')
    }
  }, [applySession])

  useEffect(() => {
    if (trialMode) return
    let cancelled = false
    void apiRequest<AuthSessionResponse>('/api/auth/session')
      .then(session => { if (!cancelled) applySession(session) })
      .catch(caught => {
        if (cancelled) return
        setUser(null)
        setCsrfToken('')
        setProviders(EMPTY_PROVIDERS)
        setAuthRequiredForWorld(false)
        setStatus('error')
        setError(caught instanceof Error ? caught.message : 'The account service is unavailable.')
      })
    return () => { cancelled = true }
  }, [applySession])

  const requestMagicLink = useCallback(async (email: string, returnTo = '/settings') => (
    apiJson<MagicLinkResponse>('/api/auth/magic-link', 'POST', { email, returnTo })
  ), [])

  const signOut = useCallback(async (allDevices = false) => {
    await apiJson<{ ok: boolean }>(allDevices ? '/api/auth/logout-all' : '/api/auth/logout', 'POST', undefined, csrfToken)
    await refresh()
  }, [csrfToken, refresh])

  const deleteAccount = useCallback(async () => {
    await apiJson<{ ok: boolean }>('/api/account', 'DELETE', { confirmation: 'DELETE' }, csrfToken)
    await refresh()
  }, [csrfToken, refresh])

  const getWsTicket = useCallback(async () => {
    if (!user) return null
    try {
      return await apiRequest<WsTicketResponse>('/api/auth/ws-ticket')
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) await refresh()
      return null
    }
  }, [refresh, user])

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    csrfToken,
    providers,
    authRequiredForWorld,
    devMode,
    error,
    refresh,
    requestMagicLink,
    signOut,
    deleteAccount,
    getWsTicket,
  }), [authRequiredForWorld, csrfToken, deleteAccount, devMode, error, getWsTicket, providers, refresh, requestMagicLink, signOut, status, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth outside AuthProvider')
  return value
}
