import * as THREE from 'three'
import { createGLTFLoader } from './gltfLoader'

export interface ExternalWorldProps {
  bench: THREE.Group
  heroLamp: THREE.Group
  heroRock: THREE.Group
  heroTree: THREE.Group
  seatingSet: THREE.Group
  groundFern: THREE.Group
}

const assetBase = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/'

function prepareScene(scene: THREE.Group, role: keyof ExternalWorldProps) {
  scene.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      if (!(material as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue
      const standard = material as THREE.MeshStandardMaterial
      for (const map of [standard.map, standard.normalMap, standard.roughnessMap]) {
        if (map) map.anisotropy = 4
      }
      standard.needsUpdate = true
    }
  })
  if (role === 'bench') scene.scale.set(1.35, 1.12, 1.25)
  if (role === 'groundFern') {
    scene.traverse(object => { if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).castShadow = false })
  }
  if (role === 'heroLamp') scene.scale.setScalar(0.7)
  scene.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(scene)
  const center = bounds.getCenter(new THREE.Vector3())
  scene.position.x -= center.x
  scene.position.z -= center.z
  scene.position.y -= bounds.min.y
  scene.updateMatrixWorld(true)
  scene.userData.rawSize = bounds.getSize(new THREE.Vector3()).toArray()
  return scene
}

async function loadProp(file: string) {
  const gltf = await createGLTFLoader().loadAsync(`${assetBase}models/world/props/${file}`)
  return gltf.scene as THREE.Group
}

export async function loadExternalWorldProps(): Promise<ExternalWorldProps> {
  const [bench, heroLamp, heroRock, heroTree, seatingSet, groundFern] = await Promise.all([
    loadProp('bench_painted.glb'),
    loadProp('street_lamp_01.glb'),
    loadProp('rock_07.glb'),
    loadProp('island_tree_02.glb'),
    loadProp('outdoor_table_chair_set_01.glb'),
    loadProp('fern_02.glb'),
  ])
  return {
    bench: prepareScene(bench, 'bench'),
    heroLamp: prepareScene(heroLamp, 'heroLamp'),
    heroRock: prepareScene(heroRock, 'heroRock'),
    heroTree: prepareScene(heroTree, 'heroTree'),
    seatingSet: prepareScene(seatingSet, 'seatingSet'),
    groundFern: prepareScene(groundFern, 'groundFern'),
  }
}

export function placeExternalProp(
  parent: THREE.Object3D,
  template: THREE.Group,
  fallback: THREE.Object3D,
  role: keyof ExternalWorldProps,
) {
  const clone = template.clone(true)
  const wrapper = new THREE.Group()
  wrapper.name = `external-${role}`
  wrapper.position.copy(fallback.position)
  wrapper.rotation.y = fallback.rotation.y
  wrapper.add(clone)
  if (role === 'heroRock') {
    const raw = template.userData.rawSize as number[]
    const diameter = Math.max(Number(fallback.userData.targetDiameter) || 0.8, 0.4)
    const scale = diameter / Math.max(raw[0] || 1, raw[2] || 1)
    clone.scale.setScalar(scale)
  }
  if (role === 'heroTree' || role === 'seatingSet' || role === 'groundFern') {
    const fallbackHeight = Number(fallback.userData.targetHeight) || 0
    const raw = template.userData.rawSize as number[]
    if (fallbackHeight > 0) clone.scale.multiplyScalar(fallbackHeight / Math.max(raw[1] || 1, 0.1))
  }
  parent.add(wrapper)
  return wrapper
}
