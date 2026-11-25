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
const groupsByIndex = []

function presenceFor(index) {
  const group = groups[index % groups.length]
  groupsByIndex[index] = group.zoneId
  const lane = Math.floor(index / groups.length)
  const id = `load-${index}-${Date.now()}`
  return {
    sessionId: id,
    player: {
      id,
      name: `Load ${index}`,
      color: '#315f56',
      position: { x: group.x + lane * 1.2, y: 0, z: group.z + lane * 0.8 },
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
      position: { x: group.x + lane * 1.2 + 0.8, y: 0, z: group.z + lane * 0.8 + 0.6 },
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
      socket.send(JSON.stringify({ type: 'presence', presence }))
      resolve(socket)
    })
    socket.on('message', raw => {
      const packet = JSON.parse(raw.toString())
      if (packet.type === 'world-meta') latestMeta.set(index, packet.meta)
      if (packet.type === 'presence') peers.get(index)?.add(packet.presence.sessionId)
    })
    socket.on('error', reject)
    clients.push(socket)
  })
}

try {
  await Promise.all(Array.from({ length: clientCount }, (_, index) => openClient(index)))
  await new Promise(resolve => setTimeout(resolve, 1800))
  const health = await fetch(healthUrl).then(response => response.json())
  const expectedPerClient = Math.ceil(clientCount / groups.length) - 1
  for (let index = 0; index < clientCount; index++) {
    const meta = latestMeta.get(index)
    if (!meta || meta.totalPlayers !== clientCount) {
      throw new Error(`Client ${index} saw ${meta?.totalPlayers ?? 0} players instead of ${clientCount}.`)
    }
    const visible = [...peers.get(index)]
    if (visible.length !== expectedPerClient) {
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
  console.log(JSON.stringify({
    ok: true,
    clients: clientCount,
    interestRadius: health.limits.interestRadius,
    groups: groups.length,
    visiblePeersPerClient: expectedPerClient,
    activeZones: health.activeZones,
    packetsDropped: health.telemetry.packetsDropped,
    slowClientsClosed: health.telemetry.slowClientsClosed,
  }, null, 2))
} finally {
  for (const socket of clients) socket.close()
}
