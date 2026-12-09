import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dryHabitatPosition, habitatColliders, habitatSurfaceAt } from './doodle-habitats.mjs'
import { swimAreaAt } from './world-water.mjs'

const manifestPath = fileURLToPath(new URL('./world-collision-map.json', import.meta.url))
const DEFAULT_CELL_SIZE = 8
const COLLISION_SKIN = 0.012
const MAX_PUSH_PASSES = 48

function readManifest() {
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw new Error(`Cannot read server world collision map: ${error.message}`, { cause: error })
  }
}

function finite(value) {
  return Number.isFinite(Number(value))
}

function normalizeCollider(raw) {
  if (!raw || !finite(raw.x) || !finite(raw.z) || !finite(raw.radius)) return null
  const radius = Math.max(0.01, Math.min(32, Number(raw.radius)))
  return {
    x: Number(raw.x),
    z: Number(raw.z),
    radius,
    height: finite(raw.height) ? Math.max(0, Number(raw.height)) : 1.4,
    kind: typeof raw.kind === 'string' ? raw.kind.slice(0, 32) : 'structure',
  }
}

function normalizeSurface(raw) {
  if (!raw || !finite(raw.x) || !finite(raw.z) || !finite(raw.width) || !finite(raw.depth)) return null
  return {
    id: typeof raw.id === 'string' ? raw.id.slice(0, 80) : 'surface',
    kind: typeof raw.kind === 'string' ? raw.kind.slice(0, 24) : 'platform',
    x: Number(raw.x),
    z: Number(raw.z),
    width: Math.max(0.1, Number(raw.width)),
    depth: Math.max(0.1, Number(raw.depth)),
    rotation: finite(raw.rotation) ? Number(raw.rotation) : 0,
    height: finite(raw.height) ? Math.max(0, Number(raw.height)) : 0,
  }
}

function normalizeZone(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.center || !finite(raw.center.x) || !finite(raw.center.z)) return null
  return {
    id: raw.id.slice(0, 64),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : raw.id,
    center: { x: Number(raw.center.x), z: Number(raw.center.z) },
    radius: finite(raw.radius) ? Math.max(1, Number(raw.radius)) : 8,
  }
}

export class WorldCollisionAuthority {
  constructor(rawManifest, { cellSize = DEFAULT_CELL_SIZE } = {}) {
    this.cellSize = cellSize
    this.entries = new Map()
    this.buckets = new Map()
    this.zones = []
    this.zoneIds = new Set()
    this.surfaces = []
    this.bounds = 84
    this.generatedAt = null
    this.available = false
    if (!rawManifest) return

    this.bounds = finite(rawManifest.bounds) ? Math.max(1, Number(rawManifest.bounds)) : 84
    this.generatedAt = typeof rawManifest.generatedAt === 'string' ? rawManifest.generatedAt : null
    this.zones = Array.isArray(rawManifest.zones) ? rawManifest.zones.map(normalizeZone).filter(Boolean) : []
    this.surfaces = Array.isArray(rawManifest.surfaces) ? rawManifest.surfaces.map(normalizeSurface).filter(Boolean) : []
    for (const zone of this.zones) this.zoneIds.add(zone.id)
    const colliders = Array.isArray(rawManifest.colliders) ? rawManifest.colliders : []
    const included = new Set(colliders.map(collider => `${collider?.x}:${collider?.z}`))
    for (const raw of [...colliders, ...habitatColliders.filter(collider => !included.has(`${collider.x}:${collider.z}`))]) {
      const collider = normalizeCollider(raw)
      if (!collider) continue
      const id = this.entries.size
      this.entries.set(id, collider)
      const extent = collider.radius + 0.5
      const minX = Math.floor((collider.x - extent) / this.cellSize)
      const maxX = Math.floor((collider.x + extent) / this.cellSize)
      const minZ = Math.floor((collider.z - extent) / this.cellSize)
      const maxZ = Math.floor((collider.z + extent) / this.cellSize)
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          const key = `${x}:${z}`
          const bucket = this.buckets.get(key)
          if (bucket) bucket.add(id)
          else this.buckets.set(key, new Set([id]))
        }
      }
    }
    this.available = this.entries.size > 0 && this.zones.length > 0
  }

  near(x, z, radius) {
    const found = new Set()
    const minX = Math.floor((x - radius) / this.cellSize)
    const maxX = Math.floor((x + radius) / this.cellSize)
    const minZ = Math.floor((z - radius) / this.cellSize)
    const maxZ = Math.floor((z + radius) / this.cellSize)
    for (let cellX = minX; cellX <= maxX; cellX++) {
      for (let cellZ = minZ; cellZ <= maxZ; cellZ++) {
        for (const id of this.buckets.get(`${cellX}:${cellZ}`) ?? []) {
          const collider = this.entries.get(id)
          if (collider) found.add(collider)
        }
      }
    }
    return [...found]
  }

  surfaceHeightAt(x, z) {
    let height = habitatSurfaceAt(x, z)
    for (const surface of this.surfaces) {
      const dx = x - surface.x
      const dz = z - surface.z
      const cos = Math.cos(surface.rotation)
      const sin = Math.sin(surface.rotation)
      const localX = dx * cos - dz * sin
      const localZ = dx * sin + dz * cos
      if (Math.abs(localX) <= surface.width * 0.5 && Math.abs(localZ) <= surface.depth * 0.5) {
        height = Math.max(height, surface.height)
      }
    }
    return height
  }

  zoneAt(x, z) {
    let best = null
    let bestScore = Number.POSITIVE_INFINITY
    for (const zone of this.zones) {
      const distance = Math.hypot(x - zone.center.x, z - zone.center.z)
      const inside = distance <= zone.radius + 2.4
      const score = distance / zone.radius + (inside ? 0 : 2)
      if (score < bestScore) {
        best = zone
        bestScore = score
      }
    }
    return best?.id ?? null
  }

  isKnownZone(zoneId) {
    return this.zoneIds.size === 0 || this.zoneIds.has(zoneId)
  }

  resolve(position, radius = 0.34, { preserveY = true, ignoreKinds = [], swimmer = false } = {}) {
    const next = {
      x: Math.max(-this.bounds + radius, Math.min(this.bounds - radius, Number(position.x))),
      y: finite(position.y) ? Number(position.y) : 0,
      z: Math.max(-this.bounds + radius, Math.min(this.bounds - radius, Number(position.z))),
    }
    const startX = next.x
    const startZ = next.z
    if (!this.available) return { position: next, corrected: startX !== Number(position.x) || startZ !== Number(position.z) }

    const pushOut = (centerX, centerZ, obstacleRadius) => {
      const dx = next.x - centerX
      const dz = next.z - centerZ
      const distance = Math.hypot(dx, dz)
      const minDistance = obstacleRadius + radius + COLLISION_SKIN
      if (distance >= minDistance) return
      const scale = distance < 0.001 ? 1 : minDistance / distance
      next.x = centerX + (distance < 0.001 ? minDistance : dx * scale)
      next.z = centerZ + (distance < 0.001 ? minDistance : dz * scale)
    }

    for (let pass = 0; pass < MAX_PUSH_PASSES; pass++) {
      let pushX = 0
      let pushZ = 0
      let collisions = 0
      let deepestDepth = 0
      let deepestX = 0
      let deepestZ = 0
      let deepestRadius = 0
      let deepestNormalX = 1
      let deepestNormalZ = 0
      for (const collider of this.near(next.x, next.z, radius + 0.6)) {
        if (ignoreKinds.includes(collider.kind)) continue
        if (collider.kind === 'water' && (this.surfaceHeightAt(next.x, next.z) > 0.1 || (swimmer && swimAreaAt(collider.x, collider.z)))) continue
        if (collider.kind !== 'water' && next.y > collider.height + 0.06) continue
        const dx = next.x - collider.x
        const dz = next.z - collider.z
        const distance = Math.hypot(dx, dz)
        const depth = collider.radius + radius + COLLISION_SKIN - distance
        if (depth <= 0) continue
        const nx = distance < 0.001 ? 1 : dx / distance
        const nz = distance < 0.001 ? 0 : dz / distance
        pushX += nx * depth
        pushZ += nz * depth
        collisions += 1
        if (depth > deepestDepth) {
          deepestDepth = depth
          deepestX = collider.x
          deepestZ = collider.z
          deepestRadius = collider.radius
          deepestNormalX = nx
          deepestNormalZ = nz
        }
      }
      const shore = swimmer ? null : dryHabitatPosition(next.x, next.z)
      if (shore) {
        next.x = shore.x
        next.z = shore.z
        continue
      }
      if (!collisions) break
      next.x += pushX / Math.max(1, collisions) * 1.2 + deepestNormalX * deepestDepth * 0.22
      next.z += pushZ / Math.max(1, collisions) * 1.2 + deepestNormalZ * deepestDepth * 0.22
      pushOut(deepestX, deepestZ, deepestRadius)
    }

    const surfaceHeight = Math.max(this.surfaceHeightAt(next.x, next.z), swimmer ? swimAreaAt(next.x, next.z)?.y ?? 0 : 0)
    if (!preserveY) next.y = 0
    if (surfaceHeight > next.y) next.y = surfaceHeight
    return {
      position: next,
      corrected: Math.abs(next.x - Number(position.x)) > 0.001 || Math.abs(next.z - Number(position.z)) > 0.001,
    }
  }

  status() {
    return {
      available: this.available,
      colliders: this.entries.size,
      zones: this.zones.length,
      surfaces: this.surfaces.length,
      generatedAt: this.generatedAt,
      bounds: this.bounds,
    }
  }
}

export function loadWorldCollisionAuthority() {
  const manifest = readManifest()
  if (!manifest) {
    console.warn('[world] server collision map is missing; run npm run world:collision-map before deployment.')
  }
  return new WorldCollisionAuthority(manifest)
}
