import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ChatMessage,
  InteractionEvent,
  PeerPresence,
  WeatherMode,
  WorldActivity,
  WorldPacket,
} from './worldData'

interface PresenceHandlers {
  onChat?: (message: ChatMessage) => void
  onInteraction?: (event: InteractionEvent) => void
  onWeather?: (weather: WeatherMode, sessionId: string) => void
  onActivity?: (activity: WorldActivity, sessionId: string) => void
}

/**
 * A small same-origin multiplayer layer for the course demo.
 * Each browser tab acts as one client, and BroadcastChannel keeps the world
 * in sync without requiring an account, server or external network service.
 */
export function useWorldPresence(
  enabled: boolean,
  sessionId: string,
  getPresence: () => PeerPresence | null,
  handlers: PresenceHandlers,
) {
  const [peers, setPeers] = useState<Record<string, PeerPresence>>({})
  const channelRef = useRef<BroadcastChannel | null>(null)
  const presenceGetter = useRef(getPresence)
  const handlerRef = useRef(handlers)

  useEffect(() => {
    presenceGetter.current = getPresence
  }, [getPresence])

  useEffect(() => {
    handlerRef.current = handlers
  }, [handlers])

  useEffect(() => {
    if (!enabled || typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('virtual-pet-world-v1')
    channelRef.current = channel

    const post = (packet: WorldPacket) => channel.postMessage(packet)
    const sendPresence = () => {
      const presence = presenceGetter.current()
      if (presence) post({ type: 'presence', presence })
    }

    channel.onmessage = (event: MessageEvent<WorldPacket>) => {
      const packet = event.data
      if (!packet || typeof packet !== 'object') return
      if (packet.type === 'presence') {
        if (packet.presence.sessionId === sessionId) return
        setPeers(current => ({ ...current, [packet.presence.sessionId]: packet.presence }))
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
      }
    }

    const initialPresence = presenceGetter.current()
    if (initialPresence) post({ type: 'presence', presence: initialPresence })
    const stateTimer = window.setInterval(sendPresence, 260)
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
      window.clearInterval(stateTimer)
      window.clearInterval(pruneTimer)
      post({ type: 'leave', sessionId })
      channel.close()
      channelRef.current = null
      setPeers({})
    }
  }, [enabled, sessionId])

  const sendChat = useCallback((message: ChatMessage) => {
    channelRef.current?.postMessage({ type: 'chat', message } satisfies WorldPacket)
  }, [])

  const sendInteraction = useCallback((interaction: InteractionEvent) => {
    channelRef.current?.postMessage({ type: 'interaction', interaction } satisfies WorldPacket)
  }, [])

  const sendWeather = useCallback((weather: WeatherMode) => {
    channelRef.current?.postMessage({ type: 'weather', sessionId, weather, ts: Date.now() } satisfies WorldPacket)
  }, [sessionId])

  const sendActivity = useCallback((activity: WorldActivity) => {
    channelRef.current?.postMessage({ type: 'activity', sessionId, activity, ts: Date.now() } satisfies WorldPacket)
  }, [sessionId])

  return { peers, sendChat, sendInteraction, sendWeather, sendActivity }
}
