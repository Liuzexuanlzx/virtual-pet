import { WebSocket } from 'ws'

const endpoint = process.env.WORLD_WS_URL || 'ws://127.0.0.1:8787/world'
const healthUrl = process.env.WORLD_HEALTH_URL || 'http://127.0.0.1:8787/health'

function presence(id, name, x, zoneId = 'plaza', y = 0, action = 'idle', z = 6) {
  return {
    sessionId: id,
    player: {
      id,
      name,
      color: '#315f56',
      position: { x, y, z },
      rotation: 0,
      zoneId,
      action,
    },
    pet: {
      id: `pet-${id}`,
      ownerId: id,
      ownerName: name,
      custom: { name: `Pet ${name}`, species: 'Chubby', color: '#e8e4de', accessory: 'Bow', accessoryPos: { x: 0.7, y: 0.9 }, size: 0.86, pronouns: 'they / them', traits: [50, 50, 50, 50], parts: {} },
      position: { x: x + 1, y: 0, z: z + 0.5 },
      rotation: 0,
      zoneId,
      mood: 'happy',
      action: 'idle',
      allowPetting: true,
    },
    weather: 'day',
    sentAt: Date.now(),
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint)
    const timer = setTimeout(() => reject(new Error('Movement test socket did not open.')), 5000)
    socket.on('open', () => { clearTimeout(timer); resolve(socket) })
    socket.on('error', reject)
  })
}

const sessionA = `move-a-${Date.now()}`
const sessionB = `move-b-${Date.now()}`
const socketA = await connect()
const socketB = await connect()
let dynamicSocketA = null
let dynamicSocketB = null
const observedA = []
const corrections = []
const interactionRejections = []
const observedGuestNames = []
socketA.on('message', raw => {
  const packet = JSON.parse(raw.toString())
  if (packet.type === 'movement-correction') corrections.push(packet)
  if (packet.type === 'interaction-rejected') interactionRejections.push(packet)
})
socketB.on('message', raw => {
  const packet = JSON.parse(raw.toString())
  if (packet.type === 'presence') observedGuestNames.push(packet.presence.player.name)
  if (packet.type === 'presence' && packet.presence.sessionId === sessionA) observedA.push(packet.presence)
  if (packet.type === 'presence-delta' && packet.sessionId === sessionA) observedA.push(packet)
})
try {
  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0) }))
  socketB.send(JSON.stringify({ type: 'presence', presence: presence(sessionB, 'Watcher', 1.4) }))
  await new Promise(resolve => setTimeout(resolve, 300))
  const before = await fetch(healthUrl).then(response => response.json())

  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0.5) }))
  await new Promise(resolve => setTimeout(resolve, 250))
  const afterNormal = await fetch(healthUrl).then(response => response.json())
  if (afterNormal.telemetry.movementClamped !== before.telemetry.movementClamped) throw new Error('Normal movement was incorrectly clamped.')

  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0.5, 'plaza', 1.1, 'jump') }))
  await new Promise(resolve => setTimeout(resolve, 250))
  const jumpPacket = observedA.at(-1)
  if (jumpPacket?.player?.action !== 'jump' || jumpPacket.player.position.y < 1) {
    throw new Error(`Jump action or height was not replicated: ${JSON.stringify(jumpPacket)}`)
  }

  const beforeVertical = await fetch(healthUrl).then(response => response.json())
  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0.5, 'plaza', 8, 'jump', 6) }))
  await new Promise(resolve => setTimeout(resolve, 300))
  const afterVertical = await fetch(healthUrl).then(response => response.json())
  const verticalPacket = observedA.at(-1)
  if (afterVertical.telemetry.verticalCorrections <= beforeVertical.telemetry.verticalCorrections) {
    throw new Error('Server-side vertical movement envelope did not advance telemetry.')
  }
  if (!verticalPacket || verticalPacket.player.position.y > 2.3) {
    throw new Error(`Observer received an impossible jump height: ${JSON.stringify(verticalPacket?.player?.position)}`)
  }

  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0.4, 'plaza', 0, 'idle', 6) }))
  await new Promise(resolve => setTimeout(resolve, 1200))
  const beforeCollision = await fetch(healthUrl).then(response => response.json())
  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 0, 'plaza', 0, 'idle', 0) }))
  await new Promise(resolve => setTimeout(resolve, 350))
  const afterCollision = await fetch(healthUrl).then(response => response.json())
  const collisionPacket = observedA.at(-1)
  const collisionPosition = collisionPacket?.player?.position
  if (afterCollision.telemetry.collisionCorrections <= beforeCollision.telemetry.collisionCorrections) {
    throw new Error('Server-side static collision did not advance telemetry.')
  }
  if (!collisionPosition || Math.hypot(collisionPosition.x, collisionPosition.z) < 2.6) {
    throw new Error(`Observer received a position inside the fountain: ${JSON.stringify(collisionPosition)}`)
  }
  if (!corrections.length || corrections.at(-1).reason !== 'collision') {
    throw new Error(`Source client did not receive a collision correction: ${JSON.stringify(corrections.at(-1))}`)
  }

  socketA.send(JSON.stringify({ type: 'chat', message: { id: `chat-1-${Date.now()}`, fromName: 'Runner', text: 'First message', channel: 'nearby', zoneId: 'plaza', ts: Date.now() } }))
  socketA.send(JSON.stringify({ type: 'chat', message: { id: `chat-2-${Date.now()}`, fromName: 'Runner', text: 'Second message', channel: 'nearby', zoneId: 'plaza', ts: Date.now() } }))
  socketA.send(JSON.stringify({ type: 'interaction', interaction: { id: `interaction-1-${Date.now()}`, fromId: sessionA, fromName: 'Runner', targetId: `pet-${sessionB}`, targetName: 'Watcher pet', action: 'wave', duration: 500, ts: Date.now() } }))
  socketA.send(JSON.stringify({ type: 'interaction', interaction: { id: `interaction-2-${Date.now()}`, fromId: sessionA, fromName: 'Runner', targetId: `pet-${sessionB}`, targetName: 'Watcher pet', action: 'wave', duration: 500, ts: Date.now() } }))
  await new Promise(resolve => setTimeout(resolve, 350))
  const afterRateLimits = await fetch(healthUrl).then(response => response.json())
  if (afterRateLimits.telemetry.chatRateLimited <= afterNormal.telemetry.chatRateLimited) throw new Error('Chat cooldown telemetry did not advance.')
  if (afterRateLimits.telemetry.interactionRateLimited <= afterNormal.telemetry.interactionRateLimited || !interactionRejections.length) {
    throw new Error('Interaction cooldown did not reject the second event.')
  }

  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', 30) }))
  await new Promise(resolve => setTimeout(resolve, 350))
  const afterHack = await fetch(healthUrl).then(response => response.json())
  if (afterHack.telemetry.movementClamped <= afterNormal.telemetry.movementClamped) throw new Error('Impossible speed was not clamped.')
  const latest = observedA.at(-1)
  const observedPosition = latest?.player?.position
  if (!observedPosition || observedPosition.x > 15) throw new Error(`Observer received an unclamped teleport: ${JSON.stringify(observedPosition)}`)
  if (latest.pet.position.x > 18) throw new Error(`Observer received an unclamped pet teleport: ${JSON.stringify(latest.pet.position)}`)
  if (!corrections.length || corrections.at(-1).player.x > 15) throw new Error(`Source client did not receive an authoritative correction: ${JSON.stringify(corrections)}`)

  const identitySession = `move-identity-${Date.now()}`
  const identitySocket = await connect()
  identitySocket.send(JSON.stringify({ type: 'presence', presence: presence(identitySession, 'Admin', 2) }))
  await new Promise(resolve => setTimeout(resolve, 250))
  if (!observedGuestNames.includes('Guest')) throw new Error(`Reserved guest name was not neutralized: ${JSON.stringify(observedGuestNames)}`)
  identitySocket.close()

  socketA.send(JSON.stringify({ type: 'presence', presence: presence(sessionA, 'Runner', -38, 'sunset-hill', 0, 'idle', 36) }))
  await new Promise(resolve => setTimeout(resolve, 350))
  const afterTravel = await fetch(healthUrl).then(response => response.json())
  if (afterTravel.telemetry.teleportsAccepted <= afterHack.telemetry.teleportsAccepted) throw new Error('A zone-changing demo travel was not accepted.')

  const dynamicSessionA = `move-dynamic-a-${Date.now()}`
  const dynamicSessionB = `move-dynamic-b-${Date.now()}`
  dynamicSocketA = await connect()
  dynamicSocketB = await connect()
  const dynamicCorrections = []
  dynamicSocketA.on('message', raw => {
    const packet = JSON.parse(raw.toString())
    if (packet.type === 'movement-correction') dynamicCorrections.push(packet)
  })
  dynamicSocketA.send(JSON.stringify({ type: 'presence', presence: presence(dynamicSessionA, 'Dynamic A', 12, 'plaza', 0, 'idle', 6) }))
  await new Promise(resolve => setTimeout(resolve, 150))
  dynamicSocketB.send(JSON.stringify({ type: 'presence', presence: presence(dynamicSessionB, 'Dynamic B', 14.4, 'plaza', 0, 'idle', 6) }))
  await new Promise(resolve => setTimeout(resolve, 300))
  dynamicCorrections.length = 0
  const beforeDynamicCollision = await fetch(healthUrl).then(response => response.json())
  dynamicSocketA.send(JSON.stringify({ type: 'presence', presence: presence(dynamicSessionA, 'Dynamic A', 14.4, 'plaza', 0, 'idle', 6) }))
  await new Promise(resolve => setTimeout(resolve, 350))
  const afterDynamicCollision = await fetch(healthUrl).then(response => response.json())
  const dynamicCorrection = dynamicCorrections.at(-1)
  if (afterDynamicCollision.telemetry.dynamicCollisionCorrections <= beforeDynamicCollision.telemetry.dynamicCollisionCorrections) {
    throw new Error('Server-side dynamic collision did not advance telemetry.')
  }
  if (!dynamicCorrection || Math.hypot(dynamicCorrection.player.x - 14.4, dynamicCorrection.player.z - 6) < 0.4) {
    throw new Error(`Dynamic actor collision was not corrected: ${JSON.stringify(dynamicCorrection)}`)
  }

  console.log(JSON.stringify({
    ok: true,
    observedAfterHack: observedPosition,
    observedPetAfterHack: latest.pet.position,
    movementClamped: afterHack.telemetry.movementClamped,
    collisionCorrections: afterCollision.telemetry.collisionCorrections,
    dynamicCollisionCorrections: afterDynamicCollision.telemetry.dynamicCollisionCorrections,
    verticalCorrections: afterVertical.telemetry.verticalCorrections,
    correctionsReceived: corrections.length,
    jumpReplicated: true,
    teleportsAccepted: afterTravel.telemetry.teleportsAccepted,
    maxPlayerSpeed: afterTravel.limits.maxPlayerSpeed,
    teleportCooldownMs: afterTravel.limits.teleportCooldownMs,
    reservedNameNeutralized: true,
    chatRateLimited: afterRateLimits.telemetry.chatRateLimited,
    interactionRateLimited: afterRateLimits.telemetry.interactionRateLimited,
  }, null, 2))
} finally {
  socketA.close()
  socketB.close()
  dynamicSocketA?.close()
  dynamicSocketB?.close()
}
