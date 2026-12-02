import { WebSocket } from 'ws'

const endpoint = process.env.WORLD_WS_URL || 'ws://127.0.0.1:8787/world'
const healthUrl = process.env.WORLD_HEALTH_URL || 'http://127.0.0.1:8787/health'
const clientCount = Number(process.env.WORLD_LOAD_CLIENTS || 24)
const groups = [
  { zoneId: 'plaza', x: 0, z: 6 },
  { zoneId: 'sunrise-terrace', x: 56, z: 8 },
  { zoneId: 'lavender-farm', x: -56, z: 4 },
]
const clients = []
const latestMeta = new Map()
const peers = new Map()
const presences = new Map()
const groupsByIndex = []
let deltaPackets = 0

function presenceFor(index) {
  const group = groups[index % groups.length]
  groupsByIndex[index] = group.zoneId
  const lane = Math.floor(index / groups.length)
  const laneX = (lane % 8) * 1.2
  const laneZ = Math.floor(lane / 8) * 1.2
  const id = `load-${index}-${Date.now()}`
  return {
    sessionId: id,
    player: {
      id,
      name: `Load ${index}`,
      color: '#315f56',
      position: { x: group.x + laneX, y: 0, z: group.z + laneZ },
      rotation: 0,
      zoneId: group.zoneId,
      action: 'idle',
    },
    pet: {
      id: `pet-${id}`,
      ownerId: id,
      ownerName: `Load ${index}`,
      custom: {
        name: `Pet ${index}`,
        species: 'Chubby',
        color: '#e8e4de',
        accessory: 'Bow',
        accessoryPos: { x: 0.7, y: 0.9 },
        size: 0.86,
        pronouns: 'they / them',
        traits: [50, 50, 50, 50],
        parts: {},
      },
      position: { x: group.x + laneX + 0.8, y: 0, z: group.z + laneZ + 0.6 },
      rotation: 0,
      zoneId: group.zoneId,
      mood: 'happy',
      action: 'idle',
      allowPetting: true,
      wellbeing: {
        fullness: 70,
        energy: 70,
        mood: 'happy',
        sleeping: false,
        canPlay: true,
        canFetch: true,
        readiness: 70,
        speedMultiplier: 1,
        followDistance: 1.5,
        wanderRadius: 2,
        sociability: 50,
        curiosity: 50,
        independence: 50,
        energyTrait: 50,
      },
    },
    weather: 'day',
    sentAt: Date.now(),
  }
}

function openClient(index) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint)
    const timeout = setTimeout(() => reject(new Error(`Client ${index} did not open.`)), 8000)
    peers.set(index, new Set())
    socket.on('open', () => {
      clearTimeout(timeout)
      const presence = presenceFor(index)
      presences.set(index, presence)
      socket.send(JSON.stringify({ type: 'presence', presence }))
      resolve(socket)
    })
    socket.on('message', raw => {
      const packet = JSON.parse(raw.toString())
      if (packet.type === 'world-meta') latestMeta.set(index, packet.meta)
      if (packet.type === 'presence') peers.get(index)?.add(packet.presence.sessionId)
      if (packet.type === 'presence-delta') deltaPackets += 1
      if (packet.type === 'leave') peers.get(index)?.delete(packet.sessionId)
    })
    socket.on('error', reject)
    clients.push(socket)
  })
}

async function waitForWorldPopulation(expected, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const converged = Array.from({ length: clientCount }, (_, index) => latestMeta.get(index)?.totalPlayers)
      .every(total => total === expected)
    if (converged) return
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  const observed = Array.from({ length: clientCount }, (_, index) => latestMeta.get(index)?.totalPlayers ?? 0)
  throw new Error(`World population did not converge to ${expected}: ${observed.join(',')}`)
}

try {
  await Promise.all(Array.from({ length: clientCount }, (_, index) => openClient(index)))
  await waitForWorldPopulation(clientCount, 8000)
  await new Promise(resolve => setTimeout(resolve, 350))
  for (let index = 0; index < clientCount; index++) {
    const presence = presences.get(index)
    if (!presence) continue
    presence.player.position.x += 0.15
    presence.pet.position.x += 0.15
    presence.sentAt = Date.now()
    clients[index].send(JSON.stringify({ type: 'presence', presence }))
  }
  await new Promise(resolve => setTimeout(resolve, 900))
  const health = await fetch(healthUrl).then(response => response.json())
  for (let index = 0; index < clientCount; index++) {
    const meta = latestMeta.get(index)
    if (!meta || meta.totalPlayers !== clientCount) {
      throw new Error(`Client ${index} saw ${meta?.totalPlayers ?? 0} players instead of ${clientCount}.`)
    }
    const expectedPerClient = Math.min(
      groupsByIndex.filter(zoneId => zoneId === groupsByIndex[index]).length - 1,
      health.limits.maxVisibleSessions,
    )
    const visible = [...peers.get(index)]
    if (visible.length > expectedPerClient || visible.length < Math.min(expectedPerClient, health.limits.maxVisibleSessions)) {
      const visibleIndexes = visible.map(id => Number(id.split('-')[1])).sort((a, b) => a - b)
      throw new Error(`Client ${index} in ${groupsByIndex[index]} saw ${visible.length} nearby peers ${visibleIndexes.join(',')}; expected ${expectedPerClient}.`)
    }
  }
  if (health.players !== clientCount || health.activeZones !== groups.length) {
    throw new Error(`Health snapshot mismatch: ${JSON.stringify(health)}`)
  }
  if (!Number.isInteger(health.telemetry?.packetsDropped) || !Number.isInteger(health.telemetry?.slowClientsClosed)) {
    throw new Error(`Backpressure telemetry is missing: ${JSON.stringify(health.telemetry)}`)
  }
  if (deltaPackets < clientCount || health.telemetry.presenceDeltaOut < clientCount) {
    throw new Error(`Presence delta was not exercised under load: client=${deltaPackets}, server=${health.telemetry.presenceDeltaOut}`)
  }
  const interestQueries = health.telemetry.interestQueries ?? 0
  const interestCandidates = health.telemetry.interestCandidates ?? 0
  const averageInterestCandidates = interestQueries ? interestCandidates / interestQueries : clientCount
  if (interestQueries < clientCount || averageInterestCandidates > clientCount * 0.85) {
    throw new Error(`Interest index did not reduce candidate scans: queries=${interestQueries}, averageCandidates=${averageInterestCandidates.toFixed(1)}, clients=${clientCount}`)
  }
  const duplicateSessionId = `guard-${Date.now()}`
  const guardPresence = presenceFor(clientCount + 3)
  groupsByIndex.length = clientCount
  guardPresence.sessionId = duplicateSessionId
  guardPresence.player.id = duplicateSessionId
  guardPresence.pet.id = `pet-${duplicateSessionId}`
  guardPresence.pet.ownerId = duplicateSessionId
  if (clientCount + 2 > health.limits.maxClients) {
    for (let index = 0; index < 2; index++) {
      clients[index]?.close()
      clients[index] = null
    }
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  const openSocket = () => new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint)
    const timer = setTimeout(() => reject(new Error('Guard socket did not open.')), 5000)
    socket.on('open', () => { clearTimeout(timer); resolve(socket) })
    socket.on('error', reject)
  })
  const firstSessionSocket = await openSocket()
  const duplicateSessionSocket = await openSocket()
  const takeoverClosed = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Previous session owner was not replaced.')), 5000)
    firstSessionSocket.on('close', code => { clearTimeout(timer); resolve(code) })
  })
  firstSessionSocket.send(JSON.stringify({ type: 'presence', presence: guardPresence }))
  await new Promise(resolve => setTimeout(resolve, 150))
  duplicateSessionSocket.send(JSON.stringify({ type: 'presence', presence: guardPresence }))
  const takeoverCloseCode = await takeoverClosed
  duplicateSessionSocket.close()
  if (takeoverCloseCode !== 1008) throw new Error(`Previous session owner closed with unexpected code ${takeoverCloseCode}`)
  console.log(JSON.stringify({
    ok: true,
    clients: clientCount,
    interestRadius: health.limits.interestRadius,
    groups: groups.length,
    visiblePeersPerClient: Array.from(new Set(groupsByIndex.map(zoneId => Math.min(
      groupsByIndex.filter(candidate => candidate === zoneId).length - 1,
      health.limits.maxVisibleSessions,
    )))),
    activeZones: health.activeZones,
    presenceDeltaPackets: deltaPackets,
    presenceDeltasOut: health.telemetry.presenceDeltaOut,
    interestQueries,
    averageInterestCandidates: Number(averageInterestCandidates.toFixed(1)),
    bytesIn: health.telemetry.bytesIn,
    bytesOut: health.telemetry.bytesOut,
    packetsDropped: health.telemetry.packetsDropped,
    slowClientsClosed: health.telemetry.slowClientsClosed,
    sessionTakeoverVerified: true,
  }, null, 2))
} finally {
  for (const socket of clients) socket?.close()
}
