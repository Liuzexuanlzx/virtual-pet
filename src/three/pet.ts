import * as THREE from 'three'
import { createGLTFLoader } from './gltfLoader'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { darken, hexToHsl, hslToHex, lighten, resolvePart } from '../lib/color'
import { getSurfaceNormalTexture } from './surfaceDetail'
import { petMotionFor } from './petMotion'
import { buildMochiPetModel, isMochiSpecies } from './mochiPets'
import { buildRichAccessoryRig } from './accessories'
import { createMealStage, type FoodType, type MealRig } from './feeding'
import { CUSTOMIZE_SPECIES, UPRIGHT_CROWN_HEADWEAR, type AccessoryPos, type HeadwearAccessory, type PartColor, type PartId, type PetCustom, type Species } from '../types/pet'
import { applyStorybookRenderer, STORYBOOK_ART } from './artDirection'

export type Mood = 'happy' | 'sleepy' | 'excited'
export type PetGesture = 'head' | 'body' | 'tail' | 'hold' | 'relax'
export type PetPreview = PetGesture | 'play' | 'welcome'

export interface PetRigOptions {
  forWorld?: boolean
}

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** wide dumpling head + tiny body — the reference chibi proportion */
const HEAD = { c: V3(0, 1.02, 0), rx: 0.72, ry: 0.58, rz: 0.58 }
const BOD = { c: V3(0, 0.34, 0), rx: 0.33, ry: 0.28, rz: 0.28 }

type Ell = { c: THREE.Vector3; rx: number; ry: number; rz: number }

/** point + outward normal on an ellipsoid. theta: around Y from +z, v: -1..1 */
function surf(E: Ell, theta: number, v: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  const d = Math.max(-0.94, Math.min(0.94, v))
  const r = Math.sqrt(1 - d * d)
  const p = V3(E.c.x + Math.sin(theta) * E.rx * r, E.c.y + d * E.ry, E.c.z + Math.cos(theta) * E.rz * r)
  const n = V3((p.x - E.c.x) / (E.rx * E.rx), (p.y - E.c.y) / (E.ry * E.ry), (p.z - E.c.z) / (E.rz * E.rz)).normalize()
  return { p, n }
}

function mat(color: string, roughness = 0.85, metalness = 0.0) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    sheen: roughness >= 0.7 ? 0.55 : 0,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#fff4e4'),
  })
}

function withFurDetail<T extends THREE.Material>(material: T): T {
  const standard = material as unknown as THREE.MeshStandardMaterial
  if (standard.isMeshStandardMaterial && !standard.normalMap) {
    standard.normalMap = getSurfaceNormalTexture('fur', [2, 2], 73)
    standard.normalScale.set(0.05, 0.05)
    standard.userData.surfaceDetail = 'fur'
  }
  return material
}

function gradientTexture(c1: string, c2: string, dir: 'v' | 'h'): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = dir === 'v' ? g.createLinearGradient(0, 0, 0, 256) : g.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, c1)
  grad.addColorStop(1, c2)
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** a part material: solid color or vertical / horizontal gradient */
function partMat(pc: PartColor, roughness = 0.85): THREE.MeshStandardMaterial {
  if (pc.mode === 'solid') return withFurDetail(mat(pc.c1, roughness))
  return withFurDetail(new THREE.MeshPhysicalMaterial({
    map: gradientTexture(pc.c1, pc.c2, pc.mode === 'vertical' ? 'v' : 'h'),
    roughness,
    sheen: 0.58,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#fff4e4'),
  }))
}

function shadowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128)
  grad.addColorStop(0, 'rgba(23,23,23,0.3)')
  grad.addColorStop(0.55, 'rgba(23,23,23,0.13)')
  grad.addColorStop(1, 'rgba(23,23,23,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

type AddFn = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D,
  pos: [number, number, number], scale?: [number, number, number], rot?: [number, number, number]) => THREE.Mesh

export interface Rig {
  root: THREE.Group
  body: THREE.Object3D
  head: THREE.Group
  eyes: THREE.Group[]
  tail: THREE.Group | null
  ears: THREE.Object3D[]
  accessoryAnchor: THREE.Group
  accessoryType: string
  species?: Species
  feedingMouth?: THREE.Object3D
  closedMouth?: THREE.Object3D[]
  /** true for an imported sculpt — whole-model animation instead of per-part */
  chubby?: boolean
  /** upright model bounds, used to keep broad companions fully in frame */
  frame?: { height: number; width: number; depth: number }
  /** initial facing direction for imported models */
  defaultRotationY?: number
}

/** fixed accent colors per species — the signature details from the reference art */
const ACCENT: Partial<Record<Species, {
  eyeL: string; eyeR: string; eyeStyle: 'ring' | 'round' | 'xround' | 'arc' | 'lash'
  innerEar: string | null /** null = derive lighter from ear dye */
  darkTip: string | null  /** ear/tail tips, paws */
  mouth: string
  fringe: 'swirl' | 'bangs' | 'curls' | 'heart' | null
  fringeColor: string | null /** null = derive darker from head dye */
  fluff: boolean            /** scalloped cheek fluff */
  freckles: boolean
  cheekStripes: boolean
  whiskers: boolean
  stitches: boolean
  brows: 'dash' | 'arc' | 'dot' | null
}>> = {
  Fox: { eyeL: '#5a4638', eyeR: '#5a4638', eyeStyle: 'arc', innerEar: null, darkTip: '#5a4638', mouth: '#5a4638', fringe: null, fringeColor: null, fluff: false, freckles: false, cheekStripes: false, whiskers: false, stitches: false, brows: null },
  Bear: { eyeL: '#3a4a66', eyeR: '#3a4a66', eyeStyle: 'xround', innerEar: null, darkTip: null, mouth: '#7a4a42', fringe: 'bangs', fringeColor: null, fluff: false, freckles: false, cheekStripes: true, whiskers: false, stitches: false, brows: 'dot' },
  Rabbit: { eyeL: '#2b2b30', eyeR: '#2b2b30', eyeStyle: 'round', innerEar: null, darkTip: null, mouth: '#5a4c46', fringe: null, fringeColor: null, fluff: false, freckles: false, cheekStripes: false, whiskers: false, stitches: false, brows: null },
}

function buildAccessoryRig(type: PetCustom['accessory'], a: THREE.Group, add: AddFn, color?: string) {
  buildRichAccessoryRig(type, a, add, color)
}

/** chubby blob approximation for accessory placement (sitting cat, ~1.12 tall) */
const CHUBBY_SURF: Ell = { c: V3(0, 0.58, 0), rx: 0.56, ry: 0.54, rz: 0.5 }

/** position an accessory on the head / body surface */
export function layoutAccessoryOn(rig: Rig, pos: AccessoryPos) {
  if (rig.frame && rig.chubby && rig.body.children.length) {
    rig.root.updateMatrixWorld(true)
    const rootRotation = rig.root.getWorldQuaternion(new THREE.Quaternion())
    const width = rig.frame.width
    const height = rig.frame.height
    const depth = rig.frame.depth
    const scale = rig.root.getWorldScale(V3(1, 1, 1)).x
    const center = rig.root.getWorldPosition(V3(0, 0, 0))
    const isUpright = UPRIGHT_CROWN_HEADWEAR.has(rig.accessoryType as HeadwearAccessory)

    // Collect primary head/body meshes so top-of-head hats perch cleanly on the crown between tall ears!
    const bodyTargets: THREE.Object3D[] = []
    rig.body.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && !m.userData.isFurShell && m.userData.dyeZone === 'body') bodyTargets.push(m)
    })
    const rayTargets = (isUpright && bodyTargets.length > 0) ? bodyTargets : [rig.body]

    if (isUpright) {
      // Cast downward onto the top of the head dome so hats, crowns, flowers, halos, and sprouts sit upright!
      const lx = pos.x * width * 0.30
      const lz = (0.78 - pos.y) * depth * 0.42
      const worldOffset = V3(lx * scale, (height + 0.8) * scale, lz * scale).applyQuaternion(rootRotation)
      const downDir = V3(0, -1, 0).applyQuaternion(rootRotation).normalize()
      const ray = new THREE.Raycaster(center.clone().add(worldOffset), downDir, 0, (height + 1.8) * scale)
      const hit = ray.intersectObjects(rayTargets, true).find(item => item.face)
      if (hit?.face) {
        const point = rig.root.worldToLocal(hit.point.clone())
        const seatOffset = rig.accessoryType === 'Flower crown' || rig.accessoryType === 'Pearl headband'
          ? -0.04
          : rig.accessoryType === 'Knit hat'
            ? -0.03
            : -0.01
        rig.accessoryAnchor.position.set(point.x, point.y + seatOffset, point.z)
        rig.accessoryAnchor.rotation.set((0.82 - pos.y) * 0.42, 0, -pos.x * 0.48)
        rig.accessoryAnchor.scale.setScalar(rig.species === 'Bitsy' ? 0.72 : 1)
        return
      }
    }

    const x = pos.x * width * (rig.species === 'Bitsy' ? 0.55 : 0.35) * scale
    const y = Math.max(height * 0.04, Math.min(height * 0.98, pos.y * height + height * 0.02)) * scale
    const rayDirection = V3(0, 0, -1)
    const nearby = [[0, 0], [0, 0.06], [0, -0.06], [-0.06, 0], [0.06, 0], [0, -0.12], [-0.12, 0], [0.12, 0], [-0.06, -0.08], [0.06, -0.08], [0, -0.2], [-0.2, 0], [0.2, 0], [-0.2, -0.15], [0.2, -0.15], [0, -0.3]]
    for (const [dx, dy] of nearby) {
      const origin = center.clone().add(V3(x + dx * width * scale, y + dy * height * scale, depth * scale + 1))
      const ray = new THREE.Raycaster(origin, rayDirection, 0, depth * scale + 2)
      const hit = ray.intersectObjects(rayTargets, true).find(item => item.face)
      if (!hit?.face) continue
      const worldNormal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize()
      if (worldNormal.dot(rayDirection) > 0) worldNormal.negate()
      const localNormal = worldNormal.applyQuaternion(rootRotation.clone().invert()).normalize()
      const point = rig.root.worldToLocal(hit.point.clone())
      rig.accessoryAnchor.position.copy(point).addScaledVector(localNormal, 0.075)
      rig.accessoryAnchor.quaternion.setFromUnitVectors(V3(0, 0, 1), localNormal)
      return
    }
  }
  const theta = pos.x * 1.05
  const v = pos.y * 2 - 1
  const onHead = pos.y > 0.42
  const importedSurface = rig.frame ? {
    c: V3(0, rig.frame.height * 0.52, 0),
    rx: Math.min(0.64, rig.frame.width * 0.4),
    ry: rig.frame.height * 0.5,
    rz: Math.min(0.52, rig.frame.depth * 0.35),
  } : CHUBBY_SURF
  const { p, n } = rig.chubby ? surf(importedSurface, theta, v) : surf(onHead ? HEAD : BOD, theta, v)
  rig.accessoryAnchor.position.copy(p).addScaledVector(n, 0.08)
  if (UPRIGHT_CROWN_HEADWEAR.has(rig.accessoryType as HeadwearAccessory)) {
    rig.accessoryAnchor.rotation.set(0.08, 0, -pos.x * 0.4)
  } else {
    rig.accessoryAnchor.quaternion.setFromUnitVectors(V3(0, 0, 1), n)
  }
}

export function disposeRig(root: THREE.Object3D) {
  root.userData.disposed = true
  root.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      if (!m.geometry.userData?.shared) m.geometry.dispose()
      const mm = m.material as THREE.Material | THREE.Material[]
      if (Array.isArray(mm)) mm.forEach(x => { if (!x.userData?.shared) x.dispose() }); else if (!mm.userData?.shared) mm.dispose()
    }
  })
}

// ———————————————————————— sculpted GLB companions ————————————————————————
// Chubby: "Cute chubby cat" by Akyelle, Thingiverse thing:6826464 (CC BY-NC-SA)
// Bitsy: "Bitsy, the spider" by megaku on Thingiverse (CC BY-NC)
// Calico / Boo / Wisp / Bunny / Axolotl: owner-supplied assets, see public/models credits.

const addMesh: AddFn = (geo, m, parent, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
  const mesh = new THREE.Mesh(geo, m)
  mesh.position.set(...pos)
  mesh.scale.set(...scale)
  mesh.rotation.set(...rot)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}

interface GlbSpec {
  file: string
  /** target world height once upright (before user size) */
  height: number
  rotX?: number
  rotY?: number
  rotZ?: number
  defaultRotationY?: number
  /** pattern lives in vertex colors — dye tints instead of replacing */
  vertexColored?: boolean
  /** dye zone per mesh; null keeps the original material (eyes, stripes, hat …) */
  zoneOf: (mesh: THREE.Mesh) => PartId | null
}

const AXO_BODY = ['mid_pink', 'mid_dark_pink', 'dark_mid_purp_pink', 'dark_purp_pink']

export const GLB_SPECIES: Partial<Record<Species, GlbSpec>> = {
  Chubby: { file: 'chubby_cat.glb', height: 1.12, zoneOf: m => m.name.includes('pillow') ? 'pillow' : 'body' },
  Calico: {
    file: 'cute_cat.glb', height: 1.5, rotX: Math.PI / 2, vertexColored: true,
    zoneOf: m => m.name.startsWith('Group13455') ? 'ears' : m.name.startsWith('Group28359') ? 'fish' : m.name.startsWith('ZBrush') ? 'body' : null,
  },
  Boo: { file: 'cute_ghost.glb', height: 1.3, rotX: Math.PI / 2, zoneOf: m => m.name.startsWith('Cube') ? 'body' : null },
  Wisp: { file: 'cute_spooky_cat.glb', height: 1.3, rotX: Math.PI / 2, defaultRotationY: Math.PI / 2, zoneOf: m => m.name === 'Quad_Sphere' ? 'body' : null },
  Bunny: {
    file: 'cute_rabbit.glb', height: 1.6, rotX: Math.PI / 2,
    zoneOf: m => { const n = (m.material as THREE.Material)?.name ?? ''; return n === 'Material.007' ? 'body' : n === 'Material.008' ? 'accent' : null },
  },
  Axolotl: {
    file: 'pink_axolotl.fbx', height: 1.35,
    zoneOf: m => { const n = (m.material as THREE.Material)?.name ?? ''; return AXO_BODY.includes(n) ? 'body' : n.includes('pink') ? 'accent' : null },
  },
  Bitsy: { file: 'bitsy.glb', height: 1.15, zoneOf: m => m.name.startsWith('eye') ? 'eyes' : 'body' },
}

interface GlbModel {
  scene: THREE.Group
  scale: number
  offset: THREE.Vector3
  rotX: number
  rotY: number
  rotZ: number
  frame: { height: number; width: number; depth: number }
  /** dominant original lightness per zone — lets solid dyes keep the model's shading */
  zoneBaseL: Partial<Record<PartId, number>>
}

const glbCache = new Map<string, Promise<GlbModel>>()

/** planar UVs in the upright model's axes, so imported Z-up sculpts still dye top-to-bottom */
function addPlanarUV(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4) {
  const pos = geo.getAttribute('position')
  geo.computeBoundingBox()
  const bb = matrix ? geo.boundingBox!.clone().applyMatrix4(matrix) : geo.boundingBox!
  const dx = bb.max.x - bb.min.x || 1
  const dy = bb.max.y - bb.min.y || 1
  const uv = new Float32Array(pos.count * 2)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    if (matrix) p.applyMatrix4(matrix)
    uv[i * 2] = (p.x - bb.min.x) / dx
    uv[i * 2 + 1] = (p.y - bb.min.y) / dy
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function shiftL(hex: string, dl: number): string {
  const { h, s, l } = hexToHsl(hex)
  return hslToHex(h, s, Math.max(6, Math.min(96, l + dl)))
}

function loadGlb(spec: GlbSpec): Promise<GlbModel> {
  const hit = glbCache.get(spec.file)
  if (hit) return hit
  const p = (async (): Promise<GlbModel> => {
    const scene = spec.file.endsWith('.fbx')
      ? await new FBXLoader().loadAsync('/models/' + spec.file)
      : (await createGLTFLoader().loadAsync('/models/' + spec.file)).scene

    const freq = new Map<PartId, Map<string, number>>()
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.userData.shared = true // clones share buffers — never dispose
      if (!m.geometry.getAttribute('uv')) addPlanarUV(m.geometry)
      const mat = m.material as THREE.MeshStandardMaterial
      if (mat) mat.userData.shared = true // untouched meshes keep these shared materials
      const color = mat?.color ? '#' + mat.color.getHexString() : '#ffffff'
      m.userData.origColor = color
      const zone = spec.zoneOf(m)
      if (zone) {
        if (!freq.has(zone)) freq.set(zone, new Map())
        const f = freq.get(zone)!
        f.set(color, (f.get(color) ?? 0) + 1)
      }
    })
    const zoneBaseL: Partial<Record<PartId, number>> = {}
    for (const [zone, f] of freq) {
      let best = '#ffffff', n = -1
      for (const [hex, c] of f) if (c > n) { best = hex; n = c }
      zoneBaseL[zone] = hexToHsl(best).l
    }

    // normalize: upright fix, scale to target height, sit on the floor, centered
    const holder = new THREE.Group()
    holder.rotation.set(spec.rotX ?? 0, spec.rotY ?? 0, spec.rotZ ?? 0)
    holder.add(scene)
    holder.updateMatrixWorld(true)
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && spec.zoneOf(m)) addPlanarUV(m.geometry, m.matrixWorld)
    })
    const bb = new THREE.Box3().setFromObject(holder)
    const size = bb.getSize(new THREE.Vector3())
    const ctr = bb.getCenter(new THREE.Vector3())
    const scale = Math.min(spec.height / (size.y || 1), 1.65 / (size.x || 1))
    const offset = new THREE.Vector3(-ctr.x * scale, -bb.min.y * scale, -ctr.z * scale)
    const frame = { height: size.y * scale, width: size.x * scale, depth: size.z * scale }
    return { scene, scale, offset, rotX: spec.rotX ?? 0, rotY: spec.rotY ?? 0, rotZ: spec.rotZ ?? 0, frame, zoneBaseL }
  })()
  glbCache.set(spec.file, p)
  void p.catch(() => { if (glbCache.get(spec.file) === p) glbCache.delete(spec.file) })
  return p
}

function visibleMeshBounds(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    mesh.geometry.computeBoundingBox()
    const bounds = mesh.geometry.boundingBox
    if (!bounds) return
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          point.set(x, y, z).applyMatrix4(mesh.matrixWorld)
          box.expandByPoint(point)
        }
      }
    }
  })
  return box
}

function buildGlbRig(custom: PetCustom, spec: GlbSpec, options: PetRigOptions): Rig {
  const root = new THREE.Group()
  root.scale.setScalar(custom.size ?? 1)

  const inner = new THREE.Group() // model goes here; whole-body breathing target
  root.add(inner)

  loadGlb(spec).then(model => {
    if (root.userData.disposed) return
    const clone = model.scene.clone(true)
    clone.rotation.set(model.rotX, model.rotY, model.rotZ)
    clone.scale.setScalar(model.scale)
    clone.position.copy(model.offset)

    const mats = new Map<string, THREE.Material>()
    const matFor = (key: string, make: () => THREE.Material) => {
      if (!mats.has(key)) mats.set(key, withFurDetail(make()))
      return mats.get(key)!
    }
    let removedHomeBase = false
    const homeOnlyObjects: THREE.Object3D[] = []
    if (options.forWorld) {
      clone.traverse(object => {
        const mesh = object as THREE.Mesh
        const materialNames = mesh.isMesh
          ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(material => material?.name ?? '').join(' ')
          : ''
        const identity = `${object.name} ${materialNames}`.toLowerCase()
        if (/(^|[^a-z])(pillow|cushion|floor.?pad|base.?pad)([^a-z]|$)/.test(identity)) homeOnlyObjects.push(object)
      })
      for (const object of homeOnlyObjects.reverse()) object.removeFromParent()
      removedHomeBase = homeOnlyObjects.length > 0
    }
    clone.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      const zone = spec.zoneOf(m)
      if (!zone) return // original look (eyes / stripes / hat)
      m.userData.dyeZone = zone
      const pc = resolvePart(custom, zone)
      if (spec.vertexColored) {
        m.material = matFor(zone + pc.mode, () => new THREE.MeshPhysicalMaterial({ color: pc.mode === 'solid' ? pc.c1 : '#ffffff', map: pc.mode === 'solid' ? null : gradientTexture(pc.c1, pc.c2, pc.mode === 'vertical' ? 'v' : 'h'), vertexColors: true, roughness: 0.84, sheen: 0.55, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff4e4') }))
      } else if (pc.mode === 'solid') {
        // keep the source shading: shift lightness by the mesh's original offset
        const delta = hexToHsl(m.userData.origColor as string).l - (model.zoneBaseL[zone] ?? 0)
        const hex = shiftL(pc.c1, delta)
        m.material = matFor(zone + hex, () => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.86, sheen: 0.58, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff4e4') }))
      } else {
        m.material = matFor(zone + pc.mode, () => partMat(pc, 0.86))
      }
    })
    if (removedHomeBase) {
      const bounds = visibleMeshBounds(clone)
      if (Number.isFinite(bounds.min.y)) clone.position.y -= bounds.min.y
      root.userData.homeOnlyPartsHidden = true
    }
    inner.add(clone)
    rig.frame = model.frame
    layoutAccessoryOn(rig, root.userData.accessoryPos ?? { x: 0, y: 0.85 })
    root.userData.onFrame?.()
  }).catch(error => {
    console.warn(`${spec.file} failed to load`, error)
    if (!root.userData.disposed) root.userData.onLoadError?.()
  })

  const accessoryAnchor = new THREE.Group()
  if (custom.species === 'Bitsy') accessoryAnchor.scale.setScalar(0.72)
  const rig: Rig = { root, body: inner, head: new THREE.Group(), eyes: [], tail: null, ears: [], accessoryAnchor, accessoryType: custom.accessory, species: custom.species, chubby: true }
  root.add(accessoryAnchor)
  buildAccessoryRig(custom.accessory, accessoryAnchor, addMesh, custom.accessoryColor)

  rig.defaultRotationY = spec.defaultRotationY ?? 0.12
  root.rotation.y = rig.defaultRotationY
  return rig
}

function buildFishRig(custom: PetCustom): Rig {
  const root = new THREE.Group()
  root.scale.setScalar(custom.size ?? 1)
  const body = new THREE.Group()
  const tail = new THREE.Group()
  tail.position.set(0, 0.3, -0.41)
  body.add(tail)
  root.add(body)
  const scales = partMat(resolvePart(custom, 'body'), 0.62)
  const fins = partMat(resolvePart(custom, 'tail'), 0.64)
  const belly = mat(lighten(custom.color, 24), 0.66)
  const sphere = new THREE.SphereGeometry(1, 24, 18)
  const add = (parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, rx: number, ry: number, rz: number) =>
    addMesh(sphere, material, parent, [x, y, z], [rx, ry, rz])

  add(body, scales, 0, 0.31, 0, 0.25, 0.27, 0.49)
  add(body, belly, 0, 0.185, 0.12, 0.2, 0.146, 0.34)
  add(body, fins, 0, 0.55, -0.12, 0.045, 0.12, 0.2).rotation.x = -0.35
  add(tail, fins, 0, 0.095, -0.185, 0.055, 0.13, 0.23).rotation.x = 0.46
  add(tail, fins, 0, -0.09, -0.185, 0.055, 0.12, 0.2).rotation.x = -0.44
  const eyeMaterial = mat('#342a37')
  const glint = mat('#fff9ee')
  const eyes = [-1, 1].map(side => {
    add(body, fins, side * 0.22, 0.26, 0.015, 0.045, 0.09, 0.16).rotation.y = -side * 0.32
    const eye = new THREE.Group()
    eye.position.set(side * 0.168, 0.375, 0.32)
    eye.userData.bx = eye.position.x
    body.add(eye)
    add(eye, eyeMaterial, 0, 0, 0, 0.048, 0.052, 0.037)
    add(eye, glint, side * 0.024, 0.019, 0.015, 0.016, 0.016, 0.016)
    return eye
  })
  const head = new THREE.Group()
  const accessoryAnchor = new THREE.Group()
  accessoryAnchor.scale.setScalar(0.7)
  root.add(head, accessoryAnchor)
  buildAccessoryRig(custom.accessory, accessoryAnchor, addMesh, custom.accessoryColor)
  const rig: Rig = {
    root, body, head, tail, eyes, ears: [], accessoryAnchor, accessoryType: custom.accessory,
    species: 'Fish', chubby: true, frame: { width: 0.55, height: 0.68, depth: 1.34 }, defaultRotationY: 0.8,
  }
  root.rotation.y = rig.defaultRotationY!
  if (custom.accessory !== 'None') layoutAccessoryOn(rig, custom.accessoryPos)
  return rig
}

export function buildPetRig(custom: PetCustom, options: PetRigOptions = {}): Rig {
  const rig = buildBaseRig(custom, options)
  for (const item of custom.extraAccessories ?? []) {
    const anchor = new THREE.Group()
    if (custom.species === 'Fish' || custom.species === 'Bitsy') anchor.scale.copy(rig.accessoryAnchor.scale)
    rig.root.add(anchor)
    buildAccessoryRig(item.accessory, anchor, addMesh, item.accessoryColor)
    layoutAccessoryOn({ ...rig, accessoryAnchor: anchor, accessoryType: item.accessory }, item.accessoryPos)
  }
  return rig
}

function buildBaseRig(custom: PetCustom, options: PetRigOptions): Rig {
  if (custom.species === 'Fish') {
    const rig = buildFishRig(custom)
    if (options.forWorld) rig.root.rotation.y = 0
    return rig
  }
  if (isMochiSpecies(custom.species)) {
    const root = new THREE.Group()
    root.scale.setScalar(custom.size ?? 1)
    const inner = new THREE.Group()
    root.add(inner)
    const built = buildMochiPetModel(custom.species, custom, Boolean(options.forWorld))
    inner.add(built.sculptRoot)
    const accessoryAnchor = new THREE.Group()
    root.add(accessoryAnchor)
    buildAccessoryRig(custom.accessory, accessoryAnchor, addMesh, custom.accessoryColor)
    const rig: Rig = {
      root,
      body: inner,
      head: new THREE.Group(),
      eyes: built.eyes,
      tail: built.tailPivot,
      ears: built.ears,
      accessoryAnchor,
      accessoryType: custom.accessory,
      species: custom.species,
      closedMouth: built.closedMouth,
      chubby: true,
      frame: built.frame,
      defaultRotationY: 0.12,
    }
    root.userData.furUniforms = built.furUniforms
    root.userData.onTick = (t: number, calm: number, anim: RigAnim) => {
      for (const u of built.furUniforms) {
        u.uTime.value = t
        u.uSwayLocal.value.set(-anim.pointer.x * 0.015 * calm, -0.008 * calm, -Math.sin(t * 1.4) * 0.006 * calm)
      }
      built.ears.forEach((ear, idx) => {
        const baseZ = (ear.userData.baseRotZ as number | undefined) ?? ear.rotation.z
        const sign = idx === 0 ? -1 : 1
        ear.rotation.z = baseZ + sign * Math.sin(t * 2.4 + idx * 0.6) * 0.045 * calm
      })
    }
    root.rotation.y = rig.defaultRotationY!
    return rig
  }
  const glb = GLB_SPECIES[custom.species]
  if (glb) return buildGlbRig(custom, glb, options)
  const A = ACCENT[custom.species]!
  const root = new THREE.Group()
  root.scale.setScalar(custom.size ?? 1)

  const C = (p: PartId) => resolvePart(custom, p)
  const headMat = partMat(C('head'))
  const bodyMat = partMat(C('body'))
  const bellyMat = partMat(C('belly'), 0.9)
  const earMat = partMat(C('ears'))
  const earInnerMat = mat(A.innerEar ?? lighten(C('ears').c1, 22), 0.9)
  const tipMat = A.darkTip ? mat(A.darkTip, 0.85) : null
  const muzzleMat = partMat(C('muzzle'), 0.9)
  const tailMat = partMat(C('tail'))
  const cheekMat = partMat(C('cheeks'), 0.95)
  const fringeMat = mat(A.fringeColor ?? darken(C('head').c1, 14), 0.9)
  const mouthMat = mat(A.mouth, 0.6)
  const pawMat = A.darkTip && custom.species === 'Fox' ? mat(A.darkTip, 0.85) : bodyMat

  const add: AddFn = (geo, m, parent, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(...pos)
    mesh.scale.set(...scale)
    mesh.rotation.set(...rot)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }

  // ——— little body ———
  const body = add(new THREE.SphereGeometry(1, 48, 36), bodyMat, root, [BOD.c.x, BOD.c.y, BOD.c.z], [BOD.rx, BOD.ry, BOD.rz])
  {
    const { p, n } = surf(BOD, 0, -0.2)
    const belly = add(new THREE.SphereGeometry(0.19, 36, 24), bellyMat, root, [p.x, p.y, p.z], [1, 1.1, 0.45])
    belly.quaternion.setFromUnitVectors(V3(0, 0, 1), n)
    belly.position.addScaledVector(n, -0.05)
  }
  // stubby arms
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.07, 0.13, 8, 16), pawMat, root, [sx * 0.32, 0.34, 0.07], [1, 1, 1], [0.15, 0, sx * 1.15])
  }
  // feet
  for (const sx of [-1, 1]) {
    add(new THREE.SphereGeometry(0.1, 24, 18), pawMat, root, [sx * 0.15, 0.06, 0.16], [1, 0.6, 1.35])
  }

  // ——— big dumpling head ———
  const head = new THREE.Group()
  head.position.copy(HEAD.c)
  root.add(head)
  add(new THREE.SphereGeometry(1, 64, 48), headMat, head, [0, 0, 0], [HEAD.rx, HEAD.ry, HEAD.rz])

  const h = (theta: number, v: number) => surf(HEAD, theta, v)
  /** normal-aligned placement (faces outward) */
  const place = (obj: THREE.Object3D, theta: number, v: number, embed = 0) => {
    const { p, n } = h(theta, v)
    obj.position.copy(p).sub(HEAD.c).addScaledVector(n, embed)
    obj.quaternion.setFromUnitVectors(V3(0, 0, 1), n)
  }
  /** surface placement that keeps the object upright (world axes) — for ears, fringes */
  const placeUp = (obj: THREE.Object3D, theta: number, v: number, embed = 0) => {
    const { p, n } = h(theta, v)
    obj.position.copy(p).sub(HEAD.c).addScaledVector(n, embed)
  }

  // scalloped cheek fluff (puppy, ghost)
  if (A.fluff) {
    const bumps: Array<[number, number, number]> = [[0.72, -0.08, 0.18], [0.88, -0.3, 0.165], [0.98, -0.52, 0.15]]
    for (const sx of [-1, 1]) for (const [theta, v, r] of bumps) {
      const b = new THREE.Group()
      place(b, sx * theta, v, -0.06)
      head.add(b)
      add(new THREE.SphereGeometry(r, 24, 18), headMat, b, [0, 0, 0], [1, 0.92, 0.72])
    }
  }

  // ——— face ———
  const eyes: THREE.Group[] = []
  for (const sx of [-1, 1]) {
    const g = new THREE.Group()
    const eyeV = A.eyeStyle === 'arc' || A.eyeStyle === 'lash' ? 0.02 : -0.04
    place(g, sx * 0.37, eyeV, 0.01)
    g.userData.bx = g.position.x
    head.add(g)
    const eyeColor = sx < 0 ? A.eyeL : A.eyeR
    if (A.eyeStyle === 'ring') {
      // big hollow ring eye with a white glint
      const ring = add(new THREE.TorusGeometry(0.088, 0.021, 12, 40), mat(eyeColor, 0.45), g, [0, 0, 0.01])
      ring.castShadow = false
      const glint = add(new THREE.CircleGeometry(0.021, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }), g, [-0.032, 0.036, 0.032])
      glint.castShadow = false
    } else if (A.eyeStyle === 'xround') {
      // dark round eye with a white × glint
      add(new THREE.SphereGeometry(0.078, 28, 20), mat(eyeColor, 0.3), g, [0, 0, 0], [1, 1.1, 0.5])
      for (const rz of [-0.7, 0.7]) {
        const x = add(new THREE.CapsuleGeometry(0.009, 0.05, 4, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), g, [0.012, 0.018, 0.045], [1, 1, 1], [0, 0, rz])
        x.castShadow = false
      }
    } else if (A.eyeStyle === 'arc') {
      // happy closed ∪ eye
      const arc = add(new THREE.TorusGeometry(0.075, 0.017, 8, 24, Math.PI), mat(eyeColor, 0.6), g, [0, 0, 0.015], [1, 0.62, 1], [0, 0, Math.PI])
      arc.castShadow = false
    } else if (A.eyeStyle === 'lash') {
      // small closed lash curve
      const arc = add(new THREE.TorusGeometry(0.055, 0.013, 8, 20, Math.PI), mat(eyeColor, 0.6), g, [0, 0, 0.015], [1, 0.7, 1], [0, 0, Math.PI])
      arc.castShadow = false
    } else {
      add(new THREE.SphereGeometry(0.08, 28, 20), mat(eyeColor, 0.2), g, [0, 0, 0], [1, 1.15, 0.5])
      const hi = add(new THREE.SphereGeometry(0.024, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }), g, [0.025, 0.032, 0.042])
      hi.castShadow = false
    }
    eyes.push(g)
  }

  // eyebrows
  if (A.brows === 'dash' || A.brows === 'arc') {
    for (const sx of [-1, 1]) {
      const b = new THREE.Group()
      place(b, sx * 0.37, 0.22, 0.012)
      head.add(b)
      const brow = add(new THREE.CapsuleGeometry(0.011, 0.055, 4, 8), mat(darken(C('head').c1, 32), 0.7), b, [0, 0, 0])
      brow.rotation.z = Math.PI / 2 + sx * (A.brows === 'arc' ? 0.25 : 0.08)
      brow.castShadow = false
    }
  } else if (A.brows === 'dot') {
    for (const sx of [-1, 1]) {
      const b = new THREE.Group()
      place(b, sx * 0.3, 0.24, 0.012)
      head.add(b)
      const dot = add(new THREE.SphereGeometry(0.016, 10, 8), mat(darken(C('head').c1, 30), 0.7), b, [0, 0, 0])
      dot.castShadow = false
    }
  }

  // muzzle patch (fox / bear get a big cream one, rabbit a small one)
  if (custom.species === 'Fox' || custom.species === 'Bear' || custom.species === 'Rabbit') {
    const s: [number, number, number] = custom.species === 'Fox' ? [1.5, 1.05, 0.55] : custom.species === 'Bear' ? [1.35, 1.05, 0.6] : [1.0, 0.7, 0.45]
    const muzzle = new THREE.Group()
    place(muzzle, 0, -0.3, -0.06)
    head.add(muzzle)
    add(new THREE.SphereGeometry(0.19, 40, 28), muzzleMat, muzzle, [0, 0, 0], s)
  }

  // nose + mouth
  const closedMouth: THREE.Object3D[] = []
  if (custom.species === 'Fox') {
    const nose = new THREE.Group()
    place(nose, 0, -0.2, 0.03)
    head.add(nose)
    add(new THREE.SphereGeometry(0.032, 16, 12), mouthMat, nose, [0, 0, 0], [1.2, 0.9, 0.7])
  } else if (custom.species === 'Bear') {
    const nose = new THREE.Group()
    place(nose, 0, -0.22, 0.03)
    head.add(nose)
    add(new THREE.SphereGeometry(0.034, 16, 12), mouthMat, nose, [0, 0, 0], [1.15, 0.85, 0.6])
    for (const sx of [-1, 1]) {
      const w = new THREE.Group()
      place(w, sx * 0.075, -0.34, 0.02)
      head.add(w)
      closedMouth.push(w)
      const arc = add(new THREE.TorusGeometry(0.036, 0.01, 8, 18, Math.PI * 0.85), mouthMat, w, [0, 0, 0.01], [1, 1, 1], [0, 0, Math.PI * 1.07])
      arc.castShadow = false
    }
  } else {
    // ω mouth for the rabbit
    for (const sx of [-1, 1]) {
      const w = new THREE.Group()
      place(w, sx * 0.08, -0.35, 0.02)
      head.add(w)
      closedMouth.push(w)
      const arc = add(new THREE.TorusGeometry(0.037, 0.011, 8, 18, Math.PI * 0.85), mouthMat, w, [0, 0, 0.01], [1, 1, 1], [0, 0, Math.PI * 1.07])
      arc.castShadow = false
    }
  }

  // cheeks: blush (+ stripes for bear, freckles for puppy, whisker lines for ghost)
  for (const sx of [-1, 1]) {
    const b = new THREE.Group()
    place(b, sx * 0.62, -0.22, 0)
    head.add(b)
    const cheekSize = custom.species === 'Fox' ? 0 : 0.06
    if (cheekSize > 0) {
      const cheek = add(new THREE.SphereGeometry(cheekSize, 20, 14), cheekMat, b, [0, 0, 0], [1, 0.75, 0.4])
      cheek.castShadow = false
    }
    if (A.cheekStripes) {
      for (let i = 0; i < 3; i++) {
        const s = add(new THREE.CapsuleGeometry(0.007, 0.04, 4, 8), mat(darken(C('cheeks').c1, 24), 0.7), b, [-0.03 + i * 0.03, -0.075, 0.01])
        s.rotation.z = 0.15 - i * 0.15
        s.castShadow = false
      }
    }
    if (A.freckles) {
      for (let i = 0; i < 2; i++) {
        const f = add(new THREE.SphereGeometry(0.011, 8, 6), mat(darken(C('head').c1, 36), 0.7), b, [-0.035 + i * 0.06, 0.055, 0.015])
        f.castShadow = false
      }
    }
    if (A.whiskers) {
      for (let i = 0; i < 2; i++) {
        const w = add(new THREE.CapsuleGeometry(0.008, 0.13, 4, 8), mat('#a9b4c9', 0.7), b, [sx * 0.1, -0.01 - i * 0.055, 0.01])
        w.rotation.z = Math.PI / 2 - sx * (0.06 + i * 0.12)
        w.castShadow = false
      }
    }
  }

  // stitch marks on the cat's left forehead
  if (A.stitches) {
    const st = new THREE.Group()
    place(st, -0.52, 0.34, 0.01)
    head.add(st)
    const stMat = mat('#7a6a5e', 0.7)
    const s1 = add(new THREE.CapsuleGeometry(0.011, 0.07, 4, 8), stMat, st, [0, 0, 0.01]); s1.rotation.z = 0.7; s1.castShadow = false
    const s2 = add(new THREE.CapsuleGeometry(0.011, 0.07, 4, 8), stMat, st, [0, 0, 0.01]); s2.rotation.z = -0.7; s2.castShadow = false
    const s3 = add(new THREE.CapsuleGeometry(0.011, 0.07, 4, 8), stMat, st, [0.075, -0.01, 0.01]); s3.rotation.z = 0.12; s3.castShadow = false
  }

  // forehead fringe
  if (A.fringe === 'swirl') {
    const f = new THREE.Group()
    placeUp(f, 0.03, 0.6, -0.03)
    f.rotation.x = -0.9
    head.add(f)
    add(new THREE.TorusGeometry(0.1, 0.042, 10, 28, Math.PI * 1.35), fringeMat, f, [0, 0.02, 0])
  } else if (A.fringe === 'bangs') {
    for (const [theta, r] of [[-0.24, 0.14], [0, 0.16], [0.24, 0.14]] as Array<[number, number]>) {
      const f = new THREE.Group()
      place(f, theta, 0.66, -0.09)
      head.add(f)
      add(new THREE.SphereGeometry(r, 24, 18), fringeMat, f, [0, 0, 0], [1, 0.85, 0.55])
    }
  } else if (A.fringe === 'curls') {
    for (const sx of [-1, 1]) {
      const f = new THREE.Group()
      placeUp(f, sx * 0.1, 0.6, -0.02)
      f.rotation.z = sx * 1.05
      f.rotation.x = -0.25
      head.add(f)
      add(new THREE.CapsuleGeometry(0.042, 0.12, 6, 12), fringeMat, f, [0, 0.05, 0], [1, 1, 0.75])
    }
  } else if (A.fringe === 'heart') {
    for (const sx of [-1, 1]) {
      const f = new THREE.Group()
      place(f, sx * 0.1, 0.56, -0.04)
      head.add(f)
      add(new THREE.SphereGeometry(0.15, 24, 18), fringeMat, f, [0, 0, 0], [1, 0.85, 0.5])
    }
  }

  // ——— ears per species ——— upright, big and readable
  const ears: THREE.Object3D[] = []
  if (custom.species === 'Fox') {
    // very tall fennec triangles with dark tips
    for (const sx of [-1, 1]) {
      const g = new THREE.Group()
      placeUp(g, sx * 0.3, 0.5, -0.16)
      g.rotation.set(-0.04, 0, sx * -0.15)
      head.add(g)
      add(new THREE.ConeGeometry(0.19, 0.66, 32), earMat, g, [0, 0.26, 0], [1, 1, 0.52])
      if (tipMat) add(new THREE.ConeGeometry(0.062, 0.24, 24), tipMat, g, [0, 0.5, 0], [1, 1, 0.52])
      add(new THREE.ConeGeometry(0.11, 0.38, 24), earInnerMat, g, [0, 0.2, 0.06], [1, 1, 0.26])
      ears.push(g)
    }
  } else if (custom.species === 'Bear') {
    // round bun ears
    for (const sx of [-1, 1]) {
      const g = new THREE.Group()
      placeUp(g, sx * 0.6, 0.6, -0.08)
      head.add(g)
      add(new THREE.SphereGeometry(0.17, 28, 20), earMat, g, [0, 0.04, 0], [1, 1, 0.7])
      add(new THREE.SphereGeometry(0.095, 20, 14), earInnerMat, g, [0, 0.03, 0.08], [1, 1, 0.42])
      ears.push(g)
    }
  } else if (custom.species === 'Rabbit') {
    // long upright ears
    for (const sx of [-1, 1]) {
      const g = new THREE.Group()
      placeUp(g, sx * 0.24, 0.62, -0.18)
      g.rotation.set(-0.06, 0, sx * -0.13)
      head.add(g)
      add(new THREE.CapsuleGeometry(0.115, 0.5, 8, 24), earMat, g, [0, 0.32, 0], [1, 1, 0.55])
      add(new THREE.CapsuleGeometry(0.058, 0.36, 6, 18), earInnerMat, g, [0, 0.3, 0.06], [1, 1, 0.38])
      ears.push(g)
    }
  }

  // ——— tail ———
  let tail: THREE.Group
  if (custom.species === 'Fox') {
    // big fluffy tail curling up at the side, dark tip
    tail = new THREE.Group()
    tail.position.set(0.38, 0.14, -0.06)
    tail.rotation.z = -0.4
    root.add(tail)
    add(new THREE.CapsuleGeometry(0.16, 0.36, 10, 20), tailMat, tail, [0, 0.22, 0], [1, 1, 0.82])
    if (tipMat) add(new THREE.SphereGeometry(0.13, 20, 14), tipMat, tail, [0, 0.48, 0], [1, 1, 0.75])
  } else {
    // Bear / Rabbit: puff ball
    tail = new THREE.Group()
    root.add(tail)
    add(new THREE.SphereGeometry(custom.species === 'Rabbit' ? 0.12 : 0.09, 22, 16), tailMat, tail, [0, 0.3, -0.3])
  }

  // ——— accessory ———
  const accessoryAnchor = new THREE.Group()
  root.add(accessoryAnchor)
  buildAccessoryRig(custom.accessory, accessoryAnchor, add, custom.accessoryColor)

  root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
  root.rotation.y = 0.12
  return { root, body, head, eyes, tail, ears, accessoryAnchor, accessoryType: custom.accessory, species: custom.species, closedMouth }
}

// ———————————————————————— shared animation ————————————————————————

export interface RigAnim {
  blinkAt: number
  blinkPhase: number
  hopT: number
  pointer: THREE.Vector2
}

export function createRigAnim(): RigAnim {
  return { blinkAt: 1.6 + Math.random() * 3.2, blinkPhase: -1, hopT: -1, pointer: new THREE.Vector2(0, 0) }
}

export function tickRig(rig: Rig, anim: RigAnim, t: number, dt: number, mood: Mood, reduced: boolean, restBlend = 0) {
  const calm = reduced ? 0 : Math.max(0, 1 - restBlend)
  const excited = mood === 'excited' && restBlend <= 0.001

  const rate = mood === 'sleepy' ? 0.9 : excited ? 3.2 : 1.7
  if (rig.chubby) {
    // sculpted model: breathe + rock as one piece, no per-part blinking
    const br = 1 + Math.sin(t * rate) * 0.018 * calm
    rig.body.scale.set(1, br, 1)
    rig.body.rotation.z = Math.sin(t * 0.6) * 0.018 * calm
  } else {
    const br = 1 + Math.sin(t * rate) * 0.02 * calm
    rig.body.scale.set(BOD.rx, BOD.ry * br, BOD.rz)
    rig.head.position.y = HEAD.c.y + Math.sin(t * rate) * 0.012 * calm
    rig.head.rotation.z = Math.sin(t * 0.6) * 0.02 * calm
  }

  if (restBlend > 0.001) {
    // Smooth continuous eye closure driven by restBlend (no 1-frame snap on sleep/wake)
    const eyeScaleY = Math.max(0.08, 1 - restBlend * 0.92)
    rig.eyes.forEach(e => {
      e.scale.y = eyeScaleY
      if (typeof e.userData.bx === 'number') e.position.x = e.userData.bx
    })
  } else if (mood === 'sleepy') {
    rig.eyes.forEach(e => { e.scale.y = 0.1 })
  } else {
    if (anim.blinkPhase < 0 && t > anim.blinkAt) anim.blinkPhase = 0
    if (anim.blinkPhase >= 0) {
      anim.blinkPhase += dt
      const k = anim.blinkPhase / 0.22
      const s = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2
      rig.eyes.forEach(e => { e.scale.y = Math.max(0.1, s) })
      if (k >= 1) { anim.blinkPhase = -1; anim.blinkAt = t + 2.2 + Math.random() * 3.4 }
    }
    rig.eyes.forEach(e => { e.position.x = e.userData.bx + anim.pointer.x * 0.02 })
  }

  if (rig.tail) {
    const wag = excited ? 6 : 2
    rig.tail.rotation.y = Math.sin(t * wag) * (excited ? 0.5 : 0.24) * (excited ? 1 : calm)
  }

  if (excited) {
    rig.root.position.y = Math.abs(Math.sin(t * 5)) * 0.14 * (reduced ? 0.3 : 1)
  } else if (anim.hopT >= 0) {
    anim.hopT += dt
    const k = anim.hopT / 0.55
    rig.root.position.y = Math.sin(Math.min(k, 1) * Math.PI) * 0.22
    if (k >= 1) { anim.hopT = -1; rig.root.position.y = 0 }
  }

  const lean = anim.pointer.x * 0.05
  rig.root.rotation.z += (lean * -1 - rig.root.rotation.z) * 0.05
  ;(rig.root.userData.onTick as ((time: number, c: number, a: RigAnim) => void) | undefined)?.(t, calm, anim)
}

export function tickWorldPetRig(
  rig: Rig,
  anim: RigAnim,
  t: number,
  dt: number,
  mood: Mood,
  reduced: boolean,
  action: string,
  moving: boolean,
  running: boolean,
) {
  const calm = reduced ? 0 : 1
  const profile = petMotionFor(rig.species ?? 'Chubby')
  const baseYaw = (rig.root.userData.baseYaw as number | undefined) ?? rig.root.rotation.y
  rig.root.userData.baseYaw = baseYaw
  rig.root.position.set(0, 0, 0)
  rig.root.rotation.set(0, baseYaw, 0)
  tickRig(rig, anim, t, dt, mood, reduced)

  const gaitPhase = t * profile.gaitRate * (running ? 1.28 : 1)
  const gaitWave = Math.sin(gaitPhase)
  const gaitHeight = profile.style === 'hop' || profile.style === 'scurry'
    ? Math.abs(gaitWave)
    : (gaitWave * 0.5 + 0.5)
  if (profile.floatHeight > 0) rig.root.position.y += profile.floatHeight * calm
  if (moving || profile.style === 'hover') {
    rig.root.position.y += gaitHeight * profile.bobHeight * (running ? 1.35 : 1) * (calm || profile.style === 'hover' ? 1 : 0)
    rig.root.rotation.z += gaitWave * profile.swayAmount * (running ? 0.8 : 1)
    rig.root.rotation.x += Math.sin(gaitPhase * 0.5) * profile.leanAmount * 0.35
  } else {
    rig.root.position.y += Math.sin(t * profile.gaitRate * 0.32) * profile.floatHeight * 0.18 * calm
  }
  if (profile.style === 'hover') {
    rig.root.rotation.z += Math.sin(t * profile.gaitRate * 0.72) * profile.swayAmount * 0.45
    rig.root.rotation.x += Math.cos(t * profile.gaitRate * 0.5) * profile.leanAmount * 0.22
  }
  if (profile.style === 'wriggle') {
    rig.root.rotation.z += Math.sin(t * profile.gaitRate * 1.35) * profile.swayAmount * 0.35
  }
  if (rig.tail && calm) rig.tail.rotation.y += Math.sin(t * profile.tailRate) * 0.08

  if (action === 'play') {
    rig.root.position.y += Math.abs(Math.sin(t * 7.5)) * 0.14 * calm
    rig.root.rotation.z += Math.sin(t * 9) * 0.09 * calm
    if (rig.tail) rig.tail.rotation.y += Math.sin(t * 9) * 0.18 * calm
  } else if (action === 'pet') {
    rig.root.rotation.x = -0.06 * calm
    rig.root.rotation.z += Math.sin(t * 2.1) * 0.035 * calm
    if (rig.head) rig.head.rotation.z += 0.08 * calm
  } else if (action === 'dance' || action === 'cheer') {
    rig.root.position.y += Math.abs(Math.sin(t * 5.6)) * 0.12 * calm
    rig.root.rotation.y = baseYaw + Math.sin(t * 4.2) * 0.38 * calm
    rig.root.rotation.z += Math.sin(t * 8.4) * 0.1 * calm
  } else if (action === 'trick') {
    rig.root.position.y += Math.abs(Math.sin(t * 6.8)) * 0.08 * calm
    rig.root.rotation.y = baseYaw + t * 5.2 * calm
  } else if (action === 'sleep') {
    rig.root.position.y += 0.035
    rig.root.rotation.z = -0.13 * calm
    if (rig.head) rig.head.rotation.z += 0.12 * calm
  } else if (action === 'speak') {
    if (rig.head) rig.head.rotation.x += Math.sin(t * 7.5) * 0.035 * calm
  } else if (action === 'point' || action === 'throw') {
    rig.root.rotation.x = -0.045 * calm
    rig.root.rotation.z += Math.sin(t * 3.2) * 0.025 * calm
  }
}

// ———————————————————————— standalone pet viewport ————————————————————————

export class PetScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private rig: Rig | null = null
  private clock = new THREE.Timer()
  private raf = 0
  private disposed = false

  private mood: Mood = 'happy'
  private reduced = false
  private anim = createRigAnim()
  private rotTarget = 0.12
  private cameraZoom = 1
  private dragging = false
  private moved = 0
  private lastX = 0
  private lastY = 0
  private activePointer: number | null = null
  private heldPart: PetGesture | null = null
  private holdTimer: number | undefined
  private held = false
  private lift = 0
  private holdStageTimer = 0
  private reaction: { part: Exclude<PetPreview, 'play'>; until: number; alternate: boolean } | null = null
  private raycaster = new THREE.Raycaster()

  mode: 'still' | 'pet' | 'spin' | 'accessory' = 'pet'
  onPet: (() => void) | null = null
  onPetGesture: ((gesture: PetGesture, alternate: boolean) => void) | null = null
  onAccessoryMove: ((pos: AccessoryPos) => void) | null = null

  private canvas: HTMLCanvasElement
  private host: Window
  private meal: MealRig | null = null
  private mealStartedAt = 0
  private lastWidth = 0
  private lastHeight = 0

  constructor(canvas: HTMLCanvasElement, interactive = true, groundShadow = true) {
    this.canvas = canvas
    this.host = canvas.ownerDocument.defaultView ?? window
    this.clock.connect(canvas.ownerDocument)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(this.host.devicePixelRatio, 2))
    // The standalone preview uses a textured contact shadow. Its meshes
    // do not receive shadow maps; the room has its own shadow-casting light.
    applyStorybookRenderer(this.renderer, STORYBOOK_ART.lighting.previewExposure)

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
    this.camera.position.set(0, 1.35, 4.7)
    this.camera.lookAt(0, 0.92, 0)

    const hemi = new THREE.HemisphereLight(0xfff8f1, 0xdbcaed, 1.13)
    this.scene.add(hemi)
    const key = new THREE.DirectionalLight(0xfff3e6, 1.72)
    key.position.set(2.6, 4.2, 2.8)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xece0ff, 0.92)
    rim.position.set(-2.4, 2.2, -2.6)
    this.scene.add(rim)
    const fill = new THREE.DirectionalLight(0xf2f0ee, 0.45)
    fill.position.set(-1.5, 1.2, 3)
    this.scene.add(fill)

    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    )
    blob.rotation.x = -Math.PI / 2
    blob.position.y = 0.001
    blob.visible = groundShadow
    this.scene.add(blob)

    if (interactive) this.bindPointer()
    this.loop = this.loop.bind(this)
    this.raf = this.host.requestAnimationFrame(this.loop)
  }

  private appearanceKey = ''
  setCustom(custom: PetCustom) {
    // Position changes use setAccessoryPosition without rebuilding the fur and meshes.
    const key = JSON.stringify([custom.species, custom.color, custom.parts, custom.size, custom.accessory, custom.accessoryColor, custom.extraAccessories])
    if (this.rig && key === this.appearanceKey) {
      this.setAccessoryPosition(custom.accessoryPos)
      return
    }
    this.appearanceKey = key
    const prevSpecies = this.rig?.root.userData.species as Species | undefined
    const prevRotation = this.rotTarget
    if (this.rig) {
      this.scene.remove(this.rig.root)
      disposeRig(this.rig.root)
    }
    this.rig = buildPetRig(custom)
    this.rig.root.rotation.reorder('YXZ')
    this.rig.root.userData.species = custom.species
    this.rotTarget = prevSpecies === custom.species ? prevRotation : (this.rig.defaultRotationY ?? 0.12)
    this.rig.root.rotation.y = this.rotTarget
    this.rig.root.userData.onFrame = () => this.frameCamera()
    this.rig.root.userData.accessoryPos = custom.accessoryPos
    this.frameCamera()
    layoutAccessoryOn(this.rig, this.rig.root.userData.accessoryPos)
    this.scene.add(this.rig.root)
  }

  setAccessoryPosition(pos: AccessoryPos) {
    if (!this.rig) return
    this.rig.root.userData.accessoryPos = pos
    layoutAccessoryOn(this.rig, pos)
  }

  setMood(m: Mood) { this.mood = m }
  setReduced(r: boolean) { this.reduced = r }
  setCameraZoom(zoom: number) { this.cameraZoom = Math.max(0.65, Math.min(2, zoom)); this.frameCamera() }
  isReady() { return !!this.rig && (!this.rig.chubby || this.rig.body.children.length > 0) }
  setVisible(visible: boolean) {
    if (this.disposed) return
    if (!visible) {
      this.host.cancelAnimationFrame(this.raf)
      this.raf = 0
    } else if (!this.raf) {
      this.clock.update()
      this.raf = this.host.requestAnimationFrame(this.loop)
    }
  }
  pet() {
    if (!this.reduced) this.anim.hopT = 0
    this.onPet?.()
  }
  previewFeedback(preview: PetPreview) {
    if (this.reduced) return
    if (preview === 'play') this.anim.hopT = 0
    else this.showReaction(preview, false)
  }

  setFeeding(type?: FoodType) {
    if (this.meal) {
      this.meal.group.removeFromParent()
      this.meal.dispose()
      if (this.rig) {
        const feedingPivot = this.rig.chubby ? this.rig.root : this.rig.head
        feedingPivot.rotation.x = 0
        this.rig.root.position.y = 0
      }
    }
    this.meal = type ? createMealStage(type, 0) : null
    this.mealStartedAt = this.clock.getElapsed()
    if (this.meal) {
      this.anim.hopT = -1
      const scale = this.rig?.root.scale.x ?? 1
      const distance = Math.max(0.60, (this.rig?.frame?.depth ?? 1) * 0.58 * scale)
      const yaw = this.rig?.root.rotation.y ?? 0
      this.meal.group.position.set(Math.sin(yaw) * distance, 0, Math.cos(yaw) * distance)
      this.scene.add(this.meal.group)
    }
  }

  private showReaction(part: Exclude<PetPreview, 'play'>, alternate: boolean) {
    if (part === 'body' && !alternate && !this.reduced) this.anim.hopT = 0
    const seconds = part === 'welcome' ? 1.5 : part === 'hold' || part === 'relax' ? 1.4 : 0.7
    this.reaction = { part, alternate, until: this.clock.getElapsed() + seconds }
  }

  private reactToGesture(part: PetGesture) {
    const alternate = Math.random() < 0.5
    this.showReaction(part, alternate)
    this.onPetGesture?.(part, alternate)
  }

  private partAt(x: number, y: number): PetGesture | null {
    const rig = this.rig
    if (!rig) return null
    this.raycaster.setFromCamera(new THREE.Vector2(x, -y), this.camera)
    const hit = this.raycaster.intersectObject(rig.root, true)[0]
    if (!hit) return null
    for (let node: THREE.Object3D | null = hit.object; node && node !== rig.root; node = node.parent) {
      if (node === rig.tail) return 'tail'
      if (node === rig.head) return 'head'
    }
    if (rig.chubby && rig.frame && rig.root.worldToLocal(hit.point.clone()).y > rig.frame.height * 0.55) return 'head'
    return 'body'
  }

  dragAccessory(nx: number, ny: number) {
    if (!this.rig || this.rig.accessoryType === 'None') return
    const pos: AccessoryPos = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(0, Math.min(1, 1 - (ny + 1) / 2)) }
    this.setAccessoryPosition(pos)
    this.onAccessoryMove?.(pos)
  }

  private bindPointer() {
    const el = this.canvas
    el.style.touchAction = 'none'
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect()
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1
      this.anim.pointer.set(nx, -ny)
      if (this.activePointer !== e.pointerId) return
      if (this.dragging && this.mode === 'accessory') {
        this.dragAccessory(nx, ny)
      } else if (this.dragging) {
        const dx = e.clientX - this.lastX
        this.moved += Math.hypot(dx, e.clientY - this.lastY)
        if (this.moved >= 6) {
          this.host.clearTimeout(this.holdTimer)
          this.host.clearTimeout(this.holdStageTimer)
        }
        this.rotTarget += dx * 0.008
        this.lastX = e.clientX
        this.lastY = e.clientY
      }
    })
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.activePointer !== null) return
      this.activePointer = e.pointerId
      this.dragging = true
      this.moved = 0
      this.lastX = e.clientX
      this.lastY = e.clientY
      this.held = false
      el.setPointerCapture(e.pointerId)
      if (this.mode === 'accessory' || (this.mode === 'pet' && this.onPetGesture)) {
        const r = el.getBoundingClientRect()
        const x = ((e.clientX - r.left) / r.width) * 2 - 1
        const y = ((e.clientY - r.top) / r.height) * 2 - 1
        if (this.mode === 'accessory') this.dragAccessory(x, y)
        else {
          this.heldPart = this.partAt(x, y)
          if (this.heldPart) this.holdTimer = this.host.setTimeout(() => {
            this.held = true
            this.reactToGesture('hold')
            this.holdStageTimer = this.host.setTimeout(() => this.reactToGesture('relax'), 1150)
          }, 500)
        }
      }
    })
    const release = (e: PointerEvent) => {
      if (this.activePointer !== e.pointerId) return
      this.activePointer = null
      this.host.clearTimeout(this.holdTimer)
      this.host.clearTimeout(this.holdStageTimer)
      this.dragging = false
      if (e.type === 'pointerup' && this.mode === 'pet' && this.moved < 6 && !this.held) {
        if (this.onPetGesture) {
          if (this.heldPart) this.reactToGesture(this.heldPart)
        } else this.pet()
      }
      this.heldPart = null
    }
    el.addEventListener('pointerup', release)
    el.addEventListener('pointercancel', release)
    el.addEventListener('lostpointercapture', release)
    el.addEventListener('pointerleave', () => this.anim.pointer.set(0, 0))
  }

  private loop() {
    if (this.disposed) return
    this.raf = this.host.requestAnimationFrame(this.loop)
    this.clock.update()
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.getElapsed()
    const rig = this.rig
    if (rig) {
      if (this.onPetGesture) rig.root.position.y = 0
      tickRig(rig, this.anim, t, dt, this.mood, this.reduced)
      if (this.onPetGesture) {
        const lifted = !this.reduced && this.mode === 'pet' && this.dragging && this.heldPart && this.moved >= 6
        this.lift = THREE.MathUtils.damp(this.lift, lifted ? 0.22 : 0, 13, dt)
        rig.root.position.y += this.lift
        const reaction = this.reaction
        if (!this.reduced && reaction && reaction.until > t) {
          const pulse = Math.sin(Math.min(1, (reaction.until - t) / 0.7) * Math.PI / 2)
          const head = rig.chubby ? rig.body : rig.head
          const direction = reaction.alternate ? -1 : 1
          if (reaction.part === 'head') head.rotation.z += direction * 0.075 * pulse
          if (reaction.part === 'body' && reaction.alternate) rig.body.scale.y *= 1 - 0.1 * pulse
          if (reaction.part === 'tail' && rig.tail) rig.tail.rotation.y += Math.sin(t * (reaction.alternate ? 11 : 18)) * pulse * 0.35
          if (reaction.part === 'hold') rig.root.position.y += Math.abs(Math.sin(t * 7)) * pulse * 0.05
          if (reaction.part === 'relax') rig.body.scale.y *= 1 - 0.12 * pulse
          if (reaction.part === 'welcome') {
            rig.root.position.y += Math.abs(Math.sin((reaction.until - t) * 7)) * pulse * 0.15
            head.rotation.z += Math.sin(t * 11) * pulse * 0.09
          }
        }
      }
      if (!this.dragging) this.rotTarget += ((rig.defaultRotationY ?? 0.12) - this.rotTarget) * 0.02
      rig.root.rotation.y += (this.rotTarget - rig.root.rotation.y) * 0.08
      if (this.meal) {
        const elapsed = t - this.mealStartedAt
        const bitePhase = (elapsed - 0.55) / 0.55
        const bites = THREE.MathUtils.clamp(Math.floor(bitePhase + 0.5), 0, 3)
        const remaining = 1 - bites / 3
        this.meal.foodPivot.visible = remaining > 0
        this.meal.foodPivot.scale.setScalar(remaining)

        const lean = THREE.MathUtils.smoothstep(elapsed, 0.18, 0.55)
          * (1 - THREE.MathUtils.smoothstep(elapsed, 2.12, 2.48))
        const nibble = (1 - Math.cos(Math.PI * 2 * Math.max(0, bitePhase))) * 0.5
        const feedingPivot = rig.chubby ? rig.root : rig.head
        // Set the pitch for this frame so successive bites cannot accumulate into a spin.
        feedingPivot.rotation.x = this.reduced ? 0 : lean * (0.31 + 0.15 * nibble)
        rig.root.position.y = 0
      }
    }
    this.renderer.render(this.scene, this.camera)
  }

  thumbnail(custom: PetCustom) {
    this.setCustom(custom)
    this.renderer.render(this.scene, this.camera)
    return this.canvas.toDataURL()
  }

  private frameCamera() {
    const frame = this.rig?.frame
    if (!frame) {
      this.camera.position.set(0, 1.35, 4.7 / this.cameraZoom)
      this.camera.lookAt(0, 0.92, 0)
      return
    }
    const fov = this.camera.fov * Math.PI / 360
    const d = (Math.max(frame.height * 0.54, frame.width / (2 * this.camera.aspect)) / Math.tan(fov) * 1.24 + frame.depth * 0.22) / this.cameraZoom
    const focus = frame.height * 0.48
    this.camera.position.set(0, focus + d * 0.13, d)
    this.camera.lookAt(0, focus, 0)
  }

  resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return
    if (w === this.lastWidth && h === this.lastHeight) return
    this.lastWidth = w
    this.lastHeight = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.frameCamera()
    // Render synchronously after buffer reallocation so the canvas never flashes blank for 1 frame.
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    this.host.clearTimeout(this.holdTimer)
    this.host.clearTimeout(this.holdStageTimer)
    this.host.cancelAnimationFrame(this.raf)
    this.setFeeding()
    this.clock.dispose()
    if (this.rig) disposeRig(this.rig.root)
    this.renderer.dispose()
  }
}

export const SPECIES_LIST: Species[] = CUSTOMIZE_SPECIES
