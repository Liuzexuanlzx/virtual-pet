import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { createAuthService } from './auth-service.mjs'
import { createAuthStore } from './auth-store.mjs'
import { loadWorldCollisionAuthority } from './world-collision.mjs'
import { MAP_TRAVEL_RADIUS, travelPointFor } from './world-travel.mjs'
import { canPetSwim, swimAreaAt } from './world-water.mjs'
import { petCollisionRadius, PLAYER_COLLISION_RADIUS } from './actor-collision.mjs'
import { normalizePlayerName, sanctionIsActive } from './moderation.mjs'
import { createParkDateHandler } from './park-date.mjs'
import { handleAiHttp } from './ai-relay.mjs'

const collisionAuthority = loadWorldCollisionAuthority()
const handleParkDate = createParkDateHandler()

const authStore = await createAuthStore({
  dataDir: process.env.AUTH_DATA_DIR || 'server-data',
  connectionString: process.env.DATABASE_URL,
  autoMigrate: process.env.AUTH_AUTO_MIGRATE !== 'false',
})
const authService = await createAuthService({
  store: authStore,
  env: process.env,
  onSessionsRevoked: async (userId, authSessionHash) => {
    for (const client of clients.values()) {
      if (client.accountUserId !== userId) continue
      if (authSessionHash && client.authSessionHash !== authSessionHash) continue
      client.socket.close(4001, 'Account session ended')
    }
  },
  onModerationAction: async payload => {
    await applyModerationAction(payload)
  },
})

const PORT = Number(process.env.WORLD_SERVER_PORT || 8787)
const MAX_CLIENTS = Number(process.env.WORLD_MAX_CLIENTS || 64)
const MAX_MESSAGE_BYTES = 48_000
const MAX_MESSAGES_PER_SECOND = 24
const WORLD_LIMIT = 86
const INTEREST_RADIUS = Number(process.env.WORLD_INTEREST_RADIUS || 42)
const MAX_VISIBLE_SESSIONS = Math.max(4, Number(process.env.WORLD_INTEREST_SESSIONS || 20))
const CHAT_RADIUS = 24
const INTERACTION_RADIUS = 8
const CHAT_COOLDOWN_MS = 700
const INTERACTION_COOLDOWN_MS = 350
const PRESENCE_STALE_MS = 12_000
const MAX_SOCKET_BUFFER_BYTES = 256 * 1024
const SPATIAL_CELL_SIZE = Math.max(8, INTEREST_RADIUS)
const MAX_PLAYER_SPEED = Number(process.env.WORLD_MAX_PLAYER_SPEED || 9)
const MAX_PET_SPEED = Number(process.env.WORLD_MAX_PET_SPEED || 10)
const MAX_JUMP_HEIGHT = Number(process.env.WORLD_MAX_JUMP_HEIGHT || 2.2)
const MOVEMENT_GRACE = 1.4
const MAX_TELEPORT_DISTANCE = 160
const TELEPORT_COOLDOWN_MS = 8000
const DROPPABLE_PACKET_TYPES = new Set(['presence', 'presence-delta', 'world-meta'])
const ALLOWED_ACTIONS = new Set(['idle', 'walk', 'run', 'jump', 'wave', 'pet', 'play', 'fetch', 'sleep', 'sit', 'dance', 'cheer', 'point', 'throw', 'trick'])
const ALLOWED_MOODS = new Set(['happy', 'sleepy', 'excited'])
const ALLOWED_WEATHER = new Set(['day', 'sunset', 'rain', 'night'])
const RELEASE = process.env.WORLD_RELEASE || 'development'
const RESERVED_GUEST_NAMES = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'system', 'official', 'support',
  'virtualpet', 'virtualpetworld', 'developer', 'dev', 'staff', 'owner', 'host',
  'gamemaster', 'gameadmin', 'security', 'trustandsafety', 'helpdesk', 'staffteam',
])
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
  interestQueries: 0,
  interestCandidates: 0,
  interestLimited: 0,
  movementClamped: 0,
  collisionCorrections: 0,
  dynamicCollisionCorrections: 0,
  verticalCorrections: 0,
  unknownZonesRejected: 0,
  teleportsAccepted: 0,
  teleportsRejected: 0,
  chatRateLimited: 0,
  interactionRateLimited: 0,
  nearbyQueries: 0,
  nearbyCandidates: 0,
  authenticatedConnections: 0,
  mutedMessagesBlocked: 0,
  moderationEnforcements: 0,
  sessionTakeovers: 0,
}

class PresenceSpatialIndex {
  constructor(cellSize, targetSessions) {
    this.cellSize = cellSize
    this.targetSessions = targetSessions
    this.entries = new Map()
    this.buckets = new Map()
    this.zones = new Map()
  }

  cellKey(x, z) {
    return `${Math.floor(x / this.cellSize)}:${Math.floor(z / this.cellSize)}`
  }

  cellsAround(x, z, radius) {
    const minX = Math.floor((x - radius) / this.cellSize)
    const maxX = Math.floor((x + radius) / this.cellSize)
    const minZ = Math.floor((z - radius) / this.cellSize)
    const maxZ = Math.floor((z + radius) / this.cellSize)
    const keys = []
    for (let gridX = minX; gridX <= maxX; gridX++) {
      for (let gridZ = minZ; gridZ <= maxZ; gridZ++) keys.push(`${gridX}:${gridZ}`)
    }
    return keys
  }

  upsert(sessionId, presence) {
    this.remove(sessionId)
    const position = presence.player.position
    const zoneId = presence.player.zoneId
    const key = this.cellKey(position.x, position.z)
    const targetIds = [presence.player.id, presence.pet.id]
    const entry = { key, zoneId, x: position.x, z: position.z, targetIds }
    this.entries.set(sessionId, entry)
    if (!this.buckets.has(key)) this.buckets.set(key, new Set())
    this.buckets.get(key).add(sessionId)
    if (!this.zones.has(zoneId)) this.zones.set(zoneId, new Set())
    this.zones.get(zoneId).add(sessionId)
    for (const targetId of targetIds) this.targetSessions.set(targetId, sessionId)
  }

  remove(sessionId) {
    const entry = this.entries.get(sessionId)
    if (!entry) return
    this.entries.delete(sessionId)
    const bucket = this.buckets.get(entry.key)
    bucket?.delete(sessionId)
    if (bucket?.size === 0) this.buckets.delete(entry.key)
    const zone = this.zones.get(entry.zoneId)
    zone?.delete(sessionId)
    if (zone?.size === 0) this.zones.delete(entry.zoneId)
    for (const targetId of entry.targetIds) {
      if (this.targetSessions.get(targetId) === sessionId) this.targetSessions.delete(targetId)
    }
  }

  interestCandidates(presence) {
    const position = presence.player.position
    const candidates = new Set(this.zones.get(presence.player.zoneId) ?? [])
    for (const key of this.cellsAround(position.x, position.z, this.cellSize)) {
      for (const sessionId of this.buckets.get(key) ?? []) candidates.add(sessionId)
    }
    telemetry.interestQueries += 1
    telemetry.interestCandidates += candidates.size
    return candidates
  }

  nearbySessions(position, radius) {
    const candidates = new Set()
    for (const key of this.cellsAround(position.x, position.z, radius)) {
      for (const sessionId of this.buckets.get(key) ?? []) candidates.add(sessionId)
    }
    telemetry.nearbyQueries += 1
    telemetry.nearbyCandidates += candidates.size
    return candidates
  }
}

const clients = new Map()
const sessionClients = new Map()
const presenceBySession = new Map()
const targetSessionById = new Map()
const spatialIndex = new PresenceSpatialIndex(SPATIAL_CELL_SIZE, targetSessionById)
const interactionLocks = new Map()
const movementBySession = new Map()
const activeModerationSanctions = new Map()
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
    activeSanctions: activeModerationSanctions.size,
    weather: worldWeather,
    activity: expireActivity(),
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    release: RELEASE,
    limits: {
      maxClients: MAX_CLIENTS,
      interestRadius: INTEREST_RADIUS,
      maxVisibleSessions: MAX_VISIBLE_SESSIONS,
      interactionRadius: INTERACTION_RADIUS,
      maxPlayerSpeed: MAX_PLAYER_SPEED,
      maxPetSpeed: MAX_PET_SPEED,
      maxJumpHeight: MAX_JUMP_HEIGHT,
      teleportDistance: MAX_TELEPORT_DISTANCE,
      teleportCooldownMs: TELEPORT_COOLDOWN_MS,
      authoritativeCollision: collisionAuthority.status(),
    },
    telemetry,
    auth: authService.status(),
  }
}

function metricsSnapshot() {
  const health = healthSnapshot()
  const lines = [
    '# HELP virtual_pet_clients Current connected websocket clients.',
    '# TYPE virtual_pet_clients gauge',
    `virtual_pet_clients ${health.clients}`,
    '# HELP virtual_pet_players Current presence sessions.',
    '# TYPE virtual_pet_players gauge',
    `virtual_pet_players ${health.players}`,
    '# HELP virtual_pet_active_zones Current zones with presence.',
    '# TYPE virtual_pet_active_zones gauge',
    `virtual_pet_active_zones ${health.activeZones}`,
    '# HELP virtual_pet_uptime_seconds World server uptime.',
    '# TYPE virtual_pet_uptime_seconds gauge',
    `virtual_pet_uptime_seconds ${health.uptimeSeconds}`,
  ]
  for (const [name, value] of Object.entries(health.telemetry)) {
    if (!Number.isFinite(value)) continue
    lines.push(`virtual_pet_telemetry_${name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)} ${value}`)
  }
  for (const [name, value] of Object.entries(health.auth.telemetry)) {
    if (!Number.isFinite(value)) continue
    lines.push(`virtual_pet_auth_${name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)} ${value}`)
  }
  lines.push(`virtual_pet_account_users ${health.auth.users || 0}`)
  lines.push(`virtual_pet_account_sessions ${health.auth.sessions || 0}`)
  lines.push(`virtual_pet_auth_required_for_world ${health.auth.authRequiredForWorld ? 1 : 0}`)
  lines.push(`virtual_pet_release_info{release="${RELEASE.replace(/[\\"]/g, '')}"} 1`)
  return `${lines.join('\n')}\n`
}

const httpServer = createServer((request, response) => {
  void routeHttp(request, response)
})

async function routeHttp(request, response) {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`)
  if (url.pathname === '/api/park-date') return handleParkDate(request, response)
  if (await handleAiHttp(request, response, url.pathname)) return
  if (await authService.handleHttp(request, response, url.pathname, url)) return
  if (url.pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end(JSON.stringify(healthSnapshot()))
    return
  }
  if (url.pathname === '/metrics') {
    response.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8', 'cache-control': 'no-store' })
    response.end(metricsSnapshot())
    return
  }
  response.writeHead(404, { 'content-type': 'text/plain' })
  response.end('Virtual Pet world server')
}

const wss = new WebSocketServer({
  server: httpServer,
  path: '/world',
  maxPayload: MAX_MESSAGE_BYTES,
  verifyClient: ({ req }, done) => {
    const requestUrl = new URL(req.url || '/world', `http://${req.headers.host || 'localhost'}`)
    const ticket = authService.verifyWsTicket(requestUrl.searchParams.get('ticket'))
    if (authService.authRequiredForWorld && !ticket) {
      done(false, 401, 'Sign in is required for the shared world.')
      return
    }
    req.virtualPetAuth = ticket
    done(true)
  },
})

function sendPayload(socket, payload, packetType) {
  if (socket.readyState !== WebSocket.OPEN) return false
  if (socket.bufferedAmount > MAX_SOCKET_BUFFER_BYTES) {
    if (DROPPABLE_PACKET_TYPES.has(packetType)) {
      telemetry.packetsDropped += 1
      return false
    }
    telemetry.slowClientsClosed += 1
    socket.close(1013, 'Client is too slow')
    return false
  }
  socket.send(payload)
  telemetry.packetsOut += 1
  telemetry.bytesOut += Buffer.byteLength(payload)
  return true
}

function safeSend(socket, packet) {
  return sendPayload(socket, JSON.stringify(packet), packet.type)
}

function broadcast(packet, except = null) {
  const payload = JSON.stringify(packet)
  for (const client of clients.values()) {
    if (client.socket !== except) sendPayload(client.socket, payload, packet.type)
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

function safeGuestName(value) {
  const clean = Array.from(normalizeText(value, 24).normalize('NFKC'))
    .filter(character => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127 && !(code >= 0x200b && code <= 0x200d) && code !== 0x2060 && code !== 0xfeff
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  const normalized = clean.toLowerCase().replace(/[^a-z0-9]/g, '')
  return !normalized || RESERVED_GUEST_NAMES.has(normalized) ? 'Guest' : clean
}

function normalizePresence(raw) {
  const presence = raw && typeof raw === 'object' ? raw : null
  if (!presence || typeof presence.sessionId !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(presence.sessionId)) return null
  const player = presence.player
  const pet = presence.pet
  if (!player || !pet || typeof player.id !== 'string' || typeof pet.id !== 'string') return null
  const playerPosition = normalizeVector(player.position)
  const petPosition = normalizeVector(pet.position)
  if (!playerPosition || !petPosition) return null
  if (!pet.custom || typeof pet.custom !== 'object' || typeof pet.custom.name !== 'string') return null
  if (player.id !== presence.sessionId || pet.id !== `pet-${presence.sessionId}` || pet.ownerId !== presence.sessionId) return null

  const playerName = safeGuestName(player.name)
  const petOwnerName = safeGuestName(pet.ownerName || playerName)
  return {
    ...presence,
    sessionId: presence.sessionId,
    player: {
      ...player,
      id: normalizeText(player.id, 64),
      name: playerName,
      color: /^#[0-9a-f]{6}$/i.test(player.color) ? player.color : '#315f56',
      position: playerPosition,
      rotation: Number.isFinite(Number(player.rotation)) ? Number(player.rotation) : 0,
      zoneId: normalizeText(player.zoneId, 48) || 'plaza',
      action: ALLOWED_ACTIONS.has(player.action) ? player.action : 'idle',
      seatedSeatId: typeof player.seatedSeatId === 'string' ? normalizeText(player.seatedSeatId, 96) : null,
    },
    pet: {
      ...pet,
      id: normalizeText(pet.id, 64),
      ownerId: normalizeText(pet.ownerId, 64),
      ownerName: petOwnerName,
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

function clampTravel(from, to, maxDistance) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const distance = Math.hypot(dx, dz)
  if (distance <= maxDistance || distance < 0.001) return { ...to }
  const scale = maxDistance / distance
  return { ...to, x: from.x + dx * scale, z: from.z + dz * scale }
}

const DYNAMIC_COLLISION_SKIN = 0.015
const DYNAMIC_QUERY_RADIUS = 4

function stablePairDirection(sessionId, otherSessionId) {
  return sessionId.localeCompare(otherSessionId) <= 0 ? 1 : -1
}

function resolveDynamicActorCollision(sessionId, position, radius, kind) {
  const next = { ...position }
  let corrected = false
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    for (const otherSession of spatialIndex.nearbySessions({ x: next.x, z: next.z }, DYNAMIC_QUERY_RADIUS)) {
      if (otherSession === sessionId) continue
      const other = presenceBySession.get(otherSession)
      if (!other) continue
      const candidates = [
        { kind: 'player', position: other.player.position, radius: PLAYER_COLLISION_RADIUS },
        { kind: 'pet', position: other.pet.position, radius: petCollisionRadius(other?.pet?.custom) },
      ]
      for (const candidate of candidates) {
        const verticalGap = Math.abs(next.y - candidate.position.y)
        if (kind === 'player' && candidate.kind === 'player' && verticalGap > 1.1) continue
        if ((kind === 'pet' || candidate.kind === 'pet') && verticalGap > 0.72) continue
        let dx = next.x - candidate.position.x
        let dz = next.z - candidate.position.z
        let distance = Math.hypot(dx, dz)
        const minDistance = radius + candidate.radius + DYNAMIC_COLLISION_SKIN
        if (distance >= minDistance) continue
        if (distance < 0.001) {
          dx = stablePairDirection(sessionId, otherSession)
          dz = 0
          distance = 1
        }
        const scale = minDistance / distance
        next.x = candidate.position.x + dx * scale
        next.z = candidate.position.z + dz * scale
        moved = true
        corrected = true
      }
    }
    if (!moved) break
  }
  return { position: next, corrected }
}

function applyAuthoritativeCollision(next) {
  const seated = Boolean(next.player.seatedSeatId)
  const playerStatic = collisionAuthority.resolve(next.player.position, PLAYER_COLLISION_RADIUS, { ignoreKinds: seated ? ['bench', 'structure'] : [] })
  const petRadius = petCollisionRadius(next?.pet?.custom)
  const swimmer = canPetSwim(next.pet.custom.species)
  const petStatic = collisionAuthority.resolve(next.pet.position, petRadius, { swimmer })
  const playerDynamic = seated
    ? { position: playerStatic.position, corrected: false }
    : resolveDynamicActorCollision(next.sessionId, playerStatic.position, PLAYER_COLLISION_RADIUS, 'player')
  const petDynamic = resolveDynamicActorCollision(next.sessionId, petStatic.position, petRadius, 'pet')
  const playerResult = collisionAuthority.resolve(playerDynamic.position, PLAYER_COLLISION_RADIUS, { ignoreKinds: seated ? ['bench', 'structure'] : [] })
  const petResult = collisionAuthority.resolve(petDynamic.position, petRadius, { swimmer })
  const playerGround = collisionAuthority.surfaceHeightAt(playerResult.position.x, playerResult.position.z)
  const petGround = Math.max(collisionAuthority.surfaceHeightAt(petResult.position.x, petResult.position.z),
    swimmer ? swimAreaAt(petResult.position.x, petResult.position.z)?.y ?? 0 : 0)
  const playerY = Math.max(playerGround, Math.min(playerResult.position.y, playerGround + MAX_JUMP_HEIGHT))
  const petY = Math.max(petGround, Math.min(petResult.position.y, petGround + 0.45))
  const verticalCorrected = playerY !== playerResult.position.y || petY !== petResult.position.y
  const dynamicCorrected = playerDynamic.corrected || petDynamic.corrected
  const collisionCorrected = playerStatic.corrected || petStatic.corrected || dynamicCorrected || playerResult.corrected || petResult.corrected || verticalCorrected
  if (dynamicCorrected) telemetry.dynamicCollisionCorrections += 1
  if (verticalCorrected) telemetry.verticalCorrections += 1
  if (collisionCorrected) telemetry.collisionCorrections += 1
  return {
    collisionCorrected,
    presence: {
      ...next,
      player: { ...next.player, position: { ...playerResult.position, y: playerY } },
      pet: { ...next.pet, position: { ...petResult.position, y: petY } },
    },
  }
}

function zoneTeleportAllowed(previous, next) {
  if (!previous || previous.player.zoneId === next.player.zoneId) return true
  if (!collisionAuthority.isKnownZone(next.player.zoneId)) return false
  const zone = collisionAuthority.zones.find(candidate => candidate.id === next.player.zoneId)
  if (!zone) return true
  return Math.hypot(next.player.position.x - zone.center.x, next.player.position.z - zone.center.z) <= zone.radius + 18
}

function applyMovementEnvelope(previous, next, now, travelPoiId) {
  const collision = applyAuthoritativeCollision(next)
  const resolvedNext = collision.presence
  if (!previous) {
    const zoneId = collisionAuthority.isKnownZone(resolvedNext.player.zoneId)
      ? resolvedNext.player.zoneId
      : collisionAuthority.zoneAt(resolvedNext.player.position.x, resolvedNext.player.position.z) || 'plaza'
    movementBySession.set(resolvedNext.sessionId, { at: now, lastTeleportAt: 0 })
    return {
      presence: {
        ...resolvedNext,
        player: { ...resolvedNext.player, zoneId },
        pet: { ...resolvedNext.pet, zoneId },
      },
      corrected: collision.collisionCorrected || zoneId !== next.player.zoneId,
      reason: collision.collisionCorrected ? 'collision' : zoneId !== next.player.zoneId ? 'zone' : null,
    }
  }
  const movement = movementBySession.get(next.sessionId) || { at: now, lastTeleportAt: 0 }
  const elapsed = Math.max(0.05, Math.min(3, (now - movement.at) / 1000))
  const playerDistance = pointDistance(previous.player.position, resolvedNext.player.position)
  const petDistance = pointDistance(previous.pet.position, resolvedNext.pet.position)
  const playerLimit = MAX_PLAYER_SPEED * elapsed + MOVEMENT_GRACE
  const petLimit = MAX_PET_SPEED * elapsed + MOVEMENT_GRACE * 1.5
  if (playerDistance <= playerLimit && petDistance <= petLimit) {
    movement.at = now
    movementBySession.set(next.sessionId, movement)
    return { presence: resolvedNext, corrected: collision.collisionCorrected, reason: collision.collisionCorrected ? 'collision' : null }
  }
  const zoneChanged = previous.player.zoneId !== resolvedNext.player.zoneId
  const travelPoint = travelPointFor(travelPoiId)
  const mapTravelAllowed = travelPoint
    && !next.player.seatedSeatId
    && collisionAuthority.isKnownZone(next.player.zoneId)
    && zoneTeleportAllowed(previous, resolvedNext)
    && pointDistance(next.player.position, travelPoint) <= MAP_TRAVEL_RADIUS
    && pointDistance(next.player.position, next.pet.position) <= 6
  const zoneTravelAllowed = zoneChanged && playerDistance <= MAX_TELEPORT_DISTANCE
    && now - movement.lastTeleportAt >= TELEPORT_COOLDOWN_MS && zoneTeleportAllowed(previous, resolvedNext)
  if (mapTravelAllowed || zoneTravelAllowed) {
    movement.at = now
    movement.lastTeleportAt = now
    movementBySession.set(next.sessionId, movement)
    telemetry.teleportsAccepted += 1
    return { presence: resolvedNext, corrected: collision.collisionCorrected, reason: collision.collisionCorrected ? 'collision' : null }
  }
  telemetry.movementClamped += 1
  if (zoneChanged) {
    telemetry.teleportsRejected += 1
    if (!collisionAuthority.isKnownZone(resolvedNext.player.zoneId) || !zoneTeleportAllowed(previous, resolvedNext)) telemetry.unknownZonesRejected += 1
  }
  movement.at = now
  movementBySession.set(next.sessionId, movement)
  return {
    corrected: true,
    reason: zoneChanged ? 'teleport' : 'speed',
    presence: {
      ...resolvedNext,
      player: {
        ...resolvedNext.player,
        position: clampTravel(previous.player.position, resolvedNext.player.position, playerLimit),
        zoneId: previous.player.zoneId,
      },
      pet: {
        ...resolvedNext.pet,
        position: clampTravel(previous.pet.position, resolvedNext.pet.position, petLimit),
        zoneId: previous.pet.zoneId,
      },
    },
  }
}

function withinInterest(a, b) {
  return pointDistance(a.player.position, b.player.position) <= INTEREST_RADIUS
}

function clientTargetKey(client) {
  const presence = client.sessionId ? presenceBySession.get(client.sessionId) : null
  return normalizePlayerName(presence?.player.name || '')
}

function sanctionsForClient(client, type = null, now = Date.now()) {
  const targetKey = clientTargetKey(client)
  if (!targetKey) return []
  return [...activeModerationSanctions.values()].filter(sanction => (
    sanction.targetKey === targetKey &&
    (!type || sanction.type === type) &&
    sanctionIsActive(sanction, now)
  ))
}

function sendModerationState(client, sanction) {
  if (!client?.socket || !sanction) return
  safeSend(client.socket, {
    type: 'moderation-state',
    sanctionType: sanction.type,
    reason: sanction.reason,
    expiresAt: sanction.expiresAt,
  })
}

async function refreshModerationSanctions() {
  try {
    const sanctions = await authService.getActiveSanctions()
    activeModerationSanctions.clear()
    for (const sanction of sanctions) {
      if (sanctionIsActive(sanction)) activeModerationSanctions.set(sanction.id, sanction)
    }
  } catch (error) {
    console.error('[moderation] sanction refresh failed:', error?.message || error)
  }
}

async function applyModerationAction({ action, report, sanction }) {
  if (sanction && action !== 'revoke-sanction') activeModerationSanctions.set(sanction.id, sanction)
  if (sanction && action === 'revoke-sanction') activeModerationSanctions.delete(sanction.id)
  if (action !== 'kick' && action !== 'ban') return
  const targetKey = normalizePlayerName(report?.targetName)
  const targetSessionId = typeof report?.evidence?.targetSessionId === 'string' ? report.evidence.targetSessionId : ''
  if (!targetKey && !targetSessionId) return
  for (const client of clients.values()) {
    const sessionMatch = Boolean(targetSessionId && client.sessionId === targetSessionId)
    const nameMatch = Boolean(targetKey && clientTargetKey(client) === targetKey)
    if (!sessionMatch && !nameMatch) continue
    telemetry.moderationEnforcements += 1
    safeSend(client.socket, {
      type: 'moderation-enforced',
      action,
      reason: report?.reason || '',
      expiresAt: sanction?.expiresAt || null,
    })
    client.socket.close(1008, action === 'ban' ? 'Meadow access is banned' : 'Removed by a moderator')
  }
}

function removeOwnedSession(client, exceptSocket = null) {
  if (!client?.sessionId) return false
  const owner = sessionClients.get(client.sessionId)
  if (owner && owner.id !== client.id) {
    client.sessionId = null
    return false
  }
  removeSession(client.sessionId, exceptSocket)
  client.sessionId = null
  return true
}

function removeSession(sessionId, exceptSocket = null) {
  if (!sessionId) return
  spatialIndex.remove(sessionId)
  presenceBySession.delete(sessionId)
  movementBySession.delete(sessionId)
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
  if (!known && !targetClient.observedSessions.has(presence.sessionId)) {
    const targetPresence = presenceBySession.get(targetClient.sessionId)
    if (targetPresence && targetClient.observedSessions.size >= MAX_VISIBLE_SESSIONS) {
      let farthestSession = null
      let farthestDistance = -1
      for (const sessionId of targetClient.observedSessions) {
        const otherPresence = presenceBySession.get(sessionId)
        if (!otherPresence) continue
        const distance = pointDistance(targetPresence.player.position, otherPresence.player.position)
        if (distance > farthestDistance) {
          farthestDistance = distance
          farthestSession = sessionId
        }
      }
      const candidateDistance = pointDistance(targetPresence.player.position, presence.player.position)
      if (!farthestSession || candidateDistance >= farthestDistance) return false
      targetClient.observedSessions.delete(farthestSession)
      safeSend(targetClient.socket, { type: 'leave', sessionId: farthestSession })
    }
  }
  const sent = safeSend(targetClient.socket, known ? presenceDelta(presence) : { type: 'presence', presence })
  if (sent) {
    if (known) telemetry.presenceDeltaOut += 1
    else telemetry.fullPresenceOut += 1
    targetClient.observedSessions.add(presence.sessionId)
  }
}

function syncInterest(sourceSession, previousPresence) {
  const sourceClient = sessionClients.get(sourceSession)
  const sourcePresence = presenceBySession.get(sourceSession)
  if (!sourceClient || !sourcePresence) return
  const candidates = spatialIndex.interestCandidates(sourcePresence)
  const selected = []
  for (const otherSession of candidates) {
    if (otherSession === sourceSession) continue
    const otherClient = sessionClients.get(otherSession)
    const otherPresence = presenceBySession.get(otherSession)
    if (!otherClient || !otherPresence || !withinInterest(sourcePresence, otherPresence)) continue
    selected.push({ otherSession, distance: pointDistance(sourcePresence.player.position, otherPresence.player.position) })
  }
  selected.sort((left, right) => left.distance - right.distance)
  if (selected.length > MAX_VISIBLE_SESSIONS) telemetry.interestLimited += selected.length - MAX_VISIBLE_SESSIONS
  const selectedSessions = new Set(selected.slice(0, MAX_VISIBLE_SESSIONS).map(candidate => candidate.otherSession))
  // Free outgoing slots before adding equally distant replacement peers.
  for (const otherSession of [...sourceClient.observedSessions]) {
    if (selectedSessions.has(otherSession)) continue
    sourceClient.observedSessions.delete(otherSession)
    safeSend(sourceClient.socket, { type: 'leave', sessionId: otherSession })
  }
  for (const otherSession of selectedSessions) {
    if (!sourceClient.observedSessions.has(otherSession)) {
      sendPresence(sourceClient, presenceBySession.get(otherSession), false)
    }
  }
  // Each recipient independently decides whether the sender fits in its view.
  for (const { otherSession } of selected) {
    const otherClient = sessionClients.get(otherSession)
    sendPresence(otherClient, sourcePresence, otherClient.observedSessions.has(sourceSession))
  }
  if (previousPresence && pointDistance(previousPresence.player.position, sourcePresence.player.position) > 0) {
    for (const otherSession of spatialIndex.nearbySessions(previousPresence.player.position, INTEREST_RADIUS)) {
      const otherPresence = presenceBySession.get(otherSession)
      if (!otherPresence || withinInterest(sourcePresence, otherPresence)) continue
      const otherClient = sessionClients.get(otherSession)
      if (!otherClient?.observedSessions.delete(sourceSession)) continue
      safeSend(otherClient.socket, { type: 'leave', sessionId: sourceSession })
    }
  }
}

function broadcastNearby(packet, sourceSession, radius = CHAT_RADIUS, except = null) {
  const sourcePresence = presenceBySession.get(sourceSession)
  const payload = JSON.stringify(packet)
  if (!sourcePresence) {
    for (const client of clients.values()) {
      if (client.socket !== except) sendPayload(client.socket, payload, packet.type)
    }
    return
  }
  for (const sessionId of spatialIndex.nearbySessions(sourcePresence.player.position, radius)) {
    const targetClient = sessionClients.get(sessionId)
    const targetPresence = presenceBySession.get(sessionId)
    if (!targetClient || targetClient.socket === except || !targetPresence) continue
    if (pointDistance(sourcePresence.player.position, targetPresence.player.position) <= radius) {
      sendPayload(targetClient.socket, payload, packet.type)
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

wss.on('connection', (socket, request) => {
  telemetry.connectionsTotal += 1
  const ticketAuth = request.virtualPetAuth || null
  if (ticketAuth) telemetry.authenticatedConnections += 1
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
    lastChatAt: 0,
    lastInteractionAt: 0,
    messagesThisSecond: 0,
    secondStartedAt: Date.now(),
    alive: true,
    observedSessions: new Set(),
    accountUserId: ticketAuth?.userId || null,
    expectedSessionId: ticketAuth?.sessionId || null,
    authSessionHash: ticketAuth?.authSessionHash || null,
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

    let packet
    try { packet = JSON.parse(raw.toString()) } catch {
      telemetry.invalidMessages += 1
      return
    }
    if (!packet || typeof packet !== 'object' || typeof packet.type !== 'string') {
      telemetry.invalidMessages += 1
      return
    }
    if (client.messagesThisSecond > MAX_MESSAGES_PER_SECOND) {
      // Presence is replaceable state and is already bounded by payload and
      // socket-buffer limits. Never disconnect a player merely because a
      // reconnect or visibility change produced a short presence burst.
      if (packet.type !== 'presence') {
        telemetry.rateLimited += 1
        socket.close(1008, 'Rate limit exceeded')
        return
      }
    }

    if (packet.type === 'presence') {
      const incomingPresence = normalizePresence(packet.presence)
      if (!incomingPresence) {
        telemetry.invalidMessages += 1
        return
      }
      const incomingKey = normalizePlayerName(incomingPresence.player.name)
      const banned = [...activeModerationSanctions.values()].find(sanction => (
        sanction.type === 'ban' && sanction.targetKey === incomingKey && sanctionIsActive(sanction)
      ))
      if (banned) {
        telemetry.moderationEnforcements += 1
        safeSend(socket, {
          type: 'moderation-enforced',
          action: 'ban',
          reason: banned.reason,
          expiresAt: banned.expiresAt,
        })
        socket.close(1008, 'Meadow access is banned')
        return
      }
      if (client.expectedSessionId && incomingPresence.sessionId !== client.expectedSessionId) {
        telemetry.invalidMessages += 1
        safeSend(socket, { type: 'session-rejected', message: 'This authenticated session is bound to another account.' })
        socket.close(1008, 'Authenticated session mismatch')
        return
      }
      const existingClient = sessionClients.get(incomingPresence.sessionId)
      if (existingClient && existingClient.socket !== socket) {
        telemetry.sessionTakeovers += 1
        safeSend(existingClient.socket, {
          type: 'session-rejected',
          message: 'This meadow session resumed in another connection.',
        })
        existingClient.socket.close(1008, 'Session resumed in another connection')
        removeSession(incomingPresence.sessionId, existingClient.socket)
      }
      if (client.sessionId && client.sessionId !== incomingPresence.sessionId) {
        removeOwnedSession(client, socket)
        client.observedSessions.clear()
      }
      client.sessionId = incomingPresence.sessionId
      client.lastPresenceAt = now
      const previousPresence = presenceBySession.get(incomingPresence.sessionId)
      const movementResult = applyMovementEnvelope(previousPresence, incomingPresence, now, packet.travelPoiId)
      const presence = movementResult.presence
      sessionClients.set(presence.sessionId, client)
      presenceBySession.set(presence.sessionId, presence)
      spatialIndex.upsert(presence.sessionId, presence)
      if (movementResult.corrected) {
        safeSend(socket, {
          type: 'movement-correction',
          player: presence.player.position,
          pet: presence.pet.position,
          zoneId: presence.player.zoneId,
          reason: movementResult.reason || 'speed',
        })
      }
      syncInterest(presence.sessionId, previousPresence)
      return
    }

    if (packet.type === 'leave') {
      if (packet.sessionId === client.sessionId) removeOwnedSession(client, socket)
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
      const mute = sanctionsForClient(client, 'mute')[0]
      if (mute) {
        telemetry.mutedMessagesBlocked += 1
        sendModerationState(client, mute)
        return
      }
      const message = packet.message
      if (!message?.id || typeof message.text !== 'string' || message.text.length > 100) {
        telemetry.invalidMessages += 1
        return
      }
      if (now - client.lastChatAt < CHAT_COOLDOWN_MS) {
        telemetry.chatRateLimited += 1
        return
      }
      client.lastChatAt = now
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
      if (now - client.lastInteractionAt < INTERACTION_COOLDOWN_MS) {
        telemetry.interactionRateLimited += 1
        reject(socket, interaction, 'Give the meadow a moment before another interaction.')
        return
      }
      client.lastInteractionAt = now
      const senderPresence = presenceBySession.get(client.sessionId)
      const targetOwnerSession = targetSessionById.get(interaction.targetId)
      const targetOwnerPresence = targetOwnerSession ? presenceBySession.get(targetOwnerSession) : null
      if (senderPresence && targetOwnerPresence) {
        const targetPosition = targetOwnerPresence.player.id === interaction.targetId
          ? targetOwnerPresence.player.position
          : targetOwnerPresence.pet.position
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
    removeOwnedSession(client, socket)
    broadcastWorldMeta()
  })

  socket.on('error', () => {
    clients.delete(client.id)
  })
})

void refreshModerationSanctions()
const moderationRefreshTimer = setInterval(() => { void refreshModerationSanctions() }, 30_000)
moderationRefreshTimer.unref()

const metaTimer = setInterval(broadcastWorldMeta, 1000)
metaTimer.unref()

const activityTimer = setInterval(expireActivity, 1000)
activityTimer.unref()

const authCleanupTimer = setInterval(() => {
  void authService.cleanup().catch(error => console.error('[auth] cleanup failed:', error?.message || error))
}, 6 * 60 * 60 * 1000)
authCleanupTimer.unref()
void authService.cleanup().catch(error => console.error('[auth] startup cleanup failed:', error?.message || error))

const maintenanceTimer = setInterval(() => {
  const now = Date.now()
  for (const [targetId, lock] of interactionLocks) {
    if (lock.until <= now) interactionLocks.delete(targetId)
  }
  for (const client of clients.values()) {
    if (client.sessionId && client.lastPresenceAt && now - client.lastPresenceAt > PRESENCE_STALE_MS) {
      removeOwnedSession(client, client.socket)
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

httpServer.on('error', error => {
  if (error?.code === 'EADDRINUSE') {
    console.error(`World server port ${PORT} is already in use. Stop the old process or set WORLD_SERVER_PORT.`)
  } else if (error?.code === 'EACCES') {
    console.error(`World server is not allowed to bind port ${PORT}. Use a port above 1024 or grant permission.`)
  } else {
    console.error('World server failed to start:', error?.message || error)
  }
  process.exit(1)
})

httpServer.listen(PORT, process.env.WORLD_SERVER_HOST || '0.0.0.0', () => {
  console.log(`Virtual Pet world server listening on ws://localhost:${PORT}/world`)
  console.log(`Health check: http://localhost:${PORT}/health`)
  const authStatus = authService.status()
  console.log(`Accounts: ${authStatus.storage}; email=${authStatus.emailEnabled}; github=${authStatus.githubEnabled}; worldAuthRequired=${authStatus.authRequiredForWorld}`)
})

function shutdown() {
  clearInterval(metaTimer)
  clearInterval(moderationRefreshTimer)
  clearInterval(activityTimer)
  clearInterval(maintenanceTimer)
  clearInterval(authCleanupTimer)
  for (const client of clients.values()) client.socket.close(1001, 'Server shutting down')
  httpServer.close(() => { void authService.close().finally(() => process.exit(0)) })
  setTimeout(() => process.exit(1), 1500).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
