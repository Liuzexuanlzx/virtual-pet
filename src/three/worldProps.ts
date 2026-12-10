import * as THREE from 'three'
import { createGLTFLoader } from './gltfLoader'
import { mergeStaticChildren } from './mergeStaticChildren'

export type ExternalWorldPropRole =
  | 'bench'
  | 'heroLamp'
  | 'heroRock'
  | 'heroTree'
  | 'seatingSet'
  | 'groundFern'
  | 'heroShrub'
  | 'groundGrass'
  | 'mossRock'

export interface ExternalWorldProps extends Record<ExternalWorldPropRole, THREE.Group> {
  bench: THREE.Group
  heroLamp: THREE.Group
  heroRock: THREE.Group
  heroTree: THREE.Group
  seatingSet: THREE.Group
  groundFern: THREE.Group
  heroShrub: THREE.Group
  groundGrass: THREE.Group
  mossRock: THREE.Group
  heroTreeImpostor: THREE.Texture | null
}

export interface AmbientTreeInstance {
  x: number
  z: number
  height: number
  rotation: number
  phase: number
  tone: number
  season: number
}

export const HERO_TREE_LOD = {
  highDistance: 20,
  legacyHighDistance: 48,
  views: 8,
  tileSize: 512,
  atlasPadding: 1.42,
  groundMargin: 0.145,
} as const

const assetBase = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/'
const heroTreeImpostorGeometry = new THREE.PlaneGeometry(1, 1)

function prepareScene(scene: THREE.Group, role: ExternalWorldPropRole) {
  scene.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const leafMaterial = role === 'heroTree' && materials.some(material => /leaves/i.test(material?.name ?? ''))
    mesh.castShadow = !leafMaterial && role !== 'seatingSet' && role !== 'groundFern' && role !== 'groundGrass' && role !== 'heroLamp'
    mesh.receiveShadow = true
    for (const material of materials) {
      if (!(material as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue
      const standard = material as THREE.MeshStandardMaterial
      if (leafMaterial && /leaves/i.test(standard.name ?? '')) {
        standard.transparent = false
        standard.depthWrite = true
        standard.alphaTest = 0
        standard.side = THREE.DoubleSide
        standard.emissiveMap = standard.map
        standard.emissive.set('#314a26')
        standard.emissiveIntensity = 0.14
        standard.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>\nif (max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) < 0.03) discard;`,
          )
        }
        standard.customProgramCacheKey = () => 'island-tree-leaf-luminance-cutout-v1'
      }
      if (
        (role === 'groundGrass' || role === 'heroLamp') &&
        standard.transparent &&
        standard.opacity >= 0.999
      ) {
        standard.transparent = false
        standard.depthWrite = true
        standard.alphaTest = Math.max(standard.alphaTest, role === 'heroLamp' ? 0.05 : 0.28)
        standard.side = THREE.DoubleSide
      }
      if (role === 'groundGrass' || role === 'groundFern') {
        // Authored vegetation textures become almost black under the warm
        // directional grade at middle distance. A small texture-driven
        // emissive lift preserves the blade colour without adding lights.
        standard.emissiveMap = standard.map
        standard.emissive.set(role === 'groundGrass' ? '#3d522b' : '#263d24')
        standard.emissiveIntensity = role === 'groundGrass' ? 0.22 : 0.08
      }
      for (const map of [standard.map, standard.normalMap, standard.roughnessMap]) {
        if (map) map.anisotropy = 4
      }
      standard.needsUpdate = true
    }
  })
  if (role === 'bench') scene.scale.set(1.35, 1.12, 1.25)
  if (role === 'heroLamp') scene.scale.setScalar(0.7)
  scene.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(scene)
  const center = bounds.getCenter(new THREE.Vector3())
  scene.position.x -= center.x
  scene.position.z -= center.z
  scene.position.y -= bounds.min.y
  scene.updateMatrixWorld(true)
  scene.userData.rawSize = bounds.getSize(new THREE.Vector3()).toArray()
  if (role === 'bench' || role === 'seatingSet') mergeStaticChildren(scene)
  return scene
}

async function loadProp(file: string) {
  const url = `${assetBase}models/world/props/${file}`
  try {
    const gltf = await createGLTFLoader().loadAsync(url)
    return gltf.scene as THREE.Group
  } catch (error) {
    throw new Error(`Failed to load external world prop: ${url}`, { cause: error })
  }
}

async function loadHeroTreeImpostor() {
  try {
    const texture = await new THREE.TextureLoader().loadAsync(`${assetBase}models/world/props/island_tree_02_impostor.png`)
    texture.name = 'island-tree-impostor-4-view'
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return texture
  } catch (error) {
    console.warn('Hero-tree impostor atlas failed to load; keeping the procedural LOD fallback', error)
    return null
  }
}

export async function loadExternalWorldProps(): Promise<ExternalWorldProps> {
  const [bench, heroLamp, heroRock, heroTree, seatingSet, groundFern, heroShrub, groundGrass, mossRock, heroTreeImpostor] = await Promise.all([
    loadProp('bench_painted.glb'),
    loadProp('street_lamp_01.glb'),
    loadProp('rock_07.glb'),
    loadProp('island_tree_02.glb'),
    loadProp('outdoor_table_chair_set_01.glb'),
    loadProp('fern_02.glb'),
    loadProp('shrub_01.glb'),
    loadProp('grass_medium_02.glb'),
    loadProp('rock_09.glb'),
    loadHeroTreeImpostor(),
  ])
  return {
    bench: prepareScene(bench, 'bench'),
    heroLamp: prepareScene(heroLamp, 'heroLamp'),
    heroRock: prepareScene(heroRock, 'heroRock'),
    heroTree: prepareScene(heroTree, 'heroTree'),
    seatingSet: prepareScene(seatingSet, 'seatingSet'),
    groundFern: prepareScene(groundFern, 'groundFern'),
    heroShrub: prepareScene(heroShrub, 'heroShrub'),
    groundGrass: prepareScene(groundGrass, 'groundGrass'),
    mossRock: prepareScene(mossRock, 'mossRock'),
    heroTreeImpostor,
  }
}

export function placeExternalProp(
  parent: THREE.Object3D,
  template: THREE.Group,
  fallback: THREE.Object3D,
  role: ExternalWorldPropRole,
) {
  const clone = template.clone(true)
  const wrapper = new THREE.Group()
  wrapper.name = `external-${role}`
  wrapper.position.copy(fallback.position)
  wrapper.rotation.y = fallback.rotation.y
  wrapper.add(clone)
  if (role === 'heroRock' || role === 'mossRock') {
    const raw = template.userData.rawSize as number[]
    const diameter = Math.max(Number(fallback.userData.targetDiameter) || 0.8, 0.4)
    const scale = diameter / Math.max(raw[0] || 1, raw[2] || 1)
    clone.scale.setScalar(scale)
  }
  if (role === 'heroTree' || role === 'seatingSet' || role === 'groundFern' || role === 'heroShrub' || role === 'groundGrass') {
    const fallbackHeight = Number(fallback.userData.targetHeight) || 0
    const raw = template.userData.rawSize as number[]
    if (fallbackHeight > 0) clone.scale.multiplyScalar(fallbackHeight / Math.max(raw[1] || 1, 0.1))
  }
  parent.add(wrapper)
  return wrapper
}

export function createHeroTreeImpostor(
  parent: THREE.Object3D,
  template: THREE.Group,
  fallback: THREE.Object3D,
  source: THREE.Texture | null,
) {
  if (!source) return null
  const raw = template.userData.rawSize as number[]
  const height = Math.max(Number(fallback.userData.targetHeight) || raw[1] || 1, 0.1)
  const size = height * HERO_TREE_LOD.atlasPadding
  const map = source.clone()
  map.wrapS = THREE.ClampToEdgeWrapping
  map.wrapT = THREE.ClampToEdgeWrapping
  map.repeat.set(1 / HERO_TREE_LOD.views, 1)
  map.offset.set(0, 0)
  map.needsUpdate = true

  const material = new THREE.MeshBasicMaterial({
    map,
    alphaTest: 0.18,
    depthWrite: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(heroTreeImpostorGeometry, material)
  mesh.name = 'hero-tree-impostor'
  mesh.position.set(
    fallback.position.x,
    size * (0.5 - HERO_TREE_LOD.groundMargin) - 0.012,
    fallback.position.z,
  )
  mesh.rotation.y = fallback.rotation.y
  mesh.scale.set(size, size, 1)
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.userData.baseYaw = fallback.rotation.y
  mesh.userData.viewIndex = -1
  mesh.userData.triangles = 2
  parent.add(mesh)
  return mesh
}

export function createAmbientTreeBillboards(
  parent: THREE.Object3D,
  source: THREE.Texture | null,
  anchors: AmbientTreeInstance[],
) {
  if (!source || !anchors.length) return null
  const geometry = new THREE.PlaneGeometry(1, 1)
  const viewAttribute = new THREE.InstancedBufferAttribute(new Float32Array(anchors.length), 1)
  geometry.setAttribute('instanceView', viewAttribute)
  const seasonAttribute = new THREE.InstancedBufferAttribute(new Float32Array(anchors.map(anchor => anchor.season)), 1)
  geometry.setAttribute('instanceSeason', seasonAttribute)
  const material = new THREE.MeshBasicMaterial({
    map: source,
    alphaTest: 0.18,
    depthWrite: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float instanceView;\nattribute float instanceSeason;\nvarying float vTreeView;\nvarying float vTreeSeason;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTreeView = instanceView;\nvTreeSeason = instanceSeason;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vTreeView;
        varying float vTreeSeason;
        vec3 tintTreeFoliage(vec3 color, float season, float canopyMask) {
          if (season < 0.5) return color;
          float luminance = dot(color, vec3(0.299, 0.587, 0.114));
          vec3 tint = season < 1.5
            ? vec3(0.64, 0.42, 1.0)
            : season < 2.5 ? vec3(1.0, 0.29, 0.10) : vec3(1.0, 0.62, 0.76);
          vec3 recolored = tint * (0.62 + luminance * 1.55);
          return mix(color, recolored, canopyMask * 0.94);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vec2( ( vMapUv.x + vTreeView ) / ${HERO_TREE_LOD.views.toFixed(1)}, vMapUv.y ) );
          sampledDiffuseColor.rgb = tintTreeFoliage(sampledDiffuseColor.rgb, vTreeSeason, smoothstep(0.32, 0.58, vMapUv.y));
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      )
  }
  material.customProgramCacheKey = () => `ambient-tree-view-atlas-v2-${HERO_TREE_LOD.views}`
  const mesh = new THREE.InstancedMesh(geometry, material, anchors.length)
  mesh.name = 'ambient-tree-billboard-forest'
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const tintPalette = ['#f4f5e7', '#e1e9cf', '#f0e9d4', '#dbe6c8'].map(color => new THREE.Color(color))
  const dummy = new THREE.Object3D()
  const views = HERO_TREE_LOD.views
  anchors.forEach((anchor, index) => {
    mesh.setColorAt(index, tintPalette[(anchor.tone + index) % tintPalette.length])
    viewAttribute.setX(index, Math.round(anchor.rotation / (Math.PI * 2 / views)) % views)
    const size = anchor.height * HERO_TREE_LOD.atlasPadding
    dummy.position.set(anchor.x, size * (0.5 - HERO_TREE_LOD.groundMargin) - 0.012, anchor.z)
    dummy.rotation.set(0, anchor.rotation, 0)
    dummy.scale.set(size, size, 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.userData.anchors = anchors
  mesh.userData.viewAttribute = viewAttribute
  mesh.userData.seasonAttribute = seasonAttribute
  mesh.userData.dummy = new THREE.Object3D()
  mesh.userData.triangles = anchors.length * 2
  parent.add(mesh)
  return mesh
}

export function updateAmbientTreeBillboards(mesh: THREE.InstancedMesh, cameraPosition: THREE.Vector3, elapsed: number) {
  const anchors = mesh.userData.anchors as AmbientTreeInstance[] | undefined
  const dummy = mesh.userData.dummy as THREE.Object3D | undefined
  if (!anchors || !dummy) return
  anchors.forEach((anchor, index) => {
    const bearing = Math.atan2(cameraPosition.x - anchor.x, cameraPosition.z - anchor.z)
    const size = anchor.height * HERO_TREE_LOD.atlasPadding
    const sway = Math.sin(elapsed * 0.72 + anchor.phase) * 0.018
    dummy.position.set(anchor.x, size * (0.5 - HERO_TREE_LOD.groundMargin) - 0.012, anchor.z)
    dummy.rotation.set(0, bearing + sway, 0)
    dummy.scale.set(size, size, 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
}

export function orientHeroTreeImpostor(mesh: THREE.Mesh, cameraPosition: THREE.Vector3) {
  const material = mesh.material as THREE.MeshBasicMaterial
  const map = material.map
  if (!map) return
  const bearing = Math.atan2(cameraPosition.x - mesh.position.x, cameraPosition.z - mesh.position.z)
  mesh.rotation.y = bearing
  const baseYaw = Number(mesh.userData.baseYaw) || 0
  const relative = bearing - baseYaw
  if (Number(mesh.userData.viewIndex) >= 0) return
  const view = ((Math.round(relative / (Math.PI * 2 / HERO_TREE_LOD.views)) % HERO_TREE_LOD.views) + HERO_TREE_LOD.views) % HERO_TREE_LOD.views
  mesh.userData.viewIndex = view
  map.offset.x = view / HERO_TREE_LOD.views
  map.needsUpdate = true
}
