import { randomUUID, randomBytes } from 'node:crypto'

const token = () => randomBytes(24).toString('base64url')
const minute = 60_000

const species = new Set(['Rabbit', 'Fox', 'Bear', 'Chubby', 'Calico', 'Boo', 'Wisp', 'Bunny', 'Axolotl', 'Bitsy', 'Fish'])
const accessories = new Set(['Knit hat', 'Bow', 'Round glasses', 'Soft scarf', 'Red scarf', 'Star clip', 'None'])
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const bounded = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback

function cleanPet(pet) {
  if (!pet || typeof pet.name !== 'string' || !pet.name.trim() || !species.has(pet.species) || !color(pet.color)) throw new Error('Invalid companion')
  const parts = {}
  for (const key of ['head', 'body', 'belly', 'ears', 'muzzle', 'tail', 'cheeks', 'pillow', 'accent', 'fish', 'eyes']) {
    const value = pet.parts?.[key]
    if (value && ['solid', 'vertical', 'horizontal'].includes(value.mode) && color(value.c1) && color(value.c2)) {
      parts[key] = { mode: value.mode, c1: value.c1, c2: value.c2 }
    }
  }
  return {
    name: pet.name.trim().slice(0, 24), species: pet.species, color: pet.color,
    accessory: accessories.has(pet.accessory) ? pet.accessory : 'None',
    accessoryColor: color(pet.accessoryColor) ? pet.accessoryColor : undefined,
    accessoryPos: { x: bounded(pet.accessoryPos?.x, -1, 1, 0), y: bounded(pet.accessoryPos?.y, 0, 1, 0.75) },
    size: bounded(pet.size, 0.7, 1.4, 1), pronouns: 'they / them',
    traits: [0, 1, 2, 3].map(i => bounded(pet.traits?.[i], 0, 100, 50)), parts,
  }
}

export function createParkDateHandler() {
  const rooms = new Map()
  return (request, response) => {

    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Type', 'application/json')
    const send = (status, body) => { response.statusCode = status; response.end(JSON.stringify(body)) }
    if (request.method !== 'POST' || request.headers['content-type'] !== 'application/json') return send(405, {})
    const chunks = []
    let byteCount = 0
    request.on('data', chunk => {
      byteCount += chunk.length
      if (byteCount > 8192) { if (!response.writableEnded) send(413, {}); return }
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (response.writableEnded) return
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        const now = Date.now()
        for (const [id, room] of rooms) if (room.expires <= now) rooms.delete(id)
        const player = () => ({ pet: cleanPet(data.pet), token: token(), seen: now })
        if (data.action === 'create') {
          if (rooms.size >= 256) return send(503, {})
          const room = { id: randomUUID(), invite: token(), players: [player()], moves: 0, closed: false, expires: now + 10 * minute }
          rooms.set(room.id, room)
          return send(200, { id: room.id, invite: room.invite, token: room.players[0].token })
        }
        const room = rooms.get(data.id)
        if (!room || room.closed) return send(410, {})
        if (data.action === 'join') {
          if (room.players.length !== 1 || data.invite !== room.invite) return send(410, {})
          const guest = player()
          room.invite = ''
          room.players.push(guest)
          room.players[0].seen = now
          room.expires = now + 30 * minute
          return send(200, { id: room.id, token: guest.token })
        }
        const index = room.players.findIndex(p => p.token === data.token)
        if (index === -1) return send(403, {})
        if (data.action === 'leave') {
          rooms.delete(room.id)
          return send(200, {})
        }
        if (room.players.length === 2 && room.players.some(p => p.seen < now - 2 * minute)) {
          rooms.delete(room.id)
          return send(410, {})
        }
        room.players[index].seen = now
        if (data.action === 'pass') {
          if (room.players.length !== 2 || room.moves >= 6 || data.moves !== room.moves || room.moves % 2 !== index) return send(409, {})
          room.moves++
        } else if (data.action !== 'status') return send(400, {})
        return send(200, {
          peer: room.players[1 - index]?.pet ?? null,
          moves: room.moves,
          ownTurn: room.players.length === 2 && room.moves < 6 && room.moves % 2 === index,
        })
      } catch { return send(400, {}) }
    })
  }
}
