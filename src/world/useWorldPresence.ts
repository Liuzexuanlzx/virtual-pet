import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ChatMessage,
  InteractionEvent,
  PeerPresence,
  WeatherMode,
  WorldActivity,
  WorldMeta,
  WorldPacket,
  WorldTransport,
} from './worldData'
import { worldSocketCloseDisposition } from './wsPolicy'

interface PresenceConnectionOptions {
  ticketProvider?: () => Promise<{ ticket: string; sessionId: string } | null>
  requiresAccount?: boolean
  getTravelPoiId?: (presence: PeerPresence) => string | undefined
}

interface PresenceHandlers {
  onChat?: (message: ChatMessage) => void
  onInteraction?: (event: InteractionEvent) => void
  onWeather?: (weather: WeatherMode, sessionId: string) => void
  onActivity?: (activity: WorldActivity, sessionId: string) => void
  onInteractionRejected?: (reason: string, targetId: string, interactionId?: string) => void
  onMovementCorrection?: (player: PeerPresence['player']['position'], pet: PeerPresence['pet']['position'], zoneId: string, reason?: string) => void
  onModerationState?: (sanctionType: 'mute' | 'ban', reason: string, expiresAt: number | null) => void
  onModerationEnforced?: (action: 'kick' | 'ban', reason: string, expiresAt: number | null) => void
}

const MAX_CLIENT_PEERS = 20

function isLoopbackHost(hostname: string) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]'
}

export function resolveWebSocketUrl(
  configured: string | undefined,
  pageLocation: Pick<Location, 'host' | 'hostname' | 'protocol'>,
  production = import.meta.env.PROD,
) {
  if (!configured) {
    if (!production) return null
    const protocol = pageLocation.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${pageLocation.host}/world`
  }

  const explicitSocket = configured.startsWith('ws://') || configured.startsWith('wss://')
  const explicitHttp = configured.startsWith('http://') || configured.startsWith('https://')
  const raw = explicitSocket || explicitHttp
    ? configured
    : `wss://${configured.replace(/\/$/, '')}/world`
  const url = new URL(raw)
  if (url.protocol === 'http:') url.protocol = 'ws:'
  if (url.protocol === 'https:') url.protocol = 'wss:'
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw new Error(`Unsupported world URL protocol: ${url.protocol}`)

  if (isLoopbackHost(url.hostname) && !isLoopbackHost(pageLocation.hostname)) {
    url.hostname = pageLocation.hostname
  }
  if (!url.pathname || url.pathname === '/') url.pathname = '/world'
  return url.toString()
}

function websocketUrl() {
  if (typeof window === 'undefined') return null
  return resolveWebSocketUrl(import.meta.env.VITE_WORLD_SERVER_URL as string | undefined, window.location)
}

/**
 * Multiplayer transport with a production-like primary path and a course-safe
 * fallback:
 * 1. WebSocket world server when VITE_WORLD_SERVER_URL is configured;
 * 2. same-origin BroadcastChannel when running a local browser demo.
 */
export function useWorldPresence(
  enabled: boolean,
  sessionId: string,
  getPresence: () => PeerPresence | null,
  handlers: PresenceHandlers,
  connection: PresenceConnectionOptions = {},
) {
  const [peers, setPeers] = useState<Record<string, PeerPresence>>({})
  const [transport, setTransport] = useState<WorldTransport>('offline')
  const [worldMeta, setWorldMeta] = useState<WorldMeta | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const postRef = useRef<(packet: WorldPacket) => void>(() => undefined)
  const presenceGetter = useRef(getPresence)
  const handlerRef = useRef(handlers)
  const connectionRef = useRef(connection)

  useEffect(() => {
    presenceGetter.current = getPresence
  }, [getPresence])

  useEffect(() => {
    handlerRef.current = handlers
  }, [handlers])

  useEffect(() => {
    connectionRef.current = connection
  }, [connection])

  useEffect(() => {
    if (!enabled) return

    let stopped = false
    let terminalClose = false
    let reconnectTimer = 0
    let reconnectAttempt = 0
    const channel = typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('virtual-pet-world-v1')
      : null
    channelRef.current = channel

    const sendPresence = () => {
      const presence = presenceGetter.current()
      if (!presence) return
      const travelPoiId = connectionRef.current.getTravelPoiId?.(presence)
      postRef.current({ type: 'presence', presence: { ...presence, sentAt: Date.now() }, travelPoiId })
    }

    const limitPeers = (current: Record<string, PeerPresence>) => {
      const entries = Object.entries(current)
      if (entries.length <= MAX_CLIENT_PEERS) return current
      const local = presenceGetter.current()?.player.position
      if (!local) return Object.fromEntries(entries.slice(0, MAX_CLIENT_PEERS))
      entries.sort((left, right) => (
        Math.hypot(left[1].player.position.x - local.x, left[1].player.position.z - local.z) -
        Math.hypot(right[1].player.position.x - local.x, right[1].player.position.z - local.z)
      ))
      return Object.fromEntries(entries.slice(0, MAX_CLIENT_PEERS))
    }

    const applyPacket = (packet: WorldPacket) => {
      if (!packet || typeof packet !== 'object') return
      if (packet.type === 'presence') {
        if (packet.presence.sessionId === sessionId) return
        setPeers(current => {
          const previous = current[packet.presence.sessionId]
          if (previous && previous.sentAt > packet.presence.sentAt) return current
          return limitPeers({ ...current, [packet.presence.sessionId]: packet.presence })
        })
      } else if (packet.type === 'presence-delta') {
        if (packet.sessionId === sessionId) return
        setPeers(current => {
          const previous = current[packet.sessionId]
          if (!previous) {
            if (Object.keys(current).length < MAX_CLIENT_PEERS) {
              postRef.current({ type: 'presence-request', sessionId, targetSessionId: packet.sessionId })
            }
            return current
          }
          if (previous.sentAt > packet.sentAt) return current
          return limitPeers({
            ...current,
            [packet.sessionId]: {
              ...previous,
              player: { ...previous.player, ...packet.player },
              pet: { ...previous.pet, ...packet.pet },
              weather: packet.weather,
              sentAt: packet.sentAt,
            },
          })
        })
      } else if (packet.type === 'leave') {
        setPeers(current => {
          if (!current[packet.sessionId]) return current
          const next = { ...current }
          delete next[packet.sessionId]
          return next
        })
      } else if (packet.type === 'chat') {
        handlerRef.current.onChat?.(packet.message)
      } else if (packet.type === 'interaction') {
        handlerRef.current.onInteraction?.(packet.interaction)
      } else if (packet.type === 'weather') {
        handlerRef.current.onWeather?.(packet.weather, packet.sessionId)
      } else if (packet.type === 'activity') {
        handlerRef.current.onActivity?.(packet.activity, packet.sessionId)
      } else if (packet.type === 'snapshot') {
        const next: Record<string, PeerPresence> = {}
        for (const peer of packet.peers) {
          if (peer.sessionId !== sessionId) next[peer.sessionId] = peer
        }
        setPeers(limitPeers(next))
        if (packet.weather) handlerRef.current.onWeather?.(packet.weather, 'world-server')
        if (packet.activity) handlerRef.current.onActivity?.(packet.activity, 'world-server')
        if (packet.meta) setWorldMeta(packet.meta)
      } else if (packet.type === 'world-meta') {
        setWorldMeta(packet.meta)
      } else if (packet.type === 'interaction-rejected') {
        // Match the rejection to its visit even if the selected target has changed.
        handlerRef.current.onInteractionRejected?.(packet.reason, packet.targetId, packet.interactionId)
      } else if (packet.type === 'movement-correction') {
        handlerRef.current.onMovementCorrection?.(packet.player, packet.pet, packet.zoneId, packet.reason)
      } else if (packet.type === 'moderation-state') {
        handlerRef.current.onModerationState?.(packet.sanctionType, packet.reason, packet.expiresAt)
      } else if (packet.type === 'moderation-enforced') {
        handlerRef.current.onModerationEnforced?.(packet.action, packet.reason, packet.expiresAt)
      }
    }

    if (channel) {
      channel.onmessage = (event: MessageEvent<WorldPacket>) => {
        if (socketRef.current?.readyState === WebSocket.OPEN) return
        applyPacket(event.data)
      }
    }

    const post = (packet: WorldPacket) => {
      if (terminalClose) return
      const socket = socketRef.current
      if (socket?.readyState === WebSocket.OPEN) {
        // Presence is replaceable state. Drop it instead of queueing stale
        // snapshots behind a congested socket.
        if (packet.type === 'presence' && socket.bufferedAmount > 64 * 1024) return
        socket.send(JSON.stringify(packet))
      } else {
        channel?.postMessage(packet)
      }
    }
    postRef.current = post

    if (channel) {
      queueMicrotask(() => { if (!stopped) setTransport('broadcast') })
      const initial = presenceGetter.current()
      if (initial) post({ type: 'presence', presence: { ...initial, sentAt: Date.now() } })
    }

    const url = websocketUrl()
    const connect = async () => {
      if (stopped || !url) return
      setTransport(reconnectAttempt > 0 ? 'reconnecting' : 'connecting')
      let ticket: { ticket: string; sessionId: string } | null
      try {
        ticket = await connectionRef.current.ticketProvider?.() || null
      } catch {
        ticket = null
      }
      if (stopped) return
      if (connectionRef.current.requiresAccount && !ticket) {
        setTransport('auth-required')
        return
      }
      try {
        const socketUrl = new URL(url)
        if (ticket?.ticket) socketUrl.searchParams.set('ticket', ticket.ticket)
        const socket = new WebSocket(socketUrl.toString())
        socketRef.current = socket
        socket.onopen = () => {
          if (stopped) { socket.close(); return }
          reconnectAttempt = 0
          setTransport('websocket')
          sendPresence()
        }
        socket.onmessage = event => {
          try { applyPacket(JSON.parse(String(event.data)) as WorldPacket) } catch { /* ignore malformed packet */ }
        }
        socket.onerror = () => socket.close()
        socket.onclose = event => {
          if (socketRef.current === socket) socketRef.current = null
          if (stopped) return
          const disposition = worldSocketCloseDisposition(event.code)
          if (disposition !== 'reconnect') {
            terminalClose = true
            setTransport(disposition)
            channel?.close()
            return
          }
          const initial = presenceGetter.current()
          if (initial) post({ type: 'presence', presence: { ...initial, sentAt: Date.now() } })
          if (channel) setTransport('reconnecting')
          else setTransport('offline')
          const delay = Math.min(15_000, 650 * 2 ** reconnectAttempt) + Math.random() * 350
          reconnectAttempt += 1
          reconnectTimer = window.setTimeout(() => { void connect() }, delay)
        }
      } catch {
        setTransport(channel ? 'reconnecting' : 'offline')
        const delay = Math.min(15_000, 650 * 2 ** reconnectAttempt) + Math.random() * 350
        reconnectAttempt += 1
        reconnectTimer = window.setTimeout(() => { void connect() }, delay)
      }
    }
    void connect()

    let stateTimer = 0
    const schedulePresence = () => {
      window.clearTimeout(stateTimer)
      const delay = document.visibilityState === 'hidden' ? 1000 : 300
      stateTimer = window.setTimeout(() => {
        if (stopped) return
        sendPresence()
        schedulePresence()
      }, delay)
    }
    const handleVisibilityChange = () => {
      if (stopped) return
      if (document.visibilityState === 'visible') sendPresence()
      schedulePresence()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    schedulePresence()
    const pruneTimer = window.setInterval(() => {
      const now = Date.now()
      setPeers(current => {
        let changed = false
        const next: Record<string, PeerPresence> = {}
        for (const [id, peer] of Object.entries(current)) {
          if (now - peer.sentAt < 1800) next[id] = peer
          else changed = true
        }
        return changed ? next : current
      })
    }, 900)

    return () => {
      stopped = true
      window.clearTimeout(stateTimer)
      window.clearInterval(pruneTimer)
      window.clearTimeout(reconnectTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      postRef.current({ type: 'leave', sessionId })
      window.setTimeout(() => {
        socketRef.current?.close()
        channel?.close()
      }, 0)
      channelRef.current = null
      socketRef.current = null
      setPeers({})
    }
  }, [enabled, sessionId, connection.requiresAccount, connection.ticketProvider])

  const sendChat = useCallback((message: ChatMessage) => {
    postRef.current({ type: 'chat', message })
  }, [])

  const sendInteraction = useCallback((interaction: InteractionEvent) => {
    postRef.current({ type: 'interaction', interaction })
  }, [])

  const sendWeather = useCallback((weather: WeatherMode) => {
    postRef.current({ type: 'weather', sessionId, weather, ts: Date.now() })
  }, [sessionId])

  const sendActivity = useCallback((activity: WorldActivity) => {
    postRef.current({ type: 'activity', sessionId, activity, ts: Date.now() })
  }, [sessionId])

  return {
    peers,
    transport: enabled ? transport : 'offline' as WorldTransport,
    worldMeta,
    sendChat,
    sendInteraction,
    sendWeather,
    sendActivity,
  }
}
