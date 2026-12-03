import * as THREE from 'three'
import { createGLTFLoader } from './gltfLoader'

export interface BakedSurfaceTextures {
  wood?: THREE.Texture
  stone?: THREE.Texture
  path?: THREE.Texture
  bark?: THREE.Texture
  grass?: THREE.Texture
}

const BAKED_UV_REPEAT = 32
const glbTemplateCache = new Map<string, Promise<THREE.Group>>()
const bakedMaterialPool = new WeakMap<BakedSurfaceTextures, Map<string, THREE.MeshLambertMaterial>>()
const defaultBakedMaterialPool = new Map<string, THREE.MeshLambertMaterial>()

function loadBakedTemplate(url: string): Promise<THREE.Group> {
  let pending = glbTemplateCache.get(url)
  if (!pending) {
    pending = createGLTFLoader().loadAsync(url).then(gltf => gltf.scene)
    glbTemplateCache.set(url, pending)
  }
  return pending
}

function slotNameFromMaterial(material: THREE.Material | null | undefined): string {
  const name = material?.name || ''
  if (name.startsWith('baked-slot-')) return name.slice('baked-slot-'.length)
  return 'solid'
}

function getSharedBakedMaterial(slot: string, textures?: BakedSurfaceTextures): THREE.MeshLambertMaterial {
  let pool = defaultBakedMaterialPool
  if (textures) {
    let customPool = bakedMaterialPool.get(textures)
    if (!customPool) {
      customPool = new Map()
      bakedMaterialPool.set(textures, customPool)
    }
    pool = customPool
  }
  const existing = pool.get(slot)
  if (existing) return existing

  const sourceTex = textures && (slot === 'wood' || slot === 'stone' || slot === 'path' || slot === 'bark' || slot === 'grass')
    ? textures[slot]
    : undefined
  let map: THREE.Texture | null = null
  if (sourceTex) {
    map = sourceTex.clone()
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(BAKED_UV_REPEAT, BAKED_UV_REPEAT)
    map.needsUpdate = true
  }

  const material = new THREE.MeshLambertMaterial({
    color: '#ffffff',
    vertexColors: true,
    map,
    side: slot === 'double' ? THREE.DoubleSide : THREE.FrontSide,
    emissive: slot === 'emissive' ? new THREE.Color('#382818') : new THREE.Color('#000000'),
    emissiveIntensity: slot === 'emissive' ? 0.55 : 0,
  })
  material.name = `baked-runtime-${slot}`
  pool.set(slot, material)
  return material
}

function disposeGroupMeshes(group: THREE.Group) {
  group.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.geometry?.dispose()
    }
  })
}

export async function swapStaticShellWithBakedGlb(
  staticShell: THREE.Group,
  url: string,
  textures?: BakedSurfaceTextures,
  isCancelled?: () => boolean,
): Promise<boolean> {
  try {
    const template = await loadBakedTemplate(url)
    if (isCancelled?.() || !staticShell.parent) return false
    const instance = template.clone(true)
    instance.name = `${staticShell.name}-baked`
    instance.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const sourceMat = Array.isArray(object.material) ? object.material[0] : object.material
      const slot = slotNameFromMaterial(sourceMat)
      object.material = getSharedBakedMaterial(slot, textures)
      // Baked vertex AO + Sky lighting replaces real-time shadow casting/receiving on static shells.
      object.castShadow = false
      object.receiveShadow = false
      object.userData.bakedStatic = true
    })

    const oldChildren = [...staticShell.children]
    for (const child of oldChildren) {
      staticShell.remove(child)
      if (child instanceof THREE.Group) disposeGroupMeshes(child)
      else if (child instanceof THREE.Mesh) child.geometry?.dispose()
    }
    staticShell.add(instance)
    staticShell.userData.bakedLoaded = true
    return true
  } catch (error) {
    console.warn(`Baked scene GLB failed to load (${url}); keeping procedural fallback`, error)
    return false
  }
}
