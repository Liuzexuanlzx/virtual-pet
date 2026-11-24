import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'

const PORT = Number(process.env.WORLD_SERVER_PORT || 8787)
const MAX_CLIENTS = Number(process.env.WORLD_MAX_CLIENTS || 32)
const MAX_MESSAGE_BYTES = 48_000
const MAX_MESSAGES_PER_SECOND = 60

const clients = new Map()
const presenceBySession = new Map()
const interactionLocks = new Map()
let worldWeather = 'day'
let worldActivity = null

const httpServer = createServer((request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end(JSON.stringify({
      ok: true,
      clients: clients.size,
      weather: worldWeather,
      activity: worldActivity,
      uptime: process.uptime(),
    }))
    return
  }
  response.writeHead(404, { 'content-type': 'text/plain' })
  response.end('Virtual Pet world server')
})

const wss = new WebSocketServer({ server: httpServer, path: '/world', maxPayload: MAX_MESSAGE_BYTES })

function safeSend(socket, packet) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(packet))
}

function broadcast(packet, except = null) {
  for (const { socket } of clients.values()) {
    if (socket !== except) safeSend(socket, packet)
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
  if (clients.size >= MAX_CLIENTS) {
    safeSend(socket, { type: 'server-full' })
    socket.close(1013, 'World is full')
    return
  }

  const client = {
    id: crypto.randomUUID(),
    socket,
    sessionId: null,
    messagesThisSecond: 0,
    secondStartedAt: Date.now(),
    alive: true,
  }
  clients.set(client.id, client)
  socket.on('pong', () => { client.alive = true })

  safeSend(socket, {
    type: 'snapshot',
    peers: [...presenceBySession.values()],
    weather: worldWeather,
    activity: worldActivity,
  })

  socket.on('message', raw => {
    const now = Date.now()
    if (now - client.secondStartedAt >= 1000) {
      client.secondStartedAt = now
      client.messagesThisSecond = 0
    }
    client.messagesThisSecond += 1
    if (client.messagesThisSecond > MAX_MESSAGES_PER_SECOND) {
      socket.close(1008, 'Rate limit exceeded')
      return
    }

    let packet
    try { packet = JSON.parse(raw.toString()) } catch { return }
    if (!packet || typeof packet !== 'object') return

    if (packet.type === 'presence') {
      const presence = packet.presence
      if (!presence?.sessionId || !presence.player?.id || !presence.pet?.ownerId) return
      client.sessionId = presence.sessionId
      presence.sentAt = now
      presenceBySession.set(presence.sessionId, presence)
      broadcast({ type: 'presence', presence }, socket)
      return
    }

    if (packet.type === 'leave') {
      if (packet.sessionId) {
        presenceBySession.delete(packet.sessionId)
        broadcast({ type: 'leave', sessionId: packet.sessionId }, socket)
      }
      return
    }

    if (packet.type === 'chat') {
      const message = packet.message
      if (!message?.id || typeof message.text !== 'string' || message.text.length > 100) return
      broadcast({ type: 'chat', message: { ...message, text: message.text.slice(0, 100), ts: now } }, socket)
      return
    }

    if (packet.type === 'interaction') {
      const interaction = packet.interaction
      if (!interaction?.id || !interaction.targetId) return
      const current = interactionLocks.get(interaction.targetId)
      if (current && current.until > now && current.id !== interaction.id) {
        reject(socket, interaction, 'That companion is already sharing a moment with someone else.')
        return
      }
      interactionLocks.set(interaction.targetId, {
        id: interaction.id,
        until: now + Math.min(5000, Math.max(500, Number(interaction.duration) || 1600)),
      })
      broadcast({
        type: 'interaction',
        interaction: { ...interaction, ts: now },
      }, socket)
      return
    }

    if (packet.type === 'weather') {
      if (!['day', 'sunset', 'rain', 'night'].includes(packet.weather)) return
      worldWeather = packet.weather
      broadcast({ type: 'weather', sessionId: packet.sessionId, weather: worldWeather, ts: now }, socket)
      return
    }

    if (packet.type === 'activity') {
      const activity = packet.activity
      if (!activity || activity.id !== 'fetch') return
      worldActivity = activity
      broadcast({ type: 'activity', sessionId: packet.sessionId, activity, ts: now }, socket)
    }
  })

  socket.on('close', () => {
    clients.delete(client.id)
    if (client.sessionId) {
      presenceBySession.delete(client.sessionId)
      broadcast({ type: 'leave', sessionId: client.sessionId }, socket)
    }
  })

  socket.on('error', () => {
    clients.delete(client.id)
  })
})

setInterval(() => {
  const now = Date.now()
  for (const [targetId, lock] of interactionLocks) {
    if (lock.until <= now) interactionLocks.delete(targetId)
  }
  for (const client of clients.values()) {
    if (!client.alive) {
      client.socket.terminate()
      continue
    }
    client.alive = false
    client.socket.ping()
  }
}, 15_000).unref()

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Virtual Pet world server listening on ws://localhost:${PORT}/world`)
  console.log(`Health check: http://localhost:${PORT}/health`)
})

function shutdown() {
  for (const { socket } of clients.values()) socket.close(1001, 'Server shutting down')
  httpServer.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 1500).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
