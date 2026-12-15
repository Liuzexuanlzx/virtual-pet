import * as THREE from 'three'
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js'

export type SimReadyPropName =
  | 'ceramic_vase'
  | 'potted_succulent'
  | 'ceramic_teapot'
  | 'kabocha_squash'
  | 'carved_wooden_chest'

const assetBase = import.meta.env.BASE_URL || '/'
const templateCache = new Map<SimReadyPropName, Promise<THREE.Group | null>>()

function meshHasTexture(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return mats.some(m => Boolean(m && 'map' in m && (m as THREE.MeshStandardMaterial).map))
}

function loadSimReadyTemplate(name: SimReadyPropName): Promise<THREE.Group | null> {
  const hit = templateCache.get(name)
  if (hit) return hit
  const promise = (async () => {
    try {
      const loader = new USDLoader()
      const group = await loader.loadAsync(`${assetBase}models/simready/${name}.usdz`)

      // SimReady marso assets include untextured white GeomSubset meshes overlapping the
      // primary PBR-textured mesh. Keep only textured meshes when present to prevent Z-fighting.
      const allMeshes: THREE.Mesh[] = []
      group.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) allMeshes.push(obj as THREE.Mesh)
      })
      const hasTextured = allMeshes.some(meshHasTexture)
      if (hasTextured) {
        for (const mesh of allMeshes) {
          if (!meshHasTexture(mesh)) {
            mesh.visible = false
            mesh.removeFromParent()
            mesh.geometry?.dispose()
          }
        }
      }

      group.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(group)
      if (box.isEmpty()) return null
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const maxH = Math.max(size.y, 0.001)

      // Normalize to unit height (1.0), centered in X/Z with bottom resting flush at y = 0
      const normalized = new THREE.Group()
      normalized.name = `simready-${name}`
      group.scale.multiplyScalar(1 / maxH)
      group.position.set(
        (group.position.x - center.x) / maxH,
        (group.position.y - box.min.y) / maxH,
        (group.position.z - center.z) / maxH,
      )
      group.traverse(obj => {
        const mesh = obj as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (!m) continue
          const std = m as THREE.MeshStandardMaterial
          if (typeof std.roughness === 'number') {
            std.roughness = Math.max(0.32, Math.min(0.92, std.roughness))
          }
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace
            std.map.needsUpdate = true
          }
        }
      })
      normalized.add(group)
      return normalized
    } catch (error) {
      console.warn(`SimReady prop ${name} unavailable`, error)
      return null
    }
  })()
  templateCache.set(name, promise)
  return promise
}

export async function mountSimReadyProp(
  parent: THREE.Object3D,
  name: SimReadyPropName,
  options: {
    pos: [number, number, number]
    height: number
    rotY?: number
    replaceObjects?: THREE.Object3D[]
  },
): Promise<THREE.Group | null> {
  const template = await loadSimReadyTemplate(name)
  if (!template) return null
  const instance = template.clone(true)
  instance.scale.setScalar(options.height)
  instance.position.set(...options.pos)
  instance.rotation.y = options.rotY ?? 0
  if (options.replaceObjects) {
    for (const obj of options.replaceObjects) obj.visible = false
  }
  parent.add(instance)
  return instance
}
