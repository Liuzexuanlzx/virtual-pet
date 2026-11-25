import type { WorldCollider } from './worldBuilders'

const DEFAULT_CELL_SIZE = 8

export class CollisionGrid {
  private cellSize: number
  private buckets = new Map<string, WorldCollider[]>()

  constructor(colliders: WorldCollider[], cellSize = DEFAULT_CELL_SIZE) {
    this.cellSize = cellSize
    for (const collider of colliders) this.insert(collider)
  }

  private key(x: number, z: number) {
    return `${Math.floor(x / this.cellSize)}:${Math.floor(z / this.cellSize)}`
  }

  private insert(collider: WorldCollider) {
    const extent = collider.radius + 0.5
    const minX = Math.floor((collider.x - extent) / this.cellSize)
    const maxX = Math.floor((collider.x + extent) / this.cellSize)
    const minZ = Math.floor((collider.z - extent) / this.cellSize)
    const maxZ = Math.floor((collider.z + extent) / this.cellSize)
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const key = `${x}:${z}`
        const bucket = this.buckets.get(key)
        if (bucket) bucket.push(collider)
        else this.buckets.set(key, [collider])
      }
    }
  }

  near(x: number, z: number, radius = 0) {
    if (radius <= 0) return this.buckets.get(this.key(x, z)) ?? []
    const found = new Set<WorldCollider>()
    const minX = Math.floor((x - radius) / this.cellSize)
    const maxX = Math.floor((x + radius) / this.cellSize)
    const minZ = Math.floor((z - radius) / this.cellSize)
    const maxZ = Math.floor((z + radius) / this.cellSize)
    for (let cellX = minX; cellX <= maxX; cellX++) {
      for (let cellZ = minZ; cellZ <= maxZ; cellZ++) {
        for (const collider of this.buckets.get(`${cellX}:${cellZ}`) ?? []) found.add(collider)
      }
    }
    return [...found]
  }
}
