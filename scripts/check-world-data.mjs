import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { WorldCollisionAuthority } from '../server/world-collision.mjs'

const bundle = await build({
  entryPoints: ['src/world/worldData.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const dataUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
const {
  WORLD_BOUNDS,
  WORLD_ZONES,
  WORLD_POIS,
  BOT_PLAYERS,
  WEATHER_LABELS,
  distance2D,
  worldToMap,
  zoneAt,
  poiById,
  playerColor,
  createChatMessage,
} = await import(dataUrl)

assert.equal(WORLD_ZONES.length, 30)
assert.equal(WORLD_POIS.length, 30)
assert.equal(BOT_PLAYERS.length, 16)
assert.deepEqual(Object.keys(WEATHER_LABELS).sort(), ['day', 'night', 'rain', 'sunset'])

const collisionManifest = JSON.parse(readFileSync(new URL('../server/world-collision-map.json', import.meta.url), 'utf8'))
assert.equal(collisionManifest.version, 1)
assert.equal(collisionManifest.bounds, WORLD_BOUNDS)
assert.deepEqual(collisionManifest.zones.map(zone => zone.id).sort(), WORLD_ZONES.map(zone => zone.id).sort())
assert.ok(collisionManifest.colliders.length >= 500, 'server collision manifest is unexpectedly sparse')
assert.ok(collisionManifest.surfaces.length >= 6, 'server collision manifest is missing walkable surfaces')
for (const collider of collisionManifest.colliders) {
  assert.ok(Number.isFinite(collider.x) && Number.isFinite(collider.z) && collider.radius > 0, 'collision entry is invalid')
  assert.ok(Math.abs(collider.x) <= WORLD_BOUNDS && Math.abs(collider.z) <= WORLD_BOUNDS, 'collision entry is out of bounds')
}
for (const surface of collisionManifest.surfaces) {
  assert.ok(Number.isFinite(surface.x) && Number.isFinite(surface.z), 'walkable surface is invalid')
  assert.ok(surface.width > 0 && surface.depth > 0 && surface.height >= 0, 'walkable surface dimensions are invalid')
}

const collisionAuthority = new WorldCollisionAuthority(collisionManifest)
const raisedSurface = collisionManifest.surfaces.find(surface => surface.height > 0.5)
assert.ok(raisedSurface, 'collision authority needs a raised surface fixture')
const raisedResolved = collisionAuthority.resolve({ x: raisedSurface.x, y: 0, z: raisedSurface.z }, 0.34)
assert.ok(raisedResolved.position.y >= raisedSurface.height - 0.001, 'collision authority did not resolve raised-surface contact')

const benchFixture = collisionManifest.colliders.find(collider => collider.kind === 'bench')
assert.ok(benchFixture, 'collision authority needs a bench fixture')
const benchBlocked = collisionAuthority.resolve({ x: benchFixture.x, y: 0.42, z: benchFixture.z }, 0.34)
assert.ok(benchBlocked.corrected, 'collision authority did not block a bench')
const seatedBench = collisionAuthority.resolve({ x: benchFixture.x, y: 0.42, z: benchFixture.z }, 0.34, { ignoreKinds: ['bench'] })
assert.equal(seatedBench.corrected, false, 'seated actors should be exempt from bench colliders')

const unique = (items, label) => {
  const values = items.map(item => item.id)
  assert.equal(new Set(values).size, values.length, `${label} ids must be unique`)
}
unique(WORLD_ZONES, 'zone')
unique(WORLD_POIS, 'POI')
unique(BOT_PLAYERS, 'resident')

for (const zone of WORLD_ZONES) {
  assert.ok(zone.radius > 0, `${zone.id} must have a positive radius`)
  assert.ok(Math.abs(zone.center.x) <= WORLD_BOUNDS && Math.abs(zone.center.z) <= WORLD_BOUNDS, `${zone.id} center is out of bounds`)
  assert.equal(zoneAt(zone.center).id, zone.id, `${zone.id} center must resolve to itself`)
}

for (const poi of WORLD_POIS) {
  const zone = WORLD_ZONES.find(item => item.id === poi.zoneId)
  assert.ok(zone, `${poi.id} references a missing zone`)
  assert.ok(poi.mapX >= 0 && poi.mapX <= 100 && poi.mapY >= 0 && poi.mapY <= 100, `${poi.id} map coordinates are invalid`)
  assert.ok(distance2D(poi.position, zone.center) <= zone.radius + 4, `${poi.id} is too far from its zone center`)
  assert.equal(poiById(poi.id)?.id, poi.id)
}

for (const bot of BOT_PLAYERS) {
  assert.ok(bot.id.startsWith('bot-'), `${bot.id} must use the bot- prefix`)
  assert.ok(bot.name && bot.line && bot.pet?.name, `${bot.id} is missing required text`)
  assert.ok(bot.waypoints.length >= 2, `${bot.id} needs at least two waypoints`)
  for (const point of [bot.start, ...bot.waypoints]) {
    assert.ok(Math.abs(point.x) <= WORLD_BOUNDS && Math.abs(point.z) <= WORLD_BOUNDS, `${bot.id} waypoint is out of bounds`)
  }
}

assert.equal(distance2D({ x: 1, y: 0, z: 2 }, { x: 4, y: 9, z: 6 }), 5)
assert.equal(distance2D({ x: 0, y: 0, z: 0 }, { x: 3, y: 2, z: 4 }), 5)
const center = worldToMap({ x: 0, y: 0, z: 0 })
assert.ok(Math.abs(center.x - 50) < 0.001 && Math.abs(center.y - 50) < 0.001)
assert.match(playerColor('Mia'), /^#[0-9a-f]{6}$/i)
assert.equal(playerColor('Mia'), playerColor('Mia'))

const message = createChatMessage('session', 'Mia', `  ${'x'.repeat(140)}  `, 'world', 'plaza')
assert.equal(message.fromId, 'session')
assert.equal(message.text.length, 100)
assert.equal(message.channel, 'world')
assert.equal(message.zoneId, 'plaza')

console.log('World data checks passed: 30 zones, 30 POIs, 16 residents, collision/surface manifest, map contracts, and chat limits.')
