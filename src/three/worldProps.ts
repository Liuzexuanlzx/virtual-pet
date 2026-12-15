import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { mountSimReadyProp, type SimReadyPropName } from './simreadyProps'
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

export interface VampireHunterTreePack {
  pineMeshes: THREE.Mesh[]
  fantasyTree: THREE.Mesh | null
  fantasyVariants?: THREE.Mesh[]
  fantasyDepthMat?: THREE.Material | null
}

function normalizeTreeGeometry(mesh: THREE.Mesh, boostVertexColors = false): THREE.BufferGeometry {
  const geo = mesh.geometry.clone()
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const center = bb.getCenter(new THREE.Vector3())
  const height = Math.max(bb.max.y - bb.min.y, 0.001)
  geo.translate(-center.x, -bb.min.y, -center.z)
  geo.scale(1 / height, 1 / height, 1 / height)
  geo.computeVertexNormals()
  if (boostVertexColors && geo.attributes.color) {
    const col = geo.attributes.color
    for (let i = 0; i < col.count; i++) {
      const r = col.getX(i)
      const g = col.getY(i)
      const b = col.getZ(i)
      // Distinguish warm trunk (r > g) from stylized pine foliage (g >= r)
      if (g >= r) {
        col.setXYZ(
          i,
          Math.min(1, r * 3.4 + 0.06),
          Math.min(1, g * 4.4 + 0.14),
          Math.min(1, b * 3.2 + 0.05),
        )
      } else {
        col.setXYZ(
          i,
          Math.min(1, r * 4.2 + 0.08),
          Math.min(1, g * 3.8 + 0.05),
          Math.min(1, b * 3.2 + 0.03),
        )
      }
    }
    col.needsUpdate = true
  }
  return geo
}

export async function loadVampireHunterTrees(): Promise<VampireHunterTreePack | null> {
  try {
    const fbxLoader = new FBXLoader()
    const texLoader = new THREE.TextureLoader()
    const [fantasyGroup, branchTex] = await Promise.all([
      fbxLoader.loadAsync(`${assetBase}models/world/props/fantasy_tree_1.fbx`),
      texLoader.loadAsync(`${assetBase}models/world/props/fantasy_tree_branches.png`).catch(() => null),
    ])

    if (branchTex) {
      branchTex.colorSpace = THREE.SRGBColorSpace
      branchTex.anisotropy = 4
    }

    // 5 rich Ghibli-inspired sunlit foliage & bark palettes for natural forest color variety
    const palettes: Array<{ bark: string; leaf: string }> = [
      { bark: '#73533b', leaf: '#c8ea89' }, // sunlit spring lime-green
      { bark: '#6a4d38', leaf: '#89c874' }, // lush meadow emerald
      { bark: '#5e4535', leaf: '#649e6b' }, // deep forest sage-green
      { bark: '#7a593f', leaf: '#d7d176' }, // warm sunlit olive-gold
      { bark: '#6f4e37', leaf: '#eab86e' }, // soft golden-amber accent
    ]

    const fantasyVariants: THREE.Mesh[] = []
    let baseGeo: THREE.BufferGeometry | null = null
    let matSlots: string[] = []
    fantasyGroup.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || mesh.name !== 'tree_1_LOD2') return
      baseGeo = normalizeTreeGeometry(mesh, false)
      const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      matSlots = srcMats.map(m => m?.name ?? '')
    })

    if (!baseGeo) return null

    for (const p of palettes) {
      const barkMat = new THREE.MeshStandardMaterial({
        color: p.bark,
        roughness: 0.92,
        metalness: 0,
      })
      const leafMat = new THREE.MeshStandardMaterial({
        map: branchTex,
        color: p.leaf,
        roughness: 0.82,
        metalness: 0,
        alphaTest: 0.42,
        transparent: false,
        depthWrite: true,
        side: THREE.DoubleSide,
      })
      const mapped = matSlots.map(name => (/branch|leaf/i.test(name) ? leafMat : barkMat))
      fantasyVariants.push(new THREE.Mesh(baseGeo, mapped.length > 1 ? mapped : mapped[0]))
    }

    const fantasyDepthMat = branchTex
      ? new THREE.MeshDepthMaterial({
          map: branchTex,
          alphaTest: 0.42,
          depthPacking: THREE.RGBADepthPacking,
        })
      : null

    return {
      pineMeshes: [],
      fantasyTree: fantasyVariants[0],
      fantasyVariants,
      fantasyDepthMat,
    }
  } catch (error) {
    console.warn('Vampire-Hunter fantasy tree failed to load; falling back to billboards', error)
    return null
  }
}

export const VILLAGE_BUILDING_SPECS: Array<{ file: string; x: number; z: number; rotY: number; height: number; clearRadius: number }> = [
  // Core village square & cottages
  { file: 'Inn.fbx', x: -16, z: -15, rotY: 0.55, height: 8.6, clearRadius: 7.4 },
  { file: 'House_1.fbx', x: 17, z: -13, rotY: -0.65, height: 6.9, clearRadius: 6.4 },
  { file: 'House_2.fbx', x: -19, z: 12, rotY: 1.15, height: 6.7, clearRadius: 6.4 },
  { file: 'House_3.fbx', x: 20, z: 13, rotY: -1.15, height: 6.9, clearRadius: 6.4 },
  { file: 'House_4.fbx', x: 1, z: -26, rotY: 0.08, height: 6.6, clearRadius: 6.4 },
  // Additional specialized village buildings
  { file: 'Blacksmith.fbx', x: 27, z: -2, rotY: -1.45, height: 7.4, clearRadius: 7.0 },
  { file: 'Sawmill.fbx', x: -29, z: -2, rotY: 1.48, height: 7.2, clearRadius: 7.2 },
  { file: 'Stable.fbx', x: -27, z: 25, rotY: 0.95, height: 7.0, clearRadius: 7.2 },
  { file: 'Mill.fbx', x: -14, z: 28, rotY: 0.72, height: 11.2, clearRadius: 7.4 },
  { file: 'Bell_Tower.fbx', x: 24, z: -28, rotY: -0.5, height: 13.5, clearRadius: 7.0 },
  // Plaza & garden landmarks
  { file: 'Gazebo.fbx', x: 12.5, z: 2.2, rotY: -0.4, height: 4.4, clearRadius: 4.8 },
  { file: 'Well.fbx', x: -9.5, z: 3.5, rotY: 0.4, height: 2.8, clearRadius: 3.6 },
  { file: 'MarketStand_1.fbx', x: 9.5, z: 10.2, rotY: -0.75, height: 3.0, clearRadius: 4.0 },
  { file: 'MarketStand_2.fbx', x: 13.8, z: 8.6, rotY: -1.05, height: 3.0, clearRadius: 4.0 },
  // Cozy village dressing props
  { file: 'Cart.fbx', x: -21.5, z: 23.2, rotY: 0.45, height: 1.65, clearRadius: 2.6 },
  { file: 'Hay.fbx', x: -24.0, z: 21.8, rotY: 0.2, height: 1.2, clearRadius: 2.2 },
  { file: 'Barrel.fbx', x: -12.6, z: -12.0, rotY: 0.3, height: 1.05, clearRadius: 1.8 },
  { file: 'Crate.fbx', x: -11.4, z: -12.4, rotY: 0.85, height: 0.95, clearRadius: 1.8 },
  { file: 'Barrel.fbx', x: 23.2, z: -1.8, rotY: 1.1, height: 1.05, clearRadius: 1.8 },
  { file: 'Crate.fbx', x: 11.4, z: 11.4, rotY: 0.5, height: 0.9, clearRadius: 1.8 },
  { file: 'Bonfire_Lit.fbx', x: -7.5, z: -10.5, rotY: 0.0, height: 1.25, clearRadius: 2.8 },
  { file: 'Bench_1.fbx', x: 10.2, z: 0.4, rotY: 0.9, height: 0.95, clearRadius: 2.0 },
]

export function createVampireHunterForest(
  parent: THREE.Object3D,
  anchors: readonly AmbientTreeInstance[],
  pack: VampireHunterTreePack,
): THREE.Group | null {
  const variants = pack.fantasyVariants && pack.fantasyVariants.length > 0
    ? pack.fantasyVariants
    : pack.fantasyTree ? [pack.fantasyTree] : []
  const clearAnchors = anchors.filter(a =>
    VILLAGE_BUILDING_SPECS.every(b => Math.hypot(a.x - b.x, a.z - b.z) >= b.clearRadius),
  )
  if (clearAnchors.length === 0 || variants.length === 0) return null
  const group = new THREE.Group()
  group.name = 'vampire-hunter-tree-forest'

  // Distribute trees across 5 natural color palettes (with ~14% warm golden-amber accents)
  const pickVariant = (anchor: AmbientTreeInstance, index: number) => {
    const hash = Math.abs(Math.sin(anchor.x * 12.9898 + anchor.z * 78.233 + index) * 43758.5453) % 1
    if (variants.length >= 5) {
      if (hash < 0.26) return 0 // spring lime
      if (hash < 0.54) return 1 // meadow emerald
      if (hash < 0.74) return 2 // deep sage
      if (hash < 0.88) return 3 // sunlit olive-gold
      return 4                  // golden-amber accent
    }
    return index % variants.length
  }

  // Group by (variant, spatial quadrant) for rich colors + fast frustum culling
  const buckets = new Map<string, { mesh: THREE.Mesh; items: AmbientTreeInstance[] }>()
  clearAnchors.forEach((anchor, index) => {
    const vIdx = pickVariant(anchor, index)
    const q = (anchor.x >= 0 ? 1 : 0) + (anchor.z >= 0 ? 2 : 0)
    const key = `${vIdx}_${q}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { mesh: variants[vIdx], items: [] }
      buckets.set(key, bucket)
    }
    bucket.items.push(anchor)
  })

  const dummy = new THREE.Object3D()
  for (const bucket of buckets.values()) {
    if (bucket.items.length === 0) continue
    const instanced = new THREE.InstancedMesh(bucket.mesh.geometry, bucket.mesh.material, bucket.items.length)
    instanced.castShadow = true
    instanced.receiveShadow = true
    if (pack.fantasyDepthMat) instanced.customDepthMaterial = pack.fantasyDepthMat
    instanced.frustumCulled = true
    bucket.items.forEach((anchor, i) => {
      const h = Math.max(4.6, anchor.height * 1.18)
      const widthJitter = 0.92 + anchor.tone * 0.18
      dummy.position.set(anchor.x, -0.1, anchor.z)
      dummy.rotation.set(0, anchor.rotation, 0)
      dummy.scale.set(h * widthJitter, h, h * widthJitter)
      dummy.updateMatrix()
      instanced.setMatrixAt(i, dummy.matrix)
    })
    instanced.instanceMatrix.needsUpdate = true
    instanced.computeBoundingSphere()
    group.add(instanced)
  }

  // Subtle grounded contact shadow circles to anchor trunks in soft bounce light
  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = shadowCanvas.height = 128
  const sg = shadowCanvas.getContext('2d')
  if (sg) {
    const grad = sg.createRadialGradient(64, 64, 8, 64, 64, 62)
    grad.addColorStop(0, 'rgba(26, 44, 34, 0.28)')
    grad.addColorStop(0.6, 'rgba(26, 44, 34, 0.12)')
    grad.addColorStop(1, 'rgba(26, 44, 34, 0)')
    sg.fillStyle = grad
    sg.fillRect(0, 0, 128, 128)
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas)
  const shadowGeo = new THREE.PlaneGeometry(1, 1)
  shadowGeo.rotateX(-Math.PI / 2)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  })
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, clearAnchors.length)
  shadows.frustumCulled = false
  clearAnchors.forEach((anchor, i) => {
    const r = Math.max(3.6, anchor.height * 0.85)
    dummy.position.set(anchor.x, 0.03, anchor.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(r, 1, r)
    dummy.updateMatrix()
    shadows.setMatrixAt(i, dummy.matrix)
  })
  shadows.instanceMatrix.needsUpdate = true
  group.add(shadows)

  parent.add(group)
  return group
}

function makeBuildingTexture(
  kind: 'plaster' | 'wood' | 'roof' | 'stone' | 'window',
  baseHex: string,
  accentHex: string,
  repeat: [number, number],
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  if (!g) return null

  g.fillStyle = baseHex
  g.fillRect(0, 0, 256, 256)

  if (kind === 'plaster') {
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % 256
      const y = (i * 139) % 256
      const r = 6 + (i % 18)
      g.fillStyle = i % 2 === 0 ? 'rgba(255,250,238,0.16)' : 'rgba(176,154,120,0.12)'
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'wood') {
    for (let row = 0; row < 8; row++) {
      const y = row * 32
      g.fillStyle = row % 2 === 0 ? 'rgba(255,232,198,0.08)' : 'rgba(42,22,10,0.10)'
      g.fillRect(0, y, 256, 30)
      g.fillStyle = 'rgba(34,18,8,0.28)'
      g.fillRect(0, y + 30, 256, 2)
      g.strokeStyle = accentHex
      g.globalAlpha = 0.22
      g.lineWidth = 1.4
      for (let s = 0; s < 3; s++) {
        g.beginPath()
        g.moveTo(0, y + 7 + s * 9)
        g.bezierCurveTo(85, y + 4 + s * 9, 170, y + 11 + s * 9, 256, y + 7 + s * 9)
        g.stroke()
      }
      g.globalAlpha = 1
    }
  } else if (kind === 'roof') {
    const rows = 8
    const cols = 6
    const rw = 256 / cols
    const rh = 256 / rows
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (rw * 0.5)
      for (let col = -1; col <= cols; col++) {
        const x = col * rw + offset
        const y = r * rh
        const shade = ((r * 7 + col * 13) & 3) * 0.045
        g.fillStyle = shade > 0.06 ? 'rgba(255,244,226,0.12)' : 'rgba(18,24,28,0.12)'
        g.fillRect(x + 1, y + 1, rw - 2, rh - 2)
        g.strokeStyle = accentHex
        g.globalAlpha = 0.34
        g.lineWidth = 1.5
        g.strokeRect(x + 1, y + 1, rw - 2, rh - 2)
        g.globalAlpha = 1
      }
    }
  } else if (kind === 'stone') {
    const rows = 6
    const rh = 256 / rows
    for (let r = 0; r < rows; r++) {
      const y = r * rh
      let x = -((r * 29) % 44)
      let idx = 0
      while (x < 256) {
        const w = 38 + ((r * 17 + idx * 23) % 28)
        g.fillStyle = idx % 3 === 0 ? 'rgba(255,250,238,0.12)' : idx % 3 === 1 ? 'rgba(42,40,36,0.12)' : 'rgba(140,132,116,0.1)'
        g.fillRect(x + 2, y + 2, w - 4, rh - 4)
        g.strokeStyle = accentHex
        g.globalAlpha = 0.36
        g.lineWidth = 2.4
        g.strokeRect(x + 1, y + 1, w - 2, rh - 2)
        g.globalAlpha = 1
        x += w
        idx++
      }
    }
  } else if (kind === 'window') {
    const grad = g.createRadialGradient(128, 128, 18, 128, 128, 140)
    grad.addColorStop(0, '#fff4cc')
    grad.addColorStop(1, '#e8b968')
    g.fillStyle = grad
    g.fillRect(0, 0, 256, 256)
    g.strokeStyle = '#5c3c24'
    g.lineWidth = 10
    for (let i = 64; i < 256; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke()
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 4
  return tex
}

function storybookBuildingMaterial(rawName: string): THREE.MeshStandardMaterial {
  const n = rawName.toLowerCase()
  if (n.includes('window')) {
    const map = makeBuildingTexture('window', '#ffe5a8', '#5c3c24', [2, 2])
    return new THREE.MeshStandardMaterial({
      color: '#fff1cc',
      map,
      emissive: '#ffcf72',
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.05,
    })
  }
  if (n.includes('rooftiles_red') || n.includes('roof_red')) {
    const map = makeBuildingTexture('roof', '#c96b4d', '#7c3925', [4, 4])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.04, roughness: 0.84, metalness: 0 })
  }
  if (n.includes('roof')) {
    const map = makeBuildingTexture('roof', '#4e7a82', '#2b4950', [4, 4])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.04, roughness: 0.84, metalness: 0 })
  }
  if (n.includes('plaster') || n.includes('beige') || n.includes('bag')) {
    const map = makeBuildingTexture('plaster', '#f4ebd6', '#d6c6a8', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.025, roughness: 0.9, metalness: 0 })
  }
  if (n.includes('wood_light') || n.includes('wood_side')) {
    const map = makeBuildingTexture('wood', '#a97b53', '#6b472a', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.035, roughness: 0.86, metalness: 0 })
  }
  if (n.includes('wood')) {
    const map = makeBuildingTexture('wood', '#7a5337', '#422816', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.04, roughness: 0.88, metalness: 0 })
  }
  if (n.includes('stone_light')) {
    const map = makeBuildingTexture('stone', '#beb9ac', '#7d776a', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.045, roughness: 0.92, metalness: 0 })
  }
  if (n.includes('stone_dark')) {
    const map = makeBuildingTexture('stone', '#7f7d75', '#4b4943', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.045, roughness: 0.92, metalness: 0 })
  }
  if (n.includes('stone')) {
    const map = makeBuildingTexture('stone', '#9b988e', '#5d5a52', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: 0.045, roughness: 0.92, metalness: 0 })
  }
  if (n.includes('green')) {
    return new THREE.MeshStandardMaterial({ color: '#6ca35c', roughness: 0.88, metalness: 0 })
  }
  if (n.includes('fire') || n.includes('flame') || n.includes('ember')) {
    return new THREE.MeshStandardMaterial({ color: '#ff9b42', emissive: '#ff7b24', emissiveIntensity: 1.4, roughness: 0.4 })
  }
  if (n.includes('hay') || n.includes('straw')) {
    const map = makeBuildingTexture('wood', '#dfb96b', '#a8843e', [3, 3])
    return new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.94, metalness: 0 })
  }
  const map = makeBuildingTexture('plaster', '#e4dac4', '#c5b79c', [2, 2])
  return new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.88, metalness: 0 })
}

export async function loadAndPlaceVillageBuildings(parent: THREE.Object3D): Promise<THREE.Group | null> {
  const specs = VILLAGE_BUILDING_SPECS
  try {
    const loader = new FBXLoader()
    const matCache = new Map<string, THREE.MeshStandardMaterial>()
    const getMat = (name: string) => {
      const key = name.toLowerCase()
      if (!matCache.has(key)) matCache.set(key, storybookBuildingMaterial(name))
      return matCache.get(key)!
    }

    const loaded = await Promise.all(
      specs.map(async spec => {
        try {
          const obj = await loader.loadAsync(`${assetBase}models/world/buildings/${spec.file}`)
          return { spec, obj }
        } catch {
          return null
        }
      }),
    )

    const group = new THREE.Group()
    group.name = 'vampire-hunter-village-buildings'
    for (const item of loaded) {
      if (!item) continue
      const { spec, obj } = item
      obj.traverse(child => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.castShadow = true
        mesh.receiveShadow = true
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(m => getMat(m?.name ?? ''))
        } else {
          mesh.material = getMat(mesh.material?.name ?? '')
        }
      })
      obj.updateMatrixWorld(true)
      const bb = new THREE.Box3().setFromObject(obj)
      const size = bb.getSize(new THREE.Vector3())
      const center = bb.getCenter(new THREE.Vector3())
      const scale = spec.height / Math.max(size.y, 0.01)
      const wrapper = new THREE.Group()
      obj.scale.setScalar(scale)
      obj.position.set(-center.x * scale, -bb.min.y * scale - 0.04, -center.z * scale)
      wrapper.add(obj)
      wrapper.position.set(spec.x, 0, spec.z)
      wrapper.rotation.y = spec.rotY
      group.add(wrapper)
    }

    // Scatter open-source NVIDIA SimReady Central (marso by M-XR, CC-BY-4.0) 3D props across the village & plaza
    const simReadyWorldPlacements: Array<{ name: SimReadyPropName; x: number; z: number; height: number; rotY: number }> = [
      { name: 'carved_wooden_chest', x: -16.8, z: -13.6, height: 0.72, rotY: 0.42 },
      { name: 'carved_wooden_chest', x: 20.4, z: -16.8, height: 0.68, rotY: -0.55 },
      { name: 'kabocha_squash', x: -15.2, z: -12.8, height: 0.44, rotY: 0.2 },
      { name: 'kabocha_squash', x: -14.5, z: -13.3, height: 0.36, rotY: 1.4 },
      { name: 'kabocha_squash', x: 18.6, z: -15.4, height: 0.48, rotY: -0.8 },
      { name: 'potted_succulent', x: 5.4, z: 4.8, height: 0.56, rotY: 0.3 },
      { name: 'potted_succulent', x: -5.6, z: 5.2, height: 0.54, rotY: -0.4 },
      { name: 'ceramic_vase', x: 19.2, z: -17.2, height: 0.62, rotY: 0.6 },
    ]
    void Promise.all(
      simReadyWorldPlacements.map(p =>
        mountSimReadyProp(group, p.name, { pos: [p.x, 0, p.z], height: p.height, rotY: p.rotY }),
      ),
    )

    if (group.children.length === 0) return null
    parent.add(group)
    return group
  } catch (error) {
    console.warn('Village buildings failed to load', error)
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
