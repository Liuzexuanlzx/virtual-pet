import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'

const PORT = Number(process.env.WORLD_SERVER_PORT || 8787)
const MAX_CLIENTS = Number(process.env.WORLD_MAX_CLIENTS || 64)
const MAX_MESSAGE_BYTES = 48_000
const MAX_MESSAGES_PER_SECOND = 24
const WORLD_LIMIT = 70
const INTEREST_RADIUS = Number(process.env.WORLD_INTEREST_RADIUS || 42)
const CHAT_RADIUS = 24
const INTERACTION_RADIUS = 8
const PRESENCE_STALE_MS = 12_000
const MAX_SOCKET_BUFFER_BYTES = 256 * 1024
const DROPPABLE_PACKET_TYPES = new Set(['presence', 'presence-delta', 'world-meta'])
const ALLOWED_ACTIONS = new Set(['idle', 'walk', 'run', 'wave', 'pet', 'play', 'fetch', 'sleep', 'dance', 'cheer', 'point', 'throw', 'trick'])
const ALLOWED_MOODS = new Set(['happy', 'sleepy', 'excited'])
const ALLOWED_WEATHER = new Set(['day', 'sunset', 'rain', 'night'])
const startedAt = Date.now()
const telemetry = {
  connectionsTotal: 0,
  messagesIn: 0,
  invalidMessages: 0,
  rateLimited: 0,
  bytesIn: 0,
  bytesOut: 0,
  packetsOut: 0,
  fullPresenceOut: 0,
  presenceDeltaOut: 0,
  packetsDropped: 0,
  slowClientsClosed: 0,
}

const clients = new Map()
const sessionClients = new Map()
const presenceBySession = new Map()
const interactionLocks = new Map()
let worldWeather = 'day'
let worldActivity = null

function expireActivity() {
  if (worldActivity?.active && Number(worldActivity.endsAt) <= Date.now()) {
    worldActivity = { ...worldActivity, active: false }
  }
  return worldActivity
}

function worldMeta() {
  const zones = new Set()
  for (const presence of presenceBySession.values()) {
    if (presence.player?.zoneId) zones.add(presence.player.zoneId)
  }
  return {
    totalPlayers: presenceBySession.size,
    activeZones: zones.size,
    serverTime: Date.now(),
  }
}

function healthSnapshot() {
  return {
    ok: true,
    clients: clients.size,
    players: presenceBySession.size,
    activeZones: worldMeta().activeZones,
    weather: worldWeather,
    activity: expireActivity(),
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    limits: {
      maxClients: MAX_CLIENTS,
      interestRadius: INTEREST_RADIUS,
      interactionRadius: INTERACTION_RADIUS,
    },
    telemetry,
  }
}

const httpServer = createServer((request, response) => {
  if (request.url === '/health' || request.url === '/metrics') {
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end(JSON.stringify(healthSnapshot()))
    return
  }
  response.writeHead(404, { 'content-type': 'text/plain' })
  response.end('Virtual Pet world server')
})

const wss = new WebSocketServer({ server: httpServer, path: '/world', maxPayload: MAX_MESSAGE_BYTES })

function safeSend(socket, packet) {
  if (socket.readyState !== WebSocket.OPEN) return false
  if (socket.bufferedAmount > MAX_SOCKET_BUFFER_BYTES) {
    if (DROPPABLE_PACKET_TYPES.has(packet.type)) {
      telemetry.packetsDropped += 1
      return false
    }
    telemetry.slowClientsClosed += 1
    socket.close(1013, 'Client is too slow')
    return false
  }
  const payload = JSON.stringify(packet)
  socket.send(payload)
  telemetry.packetsOut += 1
  telemetry.bytesOut += Buffer.byteLength(payload)
  return true
}

function broadcast(packet, except = null) {
  for (const client of clients.values()) {
    if (client.socket !== except) safeSend(client.socket, packet)
  }
}

function broadcastWorldMeta() {
  broadcast({ type: 'world-meta', meta: worldMeta() })
}

function normalizeVector(value) {
  if (!value || typeof value !== 'object') return null
  const x = Number(value.x)
  const y = Number(value.y)
  const z = Number(value.z)
  if (![x, y, z].every(Number.isFinite)) return null
  if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT || Math.abs(y) > 12) return null
  return { x, y, z }
}

function normalizeText(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit) : ''
}

function normalizePresence(raw) {
  const presence = raw && typeof raw === 'object' ? raw : null
  if (!presence || typeof presence.sessionId !== 'string' || presence.sessionId.length > 64) return null
  const player = presence.player
  const pet = presence.pet
  if (!player || !pet || typeof player.id !== 'string' || typeof pet.id !== 'string') return null
  const playerPosition = normalizeVector(player.position)
  const petPosition = normalizeVector(pet.position)
  if (!playerPosition || !petPosition) return null
  if (!pet.custom || typeof pet.custom !== 'object' || typeof pet.custom.name !== 'string') return null

  return {
    ...presence,
    sessionId: presence.sessionId,
    player: {
      ...player,
      id: normalizeText(player.id, 64),
      name: normalizeText(player.name, 24) || 'Guest',
      color: /^#[0-9a-f]{6}$/i.test(player.color) ? player.color : '#315f56',
      position: playerPosition,
      rotation: Number.isFinite(Number(player.rotation)) ? Number(player.rotation) : 0,
      zoneId: normalizeText(player.zoneId, 48) || 'plaza',
      action: ALLOWED_ACTIONS.has(player.action) ? player.action : 'idle',
    },
    pet: {
      ...pet,
      id: normalizeText(pet.id, 64),
      ownerId: normalizeText(pet.ownerId, 64),
      ownerName: normalizeText(pet.ownerName, 24) || 'Guest',
      position: petPosition,
      rotation: Number.isFinite(Number(pet.rotation)) ? Number(pet.rotation) : 0,
      zoneId: normalizeText(pet.zoneId, 48) || 'plaza',
      mood: ALLOWED_MOODS.has(pet.mood) ? pet.mood : 'happy',
      action: ALLOWED_ACTIONS.has(pet.action) ? pet.action : 'idle',
      allowPetting: pet.allowPetting !== false,
      custom: {
        ...pet.custom,
        name: normalizeText(pet.custom.name, 24) || 'Companion',
        species: normalizeText(pet.custom.species, 24) || 'Chubby',
        color: /^#[0-9a-f]{6}$/i.test(pet.custom.color) ? pet.custom.color : '#e8e4de',
      },
    },
    weather: ALLOWED_WEATHER.has(presence.weather) ? presence.weather : 'day',
    sentAt: Date.now(),
  }
}

function pointDistance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

function withinInterest(a, b) {
  return a.player.zoneId === b.player.zoneId || pointDistance(a.player.position, b.player.position) <= INTEREST_RADIUS
}

function removeSession(sessionId, exceptSocket = null) {
  if (!sessionId) return
  presenceBySession.delete(sessionId)
  sessionClients.delete(sessionId)
  for (const client of clients.values()) {
    if (client.socket !== exceptSocket && client.observedSessions.delete(sessionId)) {
      safeSend(client.socket, { type: 'leave', sessionId })
    }
  }
  broadcastWorldMeta()
}

function presenceDelta(presence) {
  return {
    type: 'presence-delta',
    sessionId: presence.sessionId,
    player: {
      position: presence.player.position,
      rotation: presence.player.rotation,
      zoneId: presence.player.zoneId,
      action: presence.player.action,
    },
    pet: {
      position: presence.pet.position,
      rotation: presence.pet.rotation,
      zoneId: presence.pet.zoneId,
      mood: presence.pet.mood,
      action: presence.pet.action,
      allowPetting: presence.pet.allowPetting,
    },
    weather: presence.weather,
    sentAt: presence.sentAt,
  }
}

function sendPresence(targetClient, presence, known) {
  const sent = safeSend(targetClient.socket, known ? presenceDelta(presence) : { type: 'presence', presence })
  if (sent) {
    if (known) telemetry.presenceDeltaOut += 1
    else telemetry.fullPresenceOut += 1
  }
  targetClient.observedSessions.add(presence.sessionId)
}

function syncInterest(sourceSession) {
  const sourceClient = sessionClients.get(sourceSession)
  const sourcePresence = presenceBySession.get(sourceSession)
  if (!sourceClient || !sourcePresence) return
  for (const otherClient of clients.values()) {
    const otherSession = otherClient.sessionId
    if (!otherSession || otherSession === sourceSession) continue
    const otherPresence = presenceBySession.get(otherSession)
    if (!otherPresence) continue
    if (withinInterest(sourcePresence, otherPresence)) {
      sendPresence(otherClient, sourcePresence, otherClient.observedSessions.has(sourceSession))
      if (!sourceClient.observedSessions.has(otherSession)) {
        sendPresence(sourceClient, otherPresence, false)
      }
    } else {
      if (sourceClient.observedSessions.delete(otherSession)) {
        safeSend(sourceClient.socket, { type: 'leave', sessionId: otherSession })
      }
      if (otherClient.observedSessions.delete(sourceSession)) {
        safeSend(otherClient.socket, { type: 'leave', sessionId: sourceSession })
      }
    }
  }
}

function broadcastNearby(packet, sourceSession, radius = CHAT_RADIUS, except = null) {
  const sourcePresence = presenceBySession.get(sourceSession)
  for (const client of clients.values()) {
    if (client.socket === except) continue
    const presence = presenceBySession.get(client.sessionId)
    if (!presence) continue
    if (!sourcePresence || pointDistance(sourcePresence.player.position, presence.player.position) <= radius) {
      safeSend(client.socket, packet)
    }
  }
}

function reject(socket, interaction, reason) {
  safeSend(socket, {
    type: 'interaction-rejected',
    interactionId: interaction.id,
    targetId: interaction.targetId,
    reason,
  })
}

wss.on('connection', socket => {
  telemetry.connectionsTotal += 1
  if (clients.size >= MAX_CLIENTS) {
    safeSend(socket, { type: 'server-full', message: 'The shared meadow is full. Try again shortly.' })
    socket.close(1013, 'World is full')
    return
  }

  const client = {
    id: randomUUID(),
    socket,
    sessionId: null,
    lastPresenceAt: 0,
    messagesThisSecond: 0,
    secondStartedAt: Date.now(),
    alive: true,
    observedSessions: new Set(),
  }
  clients.set(client.id, client)
  socket.on('pong', () => { client.alive = true })

  safeSend(socket, {
    type: 'snapshot',
    peers: [],
    weather: worldWeather,
    activity: expireActivity(),
    meta: worldMeta(),
  })
  broadcastWorldMeta()

  socket.on('message', raw => {
    telemetry.messagesIn += 1
    telemetry.bytesIn += raw.length
    const now = Date.now()
    if (now - client.secondStartedAt >= 1000) {
      client.secondStartedAt = now
      client.messagesThisSecond = 0
    }
    client.messagesThisSecond += 1
    if (client.messagesThisSecond > MAX_MESSAGES_PER_SECOND) {
      telemetry.rateLimited += 1
      socket.close(1008, 'Rate limit exceeded')
      return
    }

    let packet
    try { packet = JSON.parse(raw.toString()) } catch {
      telemetry.invalidMessages += 1
      return
    }
    if (!packet || typeof packet !== 'object' || typeof packet.type !== 'string') {
      telemetry.invalidMessages += 1
      return
    }

    if (packet.type === 'presence') {
      const presence = normalizePresence(packet.presence)
      if (!presence) {
        telemetry.invalidMessages += 1
        return
      }
      if (client.sessionId && client.sessionId !== presence.sessionId) {
        removeSession(client.sessionId, socket)
        client.observedSessions.clear()
      }
      client.sessionId = presence.sessionId
      client.lastPresenceAt = now
      sessionClients.set(presence.sessionId, client)
      presenceBySession.set(presence.sessionId, presence)
      syncInterest(presence.sessionId)
      return
    }

    if (packet.type === 'leave') {
      if (packet.sessionId === client.sessionId) removeSession(client.sessionId, socket)
      return
    }

    if (!client.sessionId) return

    if (packet.type === 'presence-request') {
      const targetSession = normalizeText(packet.targetSessionId, 64)
      const targetPresence = presenceBySession.get(targetSession)
      const selfPresence = presenceBySession.get(client.sessionId)
      if (targetPresence && selfPresence && withinInterest(selfPresence, targetPresence)) {
        sendPresence(client, targetPresence, false)
      }
      return
    }

    if (packet.type === 'chat') {
      const message = packet.message
      if (!message?.id || typeof message.text !== 'string' || message.text.length > 100) {
        telemetry.invalidMessages += 1
        return
      }
      const safeMessage = {
        ...message,
        id: normalizeText(message.id, 96),
        fromId: client.sessionId,
        fromName: normalizeText(message.fromName, 24) || 'Guest',
        text: message.text.trim().slice(0, 100),
        channel: message.channel === 'world' ? 'world' : 'nearby',
        zoneId: normalizeText(message.zoneId, 48) || 'plaza',
        ts: now,
      }
      if (!safeMessage.text) return
      if (safeMessage.channel === 'world') broadcast({ type: 'chat', message: safeMessage }, socket)
      else broadcastNearby({ type: 'chat', message: safeMessage }, client.sessionId, CHAT_RADIUS, socket)
      return
    }

    if (packet.type === 'interaction') {
      const interaction = packet.interaction
      if (!interaction?.id || !interaction.targetId) {
        telemetry.invalidMessages += 1
        return
      }
      if (interaction.fromId !== client.sessionId && interaction.fromId !== `pet-${client.sessionId}`) return
      const senderPresence = presenceBySession.get(client.sessionId)
      let targetPresence = null
      for (const presence of presenceBySession.values()) {
        if (presence.player.id === interaction.targetId || presence.pet.id === interaction.targetId) {
          targetPresence = presence
          break
        }
      }
      if (senderPresence && targetPresence) {
        const targetPosition = targetPresence.player.id === interaction.targetId
          ? targetPresence.player.position
          : targetPresence.pet.position
        if (pointDistance(senderPresence.player.position, targetPosition) > INTERACTION_RADIUS) {
          reject(socket, interaction, 'Move closer before interacting with that companion.')
          return
        }
      }
      const current = interactionLocks.get(interaction.targetId)
      if (current && current.until > now && current.id !== interaction.id) {
        reject(socket, interaction, 'That companion is already sharing a moment with someone else.')
        return
      }
      interactionLocks.set(interaction.targetId, {
        id: interaction.id,
        until: now + Math.min(5000, Math.max(500, Number(interaction.duration) || 1600)),
      })
      broadcastNearby({
        type: 'interaction',
        interaction: { ...interaction, ts: now },
      }, client.sessionId, INTEREST_RADIUS, socket)
      return
    }

    if (packet.type === 'weather') {
      if (!ALLOWED_WEATHER.has(packet.weather)) return
      worldWeather = packet.weather
      broadcast({ type: 'weather', sessionId: client.sessionId, weather: worldWeather, ts: now }, socket)
      return
    }

    if (packet.type === 'activity') {
      const activity = packet.activity
      if (!activity || activity.id !== 'fetch') return
      worldActivity = activity
      broadcast({ type: 'activity', sessionId: client.sessionId, activity, ts: now }, socket)
    }
  })

  socket.on('close', () => {
    clients.delete(client.id)
    if (client.sessionId) removeSession(client.sessionId, socket)
    broadcastWorldMeta()
  })

  socket.on('error', () => {
    clients.delete(client.id)
  })
})

const metaTimer = setInterval(broadcastWorldMeta, 1000)
metaTimer.unref()

const activityTimer = setInterval(expireActivity, 1000)
activityTimer.unref()

const maintenanceTimer = setInterval(() => {
  const now = Date.now()
  for (const [targetId, lock] of interactionLocks) {
    if (lock.until <= now) interactionLocks.delete(targetId)
  }
  for (const client of clients.values()) {
    if (client.sessionId && client.lastPresenceAt && now - client.lastPresenceAt > PRESENCE_STALE_MS) {
      removeSession(client.sessionId, client.socket)
      client.sessionId = null
      client.socket.close(1001, 'Presence timed out')
      continue
    }
    if (!client.alive) {
      client.socket.terminate()
      continue
    }
    client.alive = false
    client.socket.ping()
  }
}, 15_000)
maintenanceTimer.unref()

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Virtual Pet world server listening on ws://localhost:${PORT}/world`)
  console.log(`Health check: http://localhost:${PORT}/health`)
})

function shutdown() {
  clearInterval(metaTimer)
  clearInterval(activityTimer)
  clearInterval(maintenanceTimer)
  for (const client of clients.values()) client.socket.close(1001, 'Server shutting down')
  httpServer.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 1500).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
