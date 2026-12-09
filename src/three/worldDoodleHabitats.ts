import * as THREE from 'three'
import { habitats, HABITAT_EDGE, HABITAT_RAMP, HABITAT_SCALE, habitatGroundAt, habitatSurfaceAt, type Habitat } from '../../server/doodle-habitats.mjs'
import { swimAreaForZone } from '../../server/world-water.mjs'
import type { Animal } from '../lib/doodle'
import { WORLD_ZONES } from '../world/worldData'
import { buildMeadowModel } from './meadowModel'
import { buildAlpineModel } from './alpineModel'
import { buildCoastModel } from './coastModel'
import { createDoodleResidents } from './doodleResidents'

const builders = {
  'meadow-model': buildMeadowModel,
  'alpine-model': buildAlpineModel,
  'coast-model': buildCoastModel,
}

const routeExits = {
  'meadow-model': [-22, 12],
  'alpine-model': [30, -51],
  'coast-model': [13, 62],
} as const

function connectHabitat(habitat: Habitat) {
  const x = habitat.x + habitat.entryX * HABITAT_SCALE
  const z = habitat.z + HABITAT_EDGE * HABITAT_SCALE
  const [endX, endZ] = routeExits[habitat.id]
  const route = new THREE.CubicBezierCurve(
    new THREE.Vector2(x, z), new THREE.Vector2(x, z + 10),
    new THREE.Vector2(endX + (x - endX) * 0.38, endZ + 6), new THREE.Vector2(endX, endZ),
  )
  const geometry = new THREE.PlaneGeometry(1, 1, 1, 72).rotateX(-Math.PI / 2)
  const points = geometry.getAttribute('position')
  for (let index = 0; index < points.count; index++) {
    const t = points.getZ(index) + 0.5
    const point = route.getPoint(t)
    const tangent = route.getTangent(t)
    const offset = points.getX(index) * (1.1 - t * 0.7)
    const px = point.x - tangent.y * offset
    const pz = point.y + tangent.x * offset
    points.setXYZ(index, px, habitatSurfaceAt(px, pz) + 0.018, pz)
  }
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ color: '#c6b480', roughness: 1, side: THREE.DoubleSide })
  const path = new THREE.Mesh(geometry, material)
  path.receiveShadow = true
  return path
}

function joinTerrain(habitat: Habitat) {
  const side = HABITAT_EDGE + HABITAT_RAMP
  const geometry = new THREE.PlaneGeometry(side * 2, side * 2, side * 8, side * 8).rotateX(-Math.PI / 2)
  const points = geometry.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    points.setY(i, habitatGroundAt(habitat, points.getX(i), points.getZ(i)) - 0.005)
  }
  const source = geometry.index!
  const triangles: number[] = []
  for (let i = 0; i < source.count; i += 3) {
    const indices = [source.getX(i), source.getX(i + 1), source.getX(i + 2)]
    if (indices.every(index => Math.max(Math.abs(points.getX(index)), Math.abs(points.getZ(index))) <= HABITAT_EDGE + 0.001)) continue
    triangles.push(...indices)
  }
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ color: '#8fa263', roughness: 1 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

export function buildWorldDoodleHabitats(scene: THREE.Scene, camera: THREE.Camera, terrainHeight: (x: number, z: number) => number) {
  const otherPopulations = new Map<string, ReturnType<typeof createDoodleResidents>>()
  const regions = habitats.map(habitat => {
    const model = builders[habitat.id]()
    const population = createDoodleResidents(model.root, camera, model.layout)
    const ramp = joinTerrain(habitat)
    model.root.position.set(habitat.x, 0, habitat.z)
    model.root.scale.set(HABITAT_SCALE, 1, HABITAT_SCALE)
    model.root.add(ramp)
    scene.add(model.root)
    const path = connectHabitat(habitat)
    scene.add(path)
    return { habitat, model, population, path }
  })
  return {
    sync(animals: Animal[]) {
      for (const { habitat, population } of regions) {
        population.sync(animals.filter(animal => animal.worldZoneId === habitat.id), text => text, () => false)
      }
      const others = WORLD_ZONES.filter(zone => !habitats.some(habitat => habitat.id === zone.id) &&
        animals.some(animal => animal.worldZoneId === zone.id))
      for (const [id, population] of otherPopulations) {
        if (others.some(zone => zone.id === id)) continue
        population.dispose()
        otherPopulations.delete(id)
      }
      for (const zone of others) {
        let population = otherPopulations.get(zone.id)
        if (!population) {
          const { x, z } = zone.center
          const pond = swimAreaForZone(zone.id)
          population = createDoodleResidents(scene, camera, {
            terrainHeight,
            water: pond ?? { x, z, rx: 1, rz: 1, y: 0 },
            land: {
              x: pond ? pond.x - 3.6 : x - 3.6,
              z: pond ? pond.z + pond.rz + 1.6 : z + 2.3,
              width: 4.5, depth: 2.5,
            },
          }, !pond)
          otherPopulations.set(zone.id, population)
        }
        population.sync(animals.filter(animal => animal.worldZoneId === zone.id), text => text, () => false)
      }
    },
    update(position: THREE.Vector3, time: number, dt: number) {
      for (const { habitat, model, population } of regions) {
        if (Math.hypot(position.x - habitat.x, position.z - habitat.z) > 38) continue
        model.update(time)
        population.update(time, dt)
      }
      for (const population of otherPopulations.values()) population.update(time, dt)
    },
    dispose() {
      for (const population of otherPopulations.values()) population.dispose()
      for (const { model, population, path } of regions) {
        population.dispose()
        model.dispose()
        path.removeFromParent()
        path.geometry.dispose()
        path.material.dispose()
      }
    },
  }
}
