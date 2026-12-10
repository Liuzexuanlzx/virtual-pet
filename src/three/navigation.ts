import * as THREE from 'three'
import { WORLD_BOUNDS } from '../world/worldData'
import { CollisionGrid } from './collision'
import type { WalkableSurface, WorldCollider } from './worldBuilders'
import { habitatWaterAt } from '../../server/doodle-habitats.mjs'
import { swimAreaAt } from '../../server/world-water.mjs'

const NAVIGATION_CLEARANCE = 0.08

interface Cell {
  x: number
  z: number
}

interface OpenNode {
  index: number
  score: number
}

class MinHeap {
  private values: OpenNode[] = []

  push(value: OpenNode) {
    this.values.push(value)
    let index = this.values.length - 1
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.values[parent].score <= value.score) break
      this.values[index] = this.values[parent]
      index = parent
    }
    this.values[index] = value
  }

  pop() {
    if (this.values.length === 0) return null
    const first = this.values[0]
    const last = this.values.pop()!
    if (this.values.length > 0) {
      let index = 0
      while (true) {
        const left = index * 2 + 1
        const right = left + 1
        if (left >= this.values.length) break
        const child = right < this.values.length && this.values[right].score < this.values[left].score ? right : left
        if (this.values[child].score >= last.score) break
        this.values[index] = this.values[child]
        index = child
      }
      this.values[index] = last
    }
    return first
  }

  get size() {
    return this.values.length
  }
}

export class NavigationGrid {
  private readonly cellSize: number
  private readonly width: number
  private readonly collisionGrid: CollisionGrid
  private readonly surfaces: WalkableSurface[]
  private readonly swimmer: boolean
  private readonly blockedCache = new Map<number, Uint8Array>()

  constructor(colliders: WorldCollider[], surfaces: WalkableSurface[], cellSize = 1.5, swimmer = false) {
    this.cellSize = cellSize
    this.width = Math.ceil((WORLD_BOUNDS * 2) / cellSize)
    this.collisionGrid = new CollisionGrid(colliders, 6)
    this.surfaces = surfaces
    this.swimmer = swimmer
  }

  private index(cellX: number, cellZ: number) {
    return cellZ * this.width + cellX
  }

  private cellFromWorld(x: number, z: number) {
    return {
      x: Math.max(0, Math.min(this.width - 1, Math.floor((x + WORLD_BOUNDS) / this.cellSize))),
      z: Math.max(0, Math.min(this.width - 1, Math.floor((z + WORLD_BOUNDS) / this.cellSize))),
    }
  }

  private worldFromCell(cellX: number, cellZ: number) {
    return new THREE.Vector3(
      -WORLD_BOUNDS + (cellX + 0.5) * this.cellSize,
      0,
      -WORLD_BOUNDS + (cellZ + 0.5) * this.cellSize,
    )
  }

  private surfaceHeightAt(x: number, z: number) {
    let height = 0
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

  private isBlockedAt(x: number, z: number, radius: number) {
    if (Math.abs(x) > WORLD_BOUNDS - radius || Math.abs(z) > WORLD_BOUNDS - radius) return true
    if (!this.swimmer && habitatWaterAt(x, z)) return true
    const surfaceHeight = this.surfaceHeightAt(x, z)
    for (const collider of this.collisionGrid.near(x, z, radius + 0.75)) {
      if (collider.kind === 'water' && (surfaceHeight > 0.1 || (this.swimmer && swimAreaAt(collider.x, collider.z)))) continue
      const clearance = Math.hypot(x - collider.x, z - collider.z) - collider.radius - radius
      if (clearance < NAVIGATION_CLEARANCE) return true
    }
    return false
  }

  private blockedFor(radius: number) {
    const key = Math.round(radius * 100)
    const cached = this.blockedCache.get(key)
    if (cached) return cached
    const blocked = new Uint8Array(this.width * this.width)
    for (let cellZ = 0; cellZ < this.width; cellZ++) {
      for (let cellX = 0; cellX < this.width; cellX++) {
        const point = this.worldFromCell(cellX, cellZ)
        blocked[this.index(cellX, cellZ)] = this.isBlockedAt(point.x, point.z, radius) ? 1 : 0
      }
    }
    this.blockedCache.set(key, blocked)
    return blocked
  }

  lineClear(from: THREE.Vector3, to: THREE.Vector3, radius: number) {
    const distance = from.distanceTo(to)
    const steps = Math.max(1, Math.ceil(distance / 0.28))
    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      if (this.isBlockedAt(THREE.MathUtils.lerp(from.x, to.x, t), THREE.MathUtils.lerp(from.z, to.z, t), radius)) return false
    }
    return true
  }

  private nearestOpen(cell: Cell, blocked: Uint8Array) {
    if (!blocked[this.index(cell.x, cell.z)]) return cell
    for (let radius = 1; radius <= 10; radius++) {
      for (let z = cell.z - radius; z <= cell.z + radius; z++) {
        for (let x = cell.x - radius; x <= cell.x + radius; x++) {
          if (x < 0 || z < 0 || x >= this.width || z >= this.width) continue
          if (Math.abs(x - cell.x) !== radius && Math.abs(z - cell.z) !== radius) continue
          if (!blocked[this.index(x, z)]) return { x, z }
        }
      }
    }
    return null
  }

  findPath(from: THREE.Vector3, to: THREE.Vector3, radius: number) {
    if (this.lineClear(from, to, radius)) return [to.clone()]
    const blocked = this.blockedFor(radius)
    const start = this.nearestOpen(this.cellFromWorld(from.x, from.z), blocked)
    const goal = this.nearestOpen(this.cellFromWorld(to.x, to.z), blocked)
    if (!start || !goal) return []
    const startIndex = this.index(start.x, start.z)
    const goalIndex = this.index(goal.x, goal.z)
    const gScore = new Map<number, number>([[startIndex, 0]])
    const cameFrom = new Map<number, number>()
    const open = new MinHeap()
    open.push({ index: startIndex, score: 0 })
    const neighbors = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ] as const
    let found = false
    while (open.size > 0) {
      const current = open.pop()!
      if (current.index === goalIndex) { found = true; break }
      const cellX = current.index % this.width
      const cellZ = Math.floor(current.index / this.width)
      const currentScore = gScore.get(current.index) ?? Number.POSITIVE_INFINITY
      for (const [dx, dz, cost] of neighbors) {
        const nextX = cellX + dx
        const nextZ = cellZ + dz
        if (nextX < 0 || nextZ < 0 || nextX >= this.width || nextZ >= this.width) continue
        const nextIndex = this.index(nextX, nextZ)
        if (blocked[nextIndex]) continue
        if (dx !== 0 && dz !== 0) {
          if (blocked[this.index(cellX + dx, cellZ)] || blocked[this.index(cellX, cellZ + dz)]) continue
        }
        const nextScore = currentScore + cost
        if (nextScore >= (gScore.get(nextIndex) ?? Number.POSITIVE_INFINITY)) continue
        gScore.set(nextIndex, nextScore)
        cameFrom.set(nextIndex, current.index)
        const heuristic = Math.hypot(goal.x - nextX, goal.z - nextZ)
        open.push({ index: nextIndex, score: nextScore + heuristic })
      }
    }
    if (!found) return []
    const cells: Cell[] = []
    let cursor = goalIndex
    while (cursor !== startIndex) {
      cells.push({ x: cursor % this.width, z: Math.floor(cursor / this.width) })
      const previous = cameFrom.get(cursor)
      if (previous === undefined) return []
      cursor = previous
    }
    cells.reverse()
    const points = cells.map(cell => this.worldFromCell(cell.x, cell.z))
    if (to.y !== 0) points.push(to.clone())
    const simplified: THREE.Vector3[] = []
    let anchor = from.clone()
    let index = 0
    while (index < points.length) {
      let furthest = index
      for (let candidate = points.length - 1; candidate >= index; candidate--) {
        if (this.lineClear(anchor, points[candidate], radius)) {
          furthest = candidate
          break
        }
      }
      simplified.push(points[furthest])
      anchor = points[furthest]
      index = furthest + 1
    }
    if (simplified.length && this.lineClear(simplified[simplified.length - 1], to, radius)) {
      simplified[simplified.length - 1] = to.clone()
    }
    return simplified
  }
}
