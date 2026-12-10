import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeStaticChildren } from './mergeStaticChildren'
import { WORLD_BOUNDS, WORLD_POIS, type SeatInfo } from '../world/worldData'
import type { InteractiveZoneId } from '../world/zoneInteractions'
import { getWorldTextures, TEXTURE_SIZE, type WorldTextures } from './worldTextures'
import { getSurfaceNormalTexture, type SurfaceDetailKind } from './surfaceDetail'
import { applyStorybookWater } from './waterMaterial'

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export interface WorldCollider {
  x: number
  z: number
  radius: number
  cameraRadius?: number
  height?: number
  kind: 'tree' | 'bench' | 'lamp' | 'sign' | 'rock' | 'water' | 'structure'
}

export interface WalkableSurface {
  id: string
  kind: 'platform' | 'bridge' | 'dock'
  x: number
  z: number
  width: number
  depth: number
  rotation: number
  height: number
}

export interface TreeAudit {
  x: number
  z: number
  kind: 'broadleaf' | 'willow'
  trunkTop: number
  canopyBottom: number
  canopyCoreCount: number
  foliageCardCount: number
}

export interface AmbientTreeAnchor {
  x: number
  z: number
  height: number
  rotation: number
  phase: number
  tone: number
  season: number
}

export interface FoundationAudit {
  name: string
  surfaceY: number
  bottomY: number
  gap: number
  x: number
  z: number
}

export interface ArchitectureDetailAudit {
  roofTiles: number
  roofTileBands: number
  footingBlocks: number
  windowPlanters: number
  framedSigns: number
}

interface WindUniforms {
  time: { value: number }
  strength: { value: number }
}

interface WorldBuildContext {
  textures: WorldTextures
  colliders: WorldCollider[]
  surfaces: WalkableSurface[]
  treeAudits: TreeAudit[]
  ambientTreeAnchors: AmbientTreeAnchor[]
  foundationAudits: FoundationAudit[]
  architectureDetails: ArchitectureDetailAudit
  seats: SeatInfo[]
  leafBuckets: THREE.Matrix4[][]
  ambientLeafBuckets: THREE.Matrix4[][]
  ambientTreeRoot: THREE.Group
  windUniforms: WindUniforms[]
  barkMaterial: THREE.MeshStandardMaterial
  stoneMaterial: THREE.MeshStandardMaterial
  woodMaterial: THREE.MeshStandardMaterial
  leafMaterials: THREE.MeshStandardMaterial[]
  leafCoreMaterials: THREE.MeshStandardMaterial[]
  grassTuftMaterial: THREE.MeshStandardMaterial
  benchMetalMaterial: THREE.MeshStandardMaterial
  benchCushionMaterial: THREE.MeshStandardMaterial
  grassMaterial: THREE.MeshStandardMaterial
  grassDarkMaterial: THREE.MeshStandardMaterial
}

let activeBuild: WorldBuildContext | null = null

function registerCollider(
  x: number,
  z: number,
  radius: number,
  kind: WorldCollider['kind'],
  cameraRadius = radius,
  height = kind === 'tree' ? 4.6 : kind === 'bench' ? 1.05 : kind === 'lamp' ? 2.55 : kind === 'rock' ? 1.2 : 1.4,
) {
  activeBuild?.colliders.push({ x, z, radius, kind, cameraRadius, height })
}

function registerWalkableSurface(
  id: string,
  kind: WalkableSurface['kind'],
  x: number,
  z: number,
  width: number,
  depth: number,
  rotation: number,
  height: number,
) {
  activeBuild?.surfaces.push({ id, kind, x, z, width, depth, rotation, height })
}

function settleFoundation(root: THREE.Group, group: THREE.Group, surfaceY: number, name: string) {
  const build = activeBuild
  if (!build) return
  group.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(group)
  const gap = Math.max(0, bounds.min.y - surfaceY)
  const center = bounds.getCenter(new THREE.Vector3())
  if (gap > 0.08) {
    const size = bounds.getSize(new THREE.Vector3())
    addBox(
      root,
      build.stoneMaterial,
      center.x,
      surfaceY + (gap + 0.08) * 0.5 - 0.02,
      center.z,
      Math.max(0.8, size.x * 0.82),
      gap + 0.12,
      Math.max(0.8, size.z * 0.82),
    )
  }
  group.updateMatrixWorld(true)
  const settledBottom = new THREE.Box3().setFromObject(group).min.y
  build.foundationAudits.push({
    name,
    surfaceY,
    bottomY: settledBottom,
    gap: Math.max(0, settledBottom - surfaceY),
    x: center.x,
    z: center.z,
  })
}

function registerLinearCollider(
  x: number,
  z: number,
  length: number,
  width: number,
  rotationY: number,
  kind: WorldCollider['kind'],
  height: number,
) {
  const radius = Math.max(0.16, width * 0.5)
  const halfSpan = Math.max(0, length * 0.5 - radius)
  const spacing = Math.max(0.08, radius * 1.6)
  const segments = Math.max(2, Math.ceil((halfSpan * 2) / spacing) + 1)
  const axisX = Math.cos(rotationY)
  const axisZ = -Math.sin(rotationY)
  for (let index = 0; index < segments; index++) {
    const progress = segments === 1 ? 0.5 : index / (segments - 1)
    const offset = THREE.MathUtils.lerp(-halfSpan, halfSpan, progress)
    registerCollider(
      x + axisX * offset,
      z + axisZ * offset,
      radius,
      kind,
      radius + 0.12,
      height,
    )
  }
}

function placementClear(x: number, z: number, radius: number, kind: WorldCollider['kind']) {
  const build = activeBuild
  if (!build) return true
  const clearance = kind === 'tree' ? 0.28 : kind === 'bench' ? 0.18 : 0.08
  return !build.colliders.some(collider => {
    const waterClearance = collider.kind === 'water' && kind !== 'water' ? 0.22 : clearance
    return Math.hypot(collider.x - x, collider.z - z) < collider.radius + radius + waterClearance
  })
}

function addFoliageWind(material: THREE.MeshStandardMaterial, amount: number, uniforms: WindUniforms[]) {
  const wind = { time: { value: 0 }, strength: { value: 1 } }
  uniforms.push(wind)
  material.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = wind.time
    shader.uniforms.uWindStrength = wind.strength
    shader.vertexShader = `uniform float uWindTime;\nuniform float uWindStrength;\n${shader.vertexShader}`
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float windPhase = uWindTime * 1.65 + position.x * 2.8 + position.y * 4.2 + position.z * 2.1;
      float windWeight = clamp(position.y + 0.65, 0.0, 1.35);
      transformed.x += sin(windPhase) * uWindStrength * ${amount.toFixed(4)} * windWeight;
      transformed.z += cos(windPhase * 0.83) * uWindStrength * ${(amount * 0.58).toFixed(4)} * windWeight;`,
    )
  }
  material.customProgramCacheKey = () => `foliage-wind-${amount.toFixed(3)}`
  material.needsUpdate = true
}


export function standardMaterial(color: string, roughness = 0.9, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function withSurfaceDetail(
  material: THREE.MeshStandardMaterial,
  kind: SurfaceDetailKind,
  repeat: [number, number],
  strength: number,
  seed: number,
) {
  if (!material.normalMap) {
    material.normalMap = getSurfaceNormalTexture(kind, repeat, seed)
    material.normalScale.set(strength, strength)
    material.userData.surfaceDetail = kind
  }
  return material
}

function flatMaterial(color: string, opacity = 1) {
  const blended = new THREE.Color(color).lerp(new THREE.Color('#bfd0a8'), 1 - opacity)
  return new THREE.MeshBasicMaterial({ color: blended, depthWrite: true })
}

const facadeTextureCache = new Map<string, THREE.CanvasTexture>()

function facadeTexture(baseColor: string, seed: number) {
  const key = `${baseColor}:${seed}`
  const cached = facadeTextureCache.get(key)
  if (cached) return cached
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const base = new THREE.Color(baseColor)
  ctx.fillStyle = `#${base.getHexString()}`
  ctx.fillRect(0, 0, size, size)
  for (let index = 0; index < 1500; index++) {
    const x = pseudoRandom(seed + index * 3) * size
    const y = pseudoRandom(seed + index * 7 + 1) * size
    const radius = 0.3 + pseudoRandom(seed + index * 11 + 2) * 1.8
    const light = pseudoRandom(seed + index * 13 + 3) > 0.5
    const alpha = 0.025 + pseudoRandom(seed + index * 17 + 4) * 0.08
    ctx.fillStyle = light ? `rgba(255,250,238,${alpha})` : `rgba(74,62,50,${alpha})`
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let index = 0; index < 12; index++) {
    const x = pseudoRandom(seed + index * 29 + 101) * size
    const y = pseudoRandom(seed + index * 31 + 103) * size
    ctx.strokeStyle = `rgba(88,72,58,${0.025 + pseudoRandom(seed + index * 37) * 0.035})`
    ctx.lineWidth = 0.5 + pseudoRandom(seed + index * 41) * 0.7
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + 8, y + 18, x - 4, y + 34)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = `facade-${baseColor.slice(1)}-${seed}`
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2.2, 2.2)
  texture.anisotropy = 4
  texture.userData.shared = true
  facadeTextureCache.set(key, texture)
  return texture
}

function facadeMaterial(baseColor: string, seed: number, roughness = 0.9) {
  const texture = facadeTexture(baseColor, seed)
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: texture,
    bumpMap: texture,
    bumpScale: 0.018,
    roughness,
  })
  return withSurfaceDetail(material, 'stone', [3, 2], 0.045, seed + 1)
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: THREE.Vector3,
  scale?: THREE.Vector3,
  rotation?: THREE.Euler,
) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.copy(position)
  if (scale) mesh.scale.copy(scale)
  if (rotation) mesh.rotation.copy(rotation)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addBox(
  parent: THREE.Object3D,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  rotationY = 0,
) {
  return addMesh(
    parent,
    new THREE.BoxGeometry(width, height, depth),
    material,
    V3(x, y, z),
    undefined,
    new THREE.Euler(0, rotationY, 0),
  )
}

function addRoofShingleField(
  parent: THREE.Object3D,
  material: THREE.Material,
  width: number,
  depth: number,
  rows: number,
  columns: number,
  seed: number,
  y = 0.085,
) {
  const tileDepth = depth / rows * 0.88
  const tileWidth = width / columns * 0.9
  for (let row = 0; row < rows; row++) {
    const z = -depth * 0.5 + (row + 0.5) * depth / rows
    const stagger = (row % 2) * tileWidth * 0.44
    for (let column = 0; column < columns; column++) {
      const x = -width * 0.5 + (column + 0.5) * width / columns + stagger
      if (Math.abs(x) > width * 0.48) continue
      const lift = y + pseudoRandom(seed + row * 31 + column * 7) * 0.012
      addMesh(
        parent,
        new THREE.BoxGeometry(tileWidth, 0.032, tileDepth),
        material,
        V3(x, lift, z),
        undefined,
        new THREE.Euler((pseudoRandom(seed + row * 17 + column * 13) - 0.5) * 0.035, 0, 0),
      )
      if (activeBuild) activeBuild.architectureDetails.roofTiles += 1
    }
  }
}

function addStoneFooting(
  parent: THREE.Object3D,
  material: THREE.Material,
  width: number,
  depth: number,
  height: number,
  seed: number,
  y = height * 0.5,
) {
  const frontCount = Math.max(4, Math.round(width / 0.52))
  const sideCount = Math.max(3, Math.round(depth / 0.58))
  for (let index = 0; index < frontCount; index++) {
    const x = -width * 0.5 + (index + 0.5) * width / frontCount
    const blockWidth = width / frontCount * (0.88 + pseudoRandom(seed + index) * 0.08)
    for (const side of [-1, 1]) {
      addBox(parent, material, x, y, side * depth * 0.5, blockWidth, height, 0.22, (pseudoRandom(seed + index * 13) - 0.5) * 0.06)
      if (activeBuild) activeBuild.architectureDetails.footingBlocks += 1
    }
  }
  for (let index = 0; index < sideCount; index++) {
    const z = -depth * 0.5 + (index + 0.5) * depth / sideCount
    const blockDepth = depth / sideCount * (0.86 + pseudoRandom(seed + index + 71) * 0.1)
    for (const side of [-1, 1]) {
      addBox(parent, material, side * width * 0.5, y, z, 0.22, height, blockDepth, (pseudoRandom(seed + index * 19) - 0.5) * 0.06)
      if (activeBuild) activeBuild.architectureDetails.footingBlocks += 1
    }
  }
}

function addWindowPlanter(
  parent: THREE.Object3D,
  wood: THREE.Material,
  foliage: THREE.Material,
  blossom: THREE.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  seed: number,
) {
  addBox(parent, wood, x, y, z, width, 0.2, 0.24)
  addBox(parent, wood, x, y + 0.08, z, width * 1.04, 0.04, 0.28)
  for (let index = 0; index < 7; index++) {
    const offset = (index - 3) * width / 8
    const leaf = addMesh(
      parent,
      new THREE.IcosahedronGeometry(0.09 + pseudoRandom(seed + index) * 0.035, 0),
      foliage,
      V3(x + offset, y + 0.19 + pseudoRandom(seed + index + 31) * 0.06, z + (pseudoRandom(seed + index + 61) - 0.5) * 0.08),
      V3(1.1, 0.72, 0.92),
    )
    leaf.castShadow = false
    if (index % 2 === 0) {
      addMesh(
        parent,
        new THREE.IcosahedronGeometry(0.045, 0),
        blossom,
        V3(x + offset + 0.04, y + 0.28 + pseudoRandom(seed + index + 91) * 0.05, z + 0.1),
      ).castShadow = false
    }
  }
  if (activeBuild) activeBuild.architectureDetails.windowPlanters += 1
}

function addCircle(
  parent: THREE.Object3D,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  radius: number,
  segments = 48,
) {
  return addMesh(
    parent,
    new THREE.CircleGeometry(radius, segments),
    material,
    V3(x, y, z),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  )
}

function addOrganicPatch(
  parent: THREE.Object3D,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  radius: number,
  scaleX: number,
  scaleZ: number,
  seed: number,
) {
  const geometry = new THREE.CircleGeometry(radius, 56)
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute
  for (let index = 0; index < positions.count; index++) {
    const px = positions.getX(index)
    const py = positions.getY(index)
    const distance = Math.hypot(px, py)
    if (distance < radius * 0.02) continue
    const angle = Math.atan2(py, px)
    const edge = 0.9 + Math.sin(angle * 5 + seed) * 0.055 + Math.sin(angle * 11 + seed * 0.7) * 0.035
    positions.setXY(index, px * edge, py * edge)
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
  return addMesh(
    parent,
    geometry,
    material,
    V3(x, y, z),
    V3(scaleX, scaleZ, 1),
    new THREE.Euler(-Math.PI / 2, 0, 0),
  )
}

function addCylinder(
  parent: THREE.Object3D,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments = 32,
) {
  return addMesh(parent, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material, V3(x, y, z))
}

function addBeamBetween(
  parent: THREE.Object3D,
  material: THREE.Material,
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius = 0.025,
  segments = 8,
) {
  const direction = new THREE.Vector3().subVectors(to, from)
  const length = direction.length()
  const beam = addMesh(
    parent,
    new THREE.CylinderGeometry(radius, radius, length, segments),
    material,
    new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5),
  )
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  return beam
}


function addPathRibbon(
  parent: THREE.Object3D,
  material: THREE.Material,
  points: Array<[number, number]>,
  width: number,
  y = 0.03,
) {
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < points.length; i++) {
    const previous = points[Math.max(0, i - 1)]
    const next = points[Math.min(points.length - 1, i + 1)]
    const dx = next[0] - previous[0]
    const dz = next[1] - previous[1]
    const length = Math.hypot(dx, dz) || 1
    const nx = -dz / length
    const nz = dx / length
    const x = points[i][0]
    const z = points[i][1]
    positions.push(x + nx * width / 2, y, z + nz * width / 2)
    positions.push(x - nx * width / 2, y, z - nz * width / 2)
    if (i < points.length - 1) {
      const index = i * 2
      indices.push(index, index + 1, index + 2, index + 1, index + 3, index + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const ribbon = new THREE.Mesh(geometry, material)
  ribbon.receiveShadow = true
  parent.add(ribbon)
  for (const [x, z] of points) {
    const joint = addCircle(parent, material, x, y + 0.001, z, width / 2, 24)
    joint.castShadow = false
  }
  return ribbon
}

function addSmoothPathRibbon(
  parent: THREE.Object3D,
  material: THREE.Material,
  points: Array<[number, number]>,
  width: number,
  y = 0.03,
) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => V3(x, y, z)), false, 'centripetal')
  const segments = Math.max(24, points.length * 10)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let index = 0; index <= segments; index++) {
    const t = index / segments
    const point = curve.getPoint(t)
    const tangent = curve.getTangent(t)
    const length = Math.hypot(tangent.x, tangent.z) || 1
    const nx = -tangent.z / length
    const nz = tangent.x / length
    const halfWidth = width * 0.5 * (0.94 + Math.sin(t * Math.PI) * 0.06)
    positions.push(point.x + nx * halfWidth, y, point.z + nz * halfWidth)
    positions.push(point.x - nx * halfWidth, y, point.z - nz * halfWidth)
    uvs.push(0, t * 7, 1, t * 7)
    if (index === segments) continue
    const vertex = index * 2
    indices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const ribbon = new THREE.Mesh(geometry, material)
  ribbon.receiveShadow = true
  parent.add(ribbon)
  return ribbon
}

function addShoreFoamRing(
  parent: THREE.Object3D,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  radius: number,
  phase: number,
) {
  const foam = addMesh(
    parent,
    new THREE.RingGeometry(radius * 0.94, radius, 64),
    material,
    V3(x, y, z),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  )
  foam.castShadow = false
  foam.receiveShadow = false
  foam.userData.phase = phase
  foam.renderOrder = 2
  return foam
}

function addWaterRipple(parent: THREE.Object3D, x: number, y: number, z: number, phase: number) {
  const material = new THREE.MeshBasicMaterial({
    color: '#e8ffff',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const ripple = addMesh(
    parent,
    new THREE.RingGeometry(0.29, 0.34, 32),
    material,
    V3(x, y, z),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  )
  ripple.userData.phase = phase
  ripple.castShadow = false
  ripple.receiveShadow = false
  ripple.renderOrder = 3
  return ripple
}

function pseudoRandom(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function vertexNoise(seed: number, x: number, y: number, z: number) {
  return pseudoRandom(seed * 41.37 + x * 127.1 + y * 311.7 + z * 74.7)
}

function organicCanopyGeometry(radius: number, seed: number) {
  const geometry = new THREE.IcosahedronGeometry(radius, 1)
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    const radial = 0.84 + vertexNoise(seed + index * 0.37, x, y, z) * 0.26
    const vertical = (y < 0 ? y * 0.9 : y) * (0.9 + vertexNoise(seed + 17 + index * 0.23, x, y, z) * 0.16)
    const skew = (vertexNoise(seed + 31, x, y, z) - 0.5) * radius * 0.12
    positions.setXYZ(index, x * radial + skew, vertical, z * radial)
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}

function createGrassTuftGeometry() {
  const geometries: THREE.BufferGeometry[] = []
  for (let index = 0; index < 3; index++) {
    const plane = new THREE.PlaneGeometry(0.62, 0.78)
    plane.translate(0, 0.39, 0)
    plane.rotateY(index * Math.PI / 3)
    geometries.push(plane)
  }
  return mergeGeometries(geometries, false) ?? geometries[0]
}

function addCascadeRibbon(
  root: THREE.Group,
  x: number,
  yBottom: number,
  z: number,
  width: number,
  height: number,
  material: THREE.Material,
  seed: number,
) {
  const segments = 12
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let row = 0; row <= segments; row++) {
    const t = row / segments
    const centerX = x + Math.sin(t * 6.4 + seed) * 0.07
    const halfWidth = width * (0.72 + (1 - t) * 0.36) * (0.94 + Math.sin(t * 11 + seed * 1.7) * 0.055)
    const y = yBottom + t * height + Math.sin(t * 9 + seed) * 0.025
    const offsetZ = z + Math.sin(t * 7 + seed * 0.8) * 0.025
    positions.push(centerX - halfWidth, y, offsetZ, centerX + halfWidth, y, offsetZ)
    uvs.push(0, t, 1, t)
    if (row === segments) continue
    const index = row * 2
    indices.push(index, index + 1, index + 2, index + 1, index + 3, index + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = false
  mesh.receiveShadow = false
  root.add(mesh)
  return mesh
}

function createMistTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62)
  gradient.addColorStop(0, 'rgba(255,255,255,.85)')
  gradient.addColorStop(0.35, 'rgba(255,255,255,.38)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'waterfall-mist-soft'
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createRainTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 32, 128)
  const gradient = ctx.createLinearGradient(0, 6, 0, 122)
  gradient.addColorStop(0, 'rgba(224,242,247,0)')
  gradient.addColorStop(0.18, 'rgba(224,242,247,.22)')
  gradient.addColorStop(0.78, 'rgba(235,249,252,.72)')
  gradient.addColorStop(1, 'rgba(235,249,252,0)')
  ctx.strokeStyle = gradient
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(16, 8)
  ctx.lineTo(16, 120)
  ctx.stroke()
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'rain-streak'
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createSplashTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 64, 64)
  ctx.strokeStyle = 'rgba(225,246,249,.82)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(32, 39, 18, 7, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(225,246,249,.42)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(32, 39, 25, 11, 0, 0, Math.PI * 2)
  ctx.stroke()
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'rain-splash-ring'
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function createWaterfallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.72 },
      uDeepColor: { value: new THREE.Color('#6aaeb4') },
      uFoamColor: { value: new THREE.Color('#efffff') },
    },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 transformed = position;
        transformed.x += sin(uv.y * 17.0 + uTime * 1.5) * 0.018 * (0.35 + uv.y);
        transformed.z += sin(uv.y * 11.0 - uTime * 2.1) * 0.012;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise21(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        float topAndBottom = smoothstep(0.0, 0.055, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float flowA = noise21(vec2(vUv.x * 18.0 + uTime * 0.08, vUv.y * 2.1 - uTime * 1.55));
        float flowB = noise21(vec2(vUv.x * 43.0 - uTime * 0.16, vUv.y * 4.3 - uTime * 2.35));
        float broad = noise21(vec2(vUv.x * 7.0, vUv.y * 1.45 - uTime * 0.72));
        float threads = smoothstep(0.48, 0.78, flowA) * 0.68 + smoothstep(0.68, 0.9, flowB) * 0.32;
        float splash = smoothstep(0.22, 0.0, vUv.y) * (0.3 + noise21(vec2(vUv.x * 20.0, uTime * 0.8)) * 0.7);
        float alpha = edge * topAndBottom * (0.1 + broad * 0.1 + threads * 0.3 + splash * 0.34);
        vec3 color = mix(uDeepColor, uFoamColor, 0.2 + threads * 0.56 + splash * 0.46);
        gl_FragColor = vec4(color, alpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

function addCliffMass(
  root: THREE.Group,
  x: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  seed: number,
  material: THREE.Material,
) {
  const geometry = new THREE.DodecahedronGeometry(1, 4)
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    const variation = 0.9 + vertexNoise(seed, x, y, z) * 0.18
    positions.setXYZ(
      index,
      x * variation,
      y * (0.94 + vertexNoise(seed + 19, x, y, z) * 0.12),
      z * variation,
    )
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
  const mesh = addMesh(
    root,
    geometry,
    material,
    V3(x, scaleY * 0.76, z),
    V3(scaleX, scaleY, scaleZ),
    new THREE.Euler(0, pseudoRandom(seed + 17) * Math.PI, (pseudoRandom(seed + 29) - 0.5) * 0.07),
  )
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function addGroundDensity(root: THREE.Group) {
  const build = activeBuild
  if (!build) return
  const grassGeometry = createGrassTuftGeometry()
  const count = 2000
  const grass = new THREE.InstancedMesh(grassGeometry, build.grassTuftMaterial, count)
  grass.name = 'wind-grass-tufts'
  grass.castShadow = false
  grass.receiveShadow = false
  const dummy = new THREE.Object3D()
  const colors = [new THREE.Color('#afc98a'), new THREE.Color('#c3d99e'), new THREE.Color('#9cba79'), new THREE.Color('#d0dfad'), new THREE.Color('#94b273')]
  for (let i = 0; i < count; i++) {
    const angle = pseudoRandom(i + 1) * Math.PI * 2
    const radius = 6.5 + Math.sqrt(pseudoRandom(i + 19)) * 82
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    dummy.position.set(x, 0.006, z)
    dummy.rotation.y = pseudoRandom(i + 41) * Math.PI
    const scale = 0.4 + pseudoRandom(i + 73) * 0.72
    dummy.scale.set(0.68 + pseudoRandom(i + 97) * 0.66, scale, 0.68 + pseudoRandom(i + 113) * 0.66)
    dummy.updateMatrix()
    grass.setMatrixAt(i, dummy.matrix)
    grass.setColorAt(i, colors[i % colors.length])
  }
  grass.instanceMatrix.needsUpdate = true
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true
  root.add(grass)

  const flowerGeometry = new THREE.IcosahedronGeometry(0.065, 1)
  const flowerMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 })
  const flowerCount = 600
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, flowerCount)
  const flowerColors = [new THREE.Color('#f1d58f'), new THREE.Color('#dda0b4'), new THREE.Color('#f4ebd4'), new THREE.Color('#c5a4d3')]
  const stemGeometry = new THREE.CylinderGeometry(0.006, 0.009, 0.18, 5)
  const stemMaterial = new THREE.MeshStandardMaterial({ color: '#537c4b', roughness: 1 })
  const stems = new THREE.InstancedMesh(stemGeometry, stemMaterial, flowerCount)
  for (let i = 0; i < flowerCount; i++) {
    const angle = pseudoRandom(i + 211) * Math.PI * 2
    const radius = 8 + Math.sqrt(pseudoRandom(i + 233)) * 80
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const height = 0.12 + pseudoRandom(i + 251) * 0.16
    dummy.position.set(x, height, z)
    dummy.rotation.set(0, pseudoRandom(i + 271) * Math.PI, 0)
    dummy.scale.setScalar(0.65 + pseudoRandom(i + 293) * 0.8)
    dummy.updateMatrix()
    flowers.setMatrixAt(i, dummy.matrix)
    flowers.setColorAt(i, flowerColors[i % flowerColors.length])
    dummy.position.set(x, height * 0.5, z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(0.8 + pseudoRandom(i + 307) * 0.8)
    dummy.updateMatrix()
    stems.setMatrixAt(i, dummy.matrix)
  }
  flowers.instanceMatrix.needsUpdate = true
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true
  flowers.castShadow = false
  stems.castShadow = false
  root.add(flowers, stems)

  const pebbleCount = 320
  const pebbles = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.075, 0), build.stoneMaterial, pebbleCount)
  for (let i = 0; i < pebbleCount; i++) {
    const angle = pseudoRandom(i + 509) * Math.PI * 2
    const radius = 6 + Math.sqrt(pseudoRandom(i + 521)) * 82
    dummy.position.set(Math.cos(angle) * radius, 0.035, Math.sin(angle) * radius)
    dummy.rotation.set(pseudoRandom(i + 541) * Math.PI, pseudoRandom(i + 557) * Math.PI, pseudoRandom(i + 563) * Math.PI)
    dummy.scale.set(0.45 + pseudoRandom(i + 577) * 1.1, 0.25 + pseudoRandom(i + 587) * 0.6, 0.45 + pseudoRandom(i + 599) * 1.1)
    dummy.updateMatrix()
    pebbles.setMatrixAt(i, dummy.matrix)
  }
  pebbles.castShadow = true
  pebbles.receiveShadow = true
  root.add(pebbles)
}

function makeCloud(root: THREE.Group, x: number, y: number, z: number, scale: number, phase: number) {
  const cloud = new THREE.Group()
  const seed = Math.floor(pseudoRandom(phase * 97 + x * 0.13 + z * 0.19) * 1_000_000)
  const random = (offset: number) => pseudoRandom(seed + offset)
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#fffef9', roughness: 1, emissive: '#f4f7f6', emissiveIntensity: 0.45, vertexColors: true })
  const baseOffsets = [
    [0, 0.08, 0, 1.02, 0], [-1.25, -0.04, 0.12, 0.78, 1], [1.28, 0, -0.08, 0.82, 0],
    [-2.25, -0.18, 0.06, 0.58, 1], [2.28, -0.16, 0.02, 0.62, 1], [-0.58, 0.34, -0.08, 0.66, 0],
    [0.68, 0.3, 0.02, 0.7, 0], [0, -0.24, 0.08, 0.76, 1],
  ] as const
  const cloudGeometries: THREE.BufferGeometry[] = []
  baseOffsets.forEach(([baseX, baseY, baseZ, baseSize, materialIndex], index) => {
    const ox = baseX * (0.84 + random(index + 1) * 0.32)
    const oy = baseY + (random(index + 21) - 0.5) * 0.08
    const oz = baseZ * (0.82 + random(index + 31) * 0.36) + (random(index + 41) - 0.5) * 0.12
    const size = baseSize * (0.84 + random(index + 51) * 0.34)
    const geometry = new THREE.SphereGeometry(1.16 * size, 18, 12)
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(positions.count * 3)
    const baseColor = new THREE.Color(materialIndex ? '#e9f0ee' : '#fffef9')
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const vx = positions.getX(vertex)
      const vy = positions.getY(vertex)
      const vz = positions.getZ(vertex)
      const radial = 0.9 + vertexNoise(seed + index * 23 + vertex * 0.17, vx, vy, vz) * 0.18
      positions.setXYZ(vertex, vx * radial, vy * radial * (vy < 0 ? 0.88 : 1), vz * radial)
      const brightness = 0.9 + vertexNoise(seed + index * 37 + vertex * 0.11, vx, vy, vz) * 0.1
      colors[vertex * 3] = baseColor.r * brightness
      colors[vertex * 3 + 1] = baseColor.g * brightness
      colors[vertex * 3 + 2] = baseColor.b * brightness
    }
    positions.needsUpdate = true
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.scale(1.5, 0.84, 0.98)
    geometry.translate(ox, oy, oz)
    cloudGeometries.push(geometry)
  })
  const merged = mergeGeometries(cloudGeometries, false)
  cloudGeometries.forEach(geometry => geometry.dispose())
  if (merged) {
    const puff = new THREE.Mesh(merged, cloudMaterial)
    puff.castShadow = false
    puff.receiveShadow = false
    cloud.add(puff)
  }
  cloud.position.set(x, y, z)
  cloud.scale.set(scale * (0.92 + random(71) * 0.16), scale * (0.9 + random(73) * 0.18), scale)
  cloud.rotation.y = (random(77) - 0.5) * 0.32
  cloud.userData.phase = phase
  cloud.userData.homeX = x
  cloud.userData.keepDynamic = true
  cloud.userData.puffCount = baseOffsets.length
  cloud.userData.variant = Math.floor(random(79) * 1000)
  root.add(cloud)
  return cloud
}

function makeMountainGeometry(
  radius: number,
  height: number,
  seed: number,
  baseColor: string,
  snowLine = 1,
  radialSegments = 28,
  heightSegments = 7,
) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const base = new THREE.Color(baseColor)
  const snow = new THREE.Color('#edf3ee')
  const ridgeNoise = (offset: number) => pseudoRandom(seed + offset) - 0.5
  const lightAngle = 0.62 + pseudoRandom(seed + 1) * 0.55
  for (let ring = 0; ring <= heightSegments; ring++) {
    const t = ring / heightSegments
    const taper = Math.pow(1 - t, 1.18)
    const centerX = Math.sin(seed * 0.71) * radius * 0.045 * t
    const centerZ = Math.cos(seed * 0.53) * radius * 0.04 * t
    for (let segment = 0; segment < radialSegments; segment++) {
      const angle = segment / radialSegments * Math.PI * 2
      const ridge = 1 + Math.sin(angle * 3 + seed * 0.37) * 0.085 +
        Math.sin(angle * 7 - seed * 0.19) * 0.035 + ridgeNoise(ring * 101 + segment * 13) * 0.055
      const localRadius = Math.max(0.004, radius * taper * ridge)
      const yNoise = ring > 0 && ring < heightSegments ? ridgeNoise(ring * 149 + segment * 17) * height * 0.018 : 0
      positions.push(
        centerX + Math.cos(angle) * localRadius,
        t * height + yNoise,
        centerZ + Math.sin(angle) * localRadius,
      )
      const directional = 0.76 + Math.max(0, Math.cos(angle - lightAngle)) * 0.24
      const altitude = 0.84 + t * 0.16
      const color = base.clone().multiplyScalar(directional * altitude)
      const snowAmount = snowLine < 1
        ? THREE.MathUtils.smoothstep(t + ridgeNoise(ring * 181 + segment * 19) * 0.07, snowLine, Math.min(1, snowLine + 0.2))
        : 0
      color.lerp(snow, snowAmount)
      color.setRGB(Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b))
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let ring = 0; ring < heightSegments; ring++) {
    for (let segment = 0; segment < radialSegments; segment++) {
      const next = (segment + 1) % radialSegments
      const a = ring * radialSegments + segment
      const b = ring * radialSegments + next
      const c = (ring + 1) * radialSegments + segment
      const d = (ring + 1) * radialSegments + next
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.userData.seed = seed
  geometry.userData.radialSegments = radialSegments
  geometry.userData.heightSegments = heightSegments
  return geometry
}

function makeButterfly(root: THREE.Group, x: number, z: number, color: string, phase: number) {
  const butterfly = new THREE.Group()
  const wingMaterial = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
  const bodyMaterial = standardMaterial('#493e36', 0.8)
  addMesh(butterfly, new THREE.CapsuleGeometry(0.018, 0.08, 3, 6), bodyMaterial, V3(0, 0.84, 0))
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.12, -0.02, 0.2, 0.08, 0.16, 0.18)
  shape.bezierCurveTo(0.1, 0.27, 0.02, 0.2, 0, 0.08)
  shape.closePath()
  const left = addMesh(butterfly, new THREE.ShapeGeometry(shape), wingMaterial, V3(-0.025, 0.95, 0))
  left.rotation.y = Math.PI / 2
  const right = addMesh(butterfly, new THREE.ShapeGeometry(shape), wingMaterial, V3(0.025, 0.95, 0))
  right.scale.x = -1
  right.rotation.y = Math.PI / 2
  butterfly.position.set(x, 0, z)
  butterfly.userData.phase = phase
  butterfly.userData.homeX = x
  butterfly.userData.homeZ = z
  butterfly.userData.leftWing = left
  butterfly.userData.rightWing = right
  butterfly.userData.keepDynamic = true
  root.add(butterfly)
  return butterfly
}

type AmbientPose = 'stand' | 'chat' | 'sit' | 'lean' | 'garden'

interface AmbientResidentConfig {
  x: number
  z: number
  yaw: number
  pose: AmbientPose
  shirt: string
  pants: string
  skin: string
  hair: string
  accent?: string
}

function makeAmbientResident(root: THREE.Group, config: AmbientResidentConfig, materialCache: Map<string, THREE.MeshStandardMaterial>) {
  if (!placementClear(config.x, config.z, 0.38, 'structure')) return false
  const residentMaterial = (color: string, roughness = 0.9) => {
    const key = `${color}:${roughness}`
    const existing = materialCache.get(key)
    if (existing) return existing
    const material = standardMaterial(color, roughness)
    materialCache.set(key, material)
    return material
  }
  const shirt = residentMaterial(config.shirt, 0.88)
  const pants = residentMaterial(config.pants, 0.94)
  const skin = residentMaterial(config.skin, 0.82)
  const hair = residentMaterial(config.hair, 0.96)
  const accent = residentMaterial(config.accent ?? config.shirt, 0.7)
  const group = new THREE.Group()
  group.position.set(config.x, 0, config.z)
  group.rotation.y = config.yaw

  const seated = config.pose === 'sit'
  const crouched = config.pose === 'garden'
  const torsoY = seated ? 1.01 : crouched ? 0.78 : 1.12
  const headY = torsoY + 0.6
  const body = addMesh(group, new THREE.CapsuleGeometry(0.205, 0.38, 5, 12), shirt, V3(0, torsoY, 0), V3(1, 1, 0.72))
  body.castShadow = true
  const belt = addCylinder(group, accent, 0, torsoY - 0.19, 0, 0.205, 0.215, 0.07, 14)
  belt.scale.z = 0.74
  const head = addMesh(group, new THREE.SphereGeometry(0.215, 14, 10), skin, V3(0, headY, 0.005), V3(0.92, 1, 0.9))
  head.castShadow = true
  const hairCap = addMesh(group, new THREE.SphereGeometry(0.225, 14, 9), hair, V3(0, headY + 0.095, -0.015), V3(1, 0.58, 1))
  hairCap.castShadow = false
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.SphereGeometry(0.018, 8, 6), residentMaterial('#2e2926', 0.5), V3(side * 0.067, headY + 0.012, 0.19), V3(0.8, 0.8, 0.45)).castShadow = false
    addMesh(group, new THREE.SphereGeometry(0.043, 8, 6), residentMaterial(config.skin, 0.82), V3(side * 0.205, headY, -0.005), V3(0.55, 0.9, 0.42)).castShadow = false
  }
  if (config.pose === 'garden') {
    const brim = addCylinder(group, residentMaterial(config.accent ?? '#b99a67', 0.94), 0, headY + 0.19, 0, 0.31, 0.31, 0.045, 18)
    brim.scale.z = 0.86
    addCylinder(group, residentMaterial(config.accent ?? '#b99a67', 0.94), 0, headY + 0.27, 0, 0.16, 0.2, 0.14, 14)
  } else if (config.pose === 'lean') {
    addCylinder(group, hair, 0, headY + 0.16, -0.03, 0.11, 0.16, 0.15, 12)
  }

  const makeLimb = (from: THREE.Vector3, to: THREE.Vector3, material: THREE.Material, radius: number) => addBeamBetween(group, material, from, to, radius, 8)
  if (config.pose === 'sit') {
    for (const side of [-1, 1]) {
      const hip = V3(side * 0.11, 0.72, 0.02)
      const knee = V3(side * 0.12, 0.52, 0.4)
      const foot = V3(side * 0.12, 0.12, 0.45)
      makeLimb(hip, knee, pants, 0.075)
      makeLimb(knee, foot, pants, 0.065)
      addBox(group, residentMaterial('#4a4039', 0.88), side * 0.12, 0.095, 0.49, 0.14, 0.1, 0.22)
    }
  } else if (config.pose === 'garden') {
    for (const side of [-1, 1]) {
      const hip = V3(side * 0.11, 0.55, 0)
      const knee = V3(side * 0.15, 0.25, 0.26)
      const foot = V3(side * 0.16, 0.09, -0.03)
      makeLimb(hip, knee, pants, 0.075)
      makeLimb(knee, foot, pants, 0.06)
    }
  } else {
    for (const side of [-1, 1]) {
      const hip = V3(side * 0.095, 0.72, 0)
      const foot = V3(side * 0.11, 0.12, 0.03)
      makeLimb(hip, foot, pants, 0.073)
      addBox(group, residentMaterial('#443a34', 0.88), side * 0.11, 0.08, 0.08, 0.14, 0.11, 0.25)
    }
  }

  const leftShoulder = V3(-0.24, torsoY + 0.2, 0)
  const rightShoulder = V3(0.24, torsoY + 0.2, 0)
  let leftHand = V3(-0.33, torsoY - 0.34, 0.06)
  let rightHand = V3(0.34, torsoY - 0.32, 0.08)
  if (config.pose === 'chat') {
    leftHand = V3(-0.3, torsoY - 0.22, 0.17)
    rightHand = V3(0.15, torsoY + 0.02, 0.3)
  } else if (config.pose === 'sit') {
    leftHand = V3(-0.28, torsoY - 0.28, 0.28)
    rightHand = V3(0.26, torsoY - 0.25, 0.24)
  } else if (config.pose === 'lean') {
    leftHand = V3(-0.38, torsoY - 0.18, 0.26)
    rightHand = V3(0.38, torsoY - 0.2, 0.28)
  } else if (config.pose === 'garden') {
    leftHand = V3(-0.33, torsoY - 0.35, 0.2)
    rightHand = V3(0.2, torsoY - 0.48, 0.34)
  }
  for (const [shoulder, hand] of [[leftShoulder, leftHand], [rightShoulder, rightHand]] as const) {
    const elbow = shoulder.clone().lerp(hand, 0.52)
    elbow.y -= config.pose === 'chat' ? 0.04 : 0.08
    makeLimb(shoulder, elbow, shirt, 0.066)
    makeLimb(elbow, hand, skin, 0.047)
    addMesh(group, new THREE.SphereGeometry(0.062, 10, 8), skin, hand, V3(0.85, 0.72, 1.05))
  }
  if (config.pose === 'chat') {
    addCylinder(group, residentMaterial('#ece0c7', 0.7), rightHand.x, rightHand.y - 0.025, rightHand.z + 0.045, 0.055, 0.045, 0.11, 12)
  } else if (config.pose === 'sit') {
    addBox(group, residentMaterial('#7a5f49', 0.9), 0, torsoY - 0.25, 0.26, 0.32, 0.035, 0.24, -0.15)
  } else if (config.pose === 'garden') {
    addMesh(group, new THREE.TorusGeometry(0.21, 0.025, 6, 18, Math.PI), residentMaterial('#9b7a51', 0.92), V3(-0.3, 0.18, 0.18), undefined, new THREE.Euler(0, 0.35, 0)).castShadow = true
  }
  root.add(group)
  registerCollider(config.x, config.z, seated || crouched ? 0.32 : 0.3, 'structure', 0.38, headY + 0.4)
  return true
}

function makePerchedBird(root: THREE.Group, x: number, y: number, z: number, yaw: number, color: string, seed: number) {
  const bird = new THREE.Group()
  bird.position.set(x, y, z)
  bird.rotation.y = yaw
  const feather = standardMaterial(color, 0.92)
  const dark = standardMaterial('#3b322b', 0.7)
  addMesh(bird, new THREE.SphereGeometry(0.075, 10, 7), feather, V3(0, 0.02, 0), V3(0.78, 0.72, 1.25))
  addMesh(bird, new THREE.SphereGeometry(0.052, 10, 7), feather, V3(0, 0.075, 0.075), V3(0.92, 0.88, 0.92))
  const beak = addMesh(bird, new THREE.ConeGeometry(0.018, 0.055, 6), dark, V3(0, 0.075, 0.135), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  beak.castShadow = false
  addBox(bird, dark, 0, 0.015, -0.095, 0.075, 0.018, 0.13, 0).rotation.x = -0.18
  for (const side of [-1, 1]) addMesh(bird, new THREE.SphereGeometry(0.008, 6, 4), dark, V3(side * 0.033, 0.09, 0.115)).castShadow = false
  if (seed % 3 === 0) addCylinder(bird, feather, 0, 0.12, -0.005, 0.02, 0.045, 0.08, 7).rotation.z = 0.25
  root.add(bird)
  return bird
}

function addAmbientLife(root: THREE.Group) {
  const materialCache = new Map<string, THREE.MeshStandardMaterial>()
  const residents: AmbientResidentConfig[] = [
    { x: 3.5, z: 7.35, yaw: 0.72, pose: 'chat', shirt: '#8a6553', pants: '#4e5852', skin: '#e4b58f', hair: '#4a3328', accent: '#d8b77b' },
    { x: 4.25, z: 8.05, yaw: 3.86, pose: 'chat', shirt: '#647a8f', pants: '#596059', skin: '#cf9875', hair: '#2d3134', accent: '#d3c2a0' },
    { x: 33.2, z: 34.3, yaw: 1.1, pose: 'stand', shirt: '#a36f67', pants: '#4f4d49', skin: '#e6b58d', hair: '#6c4a36' },
    { x: 34.45, z: 35.0, yaw: 4.18, pose: 'chat', shirt: '#6e8169', pants: '#5a5661', skin: '#bd805f', hair: '#292724', accent: '#d1a66c' },
    { x: -2.6, z: 51.8, yaw: 0.6, pose: 'sit', shirt: '#b28562', pants: '#4f5b55', skin: '#e6bd99', hair: '#583b2d' },
    { x: 7.05, z: 53.0, yaw: -2.35, pose: 'sit', shirt: '#7f718f', pants: '#505057', skin: '#c68e6d', hair: '#332d2b' },
    { x: -37.6, z: 30.1, yaw: Math.PI, pose: 'lean', shirt: '#83705c', pants: '#46504c', skin: '#d8a883', hair: '#4b372b' },
    { x: -55.2, z: 7.15, yaw: 0.35, pose: 'garden', shirt: '#768660', pants: '#5a5442', skin: '#d4a17c', hair: '#503a2e', accent: '#c0a067' },
    { x: 17.35, z: -49.7, yaw: 0.2, pose: 'stand', shirt: '#6d8490', pants: '#4a5157', skin: '#e2b28c', hair: '#3b302c' },
    { x: 54.2, z: 10.6, yaw: -1.3, pose: 'stand', shirt: '#9b715d', pants: '#4b5350', skin: '#c68c68', hair: '#332a26' },
  ]
  let count = 0
  for (const resident of residents) {
    if (makeAmbientResident(root, resident, materialCache)) count++
  }
  const birds = [
    [-6, 2.48, 8, 0.4, '#d5c5a7'], [6.2, 2.45, 7.8, 2.6, '#b88463'],
    [0, 2.43, -7.7, -0.5, '#c7b28b'], [-18, 2.4, 16.8, 1.2, '#9f7c68'],
    [25, 2.42, 22, 2.9, '#d7cdb8'], [-8.5, 2.4, -6, 0.8, '#b99572'],
  ] as const
  birds.forEach((bird, index) => makePerchedBird(root, bird[0], bird[1], bird[2], bird[3], bird[4], index))
  return count
}

function textTexture(text: string, background = '#163b36', foreground = '#fffaf0') {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = background
  ctx.beginPath()
  ctx.roundRect(8, 8, 624, 144, 38)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.22)'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.fillStyle = foreground
  ctx.font = '600 50px system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 320, 82)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createLabelSprite(text: string, background = '#163b36', foreground = '#fffaf0') {
  const material = new THREE.SpriteMaterial({
    map: textTexture(text, background, foreground),
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(2.75, 0.69, 1)
  sprite.renderOrder = 20
  return sprite
}

function makeSign(root: THREE.Group, label: string, x: number, z: number, rotationY = 0) {
  if (!placementClear(x, z, 0.62, 'sign')) return createLabelSprite(label, '#29554c')
  const wood = standardMaterial('#b0865f', 0.95)
  const frame = standardMaterial('#654d38', 0.9)
  const panel = standardMaterial('#dbc695', 0.92)
  const sign = new THREE.Group()
  sign.name = `landmark-sign-${label.toLowerCase().replaceAll(' ', '-')}`
  sign.position.set(x, 0, z)
  sign.rotation.y = rotationY
  root.add(sign)
  for (const postX of [-0.58, 0.58]) addCylinder(sign, wood, postX, 0.63, 0, 0.045, 0.06, 1.2, 12)
  addBeamBetween(sign, wood, V3(-0.58, 0.32, 0), V3(0, 0.76, 0), 0.035, 6)
  addBeamBetween(sign, wood, V3(0.58, 0.32, 0), V3(0, 0.76, 0), 0.035, 6)
  addBox(sign, frame, 0, 1.08, 0, 1.68, 0.6, 0.12)
  addBox(sign, panel, 0, 1.08, 0.071, 1.48, 0.42, 0.035)
  addBox(sign, frame, 0, 1.32, 0.02, 1.76, 0.075, 0.2)
  for (const boltX of [-0.77, 0.77]) {
    addCylinder(sign, frame, boltX, 1.14, 0.105, 0.035, 0.035, 0.028, 10).rotation.x = Math.PI / 2
  }
  const sprite = createLabelSprite(label, '#29554c')
  sprite.position.set(0, 1.1, 0.12)
  sprite.scale.set(1.38, 0.34, 1)
  sign.add(sprite)
  registerCollider(x, z, 0.62, 'sign')
  if (activeBuild) activeBuild.architectureDetails.framedSigns += 1
  return sprite
}

function makeTree(_root: THREE.Group, x: number, z: number, scale = 1, tone = 0) {
  const build = activeBuild
  if (!build) return
  const treeRoot = build.ambientTreeRoot
  const seed = Math.floor(pseudoRandom(x * 1.83 + z * 3.17 + tone * 7.1 + 419) * 1_000_000)
  const random = (offset: number) => pseudoRandom(seed + offset)
  const variant = Math.abs(Math.round(x * 0.31 + z * 0.47 + tone * 2)) % 3
  const trunkHeight = (2.15 + random(1) * (variant === 1 ? 0.62 : 0.44)) * scale
  const trunkRadius = (0.16 + random(3) * 0.055) * scale
  if (!placementClear(x, z, trunkRadius * 1.35, 'tree')) return
  const leanX = (random(5) - 0.5) * 0.09
  const leanZ = (random(7) - 0.5) * 0.09
  const trunkGeometry = new THREE.CylinderGeometry(trunkRadius * 0.58, trunkRadius, trunkHeight, 14, 7)
  const positions = trunkGeometry.getAttribute('position') as THREE.BufferAttribute
  const twist = random(9) * Math.PI * 2
  for (let index = 0; index < positions.count; index++) {
    const px = positions.getX(index)
    const py = positions.getY(index)
    const pz = positions.getZ(index)
    const angle = Math.atan2(pz, px)
    const ripple = 1 + Math.sin(angle * 5 + (py + trunkHeight / 2) * 2.7 + twist) * 0.055 + (random(index + 100) - 0.5) * 0.045
    positions.setX(index, px * ripple + leanX * (py / trunkHeight))
    positions.setZ(index, pz * ripple + leanZ * (py / trunkHeight))
  }
  positions.needsUpdate = true
  trunkGeometry.computeVertexNormals()
  const trunk = addMesh(treeRoot, trunkGeometry, build.barkMaterial, V3(x, trunkHeight / 2, z))
  trunk.castShadow = true
  trunk.receiveShadow = true

  for (let rootIndex = 0; rootIndex < 5; rootIndex++) {
    const angle = rootIndex * Math.PI * 2 / 5 + random(rootIndex + 21) * 0.5
    const end = V3(
      x + Math.cos(angle) * (0.42 + random(rootIndex + 31) * 0.34) * scale,
      0.035,
      z + Math.sin(angle) * (0.42 + random(rootIndex + 41) * 0.34) * scale,
    )
    addBeamBetween(treeRoot, build.barkMaterial, V3(x, 0.32 * scale, z), end, (0.07 + random(rootIndex + 51) * 0.035) * scale, 7)
  }

  const canopySpread = ((variant === 1 ? 0.92 : 0.74) + random(61) * 0.18) * 1.08
  const branchCount = variant === 1 ? 6 : 5
  const centers: THREE.Vector3[] = []
  for (let branchIndex = 0; branchIndex < branchCount; branchIndex++) {
    const angle = branchIndex * Math.PI * 2 / branchCount + random(branchIndex + 71) * 0.6
    const startY = trunkHeight * (0.48 + random(branchIndex + 81) * 0.22)
    const start = V3(x + leanX * (startY / trunkHeight), startY, z + leanZ * (startY / trunkHeight))
    const reach = canopySpread * (0.68 + random(branchIndex + 91) * 0.35) * scale
    const end = V3(
      x + Math.cos(angle) * reach,
      trunkHeight + (0.05 + random(branchIndex + 101) * 0.47) * scale,
      z + Math.sin(angle) * reach,
    )
    addBeamBetween(treeRoot, build.barkMaterial, start, end, (0.075 + random(branchIndex + 111) * 0.035) * scale, 8)
    const mid = start.clone().lerp(end, 0.58)
    const forkAngle = angle + (random(branchIndex + 121) - 0.5) * 1.1
    const forkEnd = mid.clone().add(V3(
      Math.cos(forkAngle) * 0.34 * scale,
      (0.25 + random(branchIndex + 131) * 0.28) * scale,
      Math.sin(forkAngle) * 0.34 * scale,
    ))
    addBeamBetween(treeRoot, build.barkMaterial, mid, forkEnd, (0.035 + random(branchIndex + 141) * 0.018) * scale, 6)
    for (let twigIndex = 0; twigIndex < 2; twigIndex++) {
      const twigBase = mid.clone().lerp(forkEnd, 0.48 + twigIndex * 0.24)
      const twigAngle = forkAngle + (twigIndex === 0 ? -0.9 : 0.9) + (random(branchIndex + twigIndex + 151) - 0.5) * 0.35
      const twigEnd = twigBase.clone().add(V3(
        Math.cos(twigAngle) * (0.16 + random(branchIndex + twigIndex + 161) * 0.12) * scale,
        (0.12 + random(branchIndex + twigIndex + 171) * 0.14) * scale,
        Math.sin(twigAngle) * (0.16 + random(branchIndex + twigIndex + 181) * 0.12) * scale,
      ))
      addBeamBetween(treeRoot, build.barkMaterial, twigBase, twigEnd, (0.014 + random(branchIndex + twigIndex + 191) * 0.01) * scale, 5)
      centers.push(twigEnd)
    }
    centers.push(end, forkEnd)
  }
  centers.push(V3(x, trunkHeight + 0.42 * scale, z))

  const leafIndex = (tone + variant) % build.ambientLeafBuckets.length
  const cardCount = 7 + variant * 2
  const canopyBottoms: number[] = []
  centers.forEach((center, centerIndex) => {
    const clusterRadius = (0.58 + random(centerIndex + 171) * 0.26) * scale
    const clusterScaleX = 1.06 + random(centerIndex + 181) * 0.3
    const clusterScaleY = 0.7 + random(centerIndex + 191) * 0.34
    const clusterScaleZ = 0.98 + random(centerIndex + 201) * 0.26
    const coreIndex = (leafIndex + centerIndex) % build.leafCoreMaterials.length
    const core = addMesh(
      treeRoot,
      organicCanopyGeometry(clusterRadius, seed + centerIndex * 97),
      build.leafCoreMaterials[coreIndex],
      center,
      V3(clusterScaleX, clusterScaleY, clusterScaleZ),
    )
    canopyBottoms.push(center.y - clusterRadius * clusterScaleY * 0.92)
    core.castShadow = true
    for (let cardIndex = 0; cardIndex < cardCount; cardIndex++) {
      const theta = random(centerIndex * 1000 + cardIndex * 7 + 201) * Math.PI * 2
      const radial = Math.sqrt(random(centerIndex * 1000 + cardIndex * 9 + 211)) * clusterRadius * 1.52
      const vertical = (random(centerIndex * 1000 + cardIndex * 11 + 221) - 0.5) * clusterRadius * 2.15
      const offset = V3(Math.cos(theta) * radial, vertical, Math.sin(theta) * radial)
      const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        random(cardIndex + 251 + seed % 997) * Math.PI,
        random(cardIndex + 261 + seed % 991) * Math.PI,
        random(cardIndex + 271 + seed % 983) * Math.PI,
      ))
      const cardScale = (1.05 + random(cardIndex + 281 + seed % 977) * 0.9) * scale
      const bucketIndex = (leafIndex + (cardIndex % 7 === 0 ? 1 : cardIndex % 11 === 0 ? 2 : 0)) % build.ambientLeafBuckets.length
      build.ambientLeafBuckets[bucketIndex].push(new THREE.Matrix4().compose(center.clone().add(offset), quaternion, V3(cardScale, cardScale, cardScale)))
    }
  })

  build.treeAudits.push({
    x,
    z,
    kind: 'broadleaf',
    trunkTop: trunkHeight,
    canopyBottom: Math.min(...canopyBottoms),
    canopyCoreCount: centers.length,
    foliageCardCount: centers.length * cardCount,
  })
  const canopyTop = Math.max(...centers.map(center => center.y + scale * 0.92))
  build.ambientTreeAnchors.push({
    x,
    z,
    height: Math.max(2.8, canopyTop),
    rotation: random(991) * Math.PI * 2,
    phase: random(997) * Math.PI * 2,
    tone: tone % 3,
    season: 0,
  })

  registerCollider(x, z, trunkRadius * 1.35, 'tree', canopySpread * scale * 1.2, trunkHeight + 1.2 * scale)
}

function makeWillowTree(root: THREE.Group, x: number, z: number, scale = 1, tone = 0) {
  const build = activeBuild
  if (!build) return
  const seed = Math.floor(pseudoRandom(x * 2.71 + z * 4.13 + tone * 11.7 + 907) * 1_000_000)
  const random = (offset: number) => pseudoRandom(seed + offset)
  const trunkRadius = (0.25 + random(1) * 0.05) * scale
  if (!placementClear(x, z, trunkRadius * 1.5, 'tree')) return
  const trunkHeight = (2.65 + random(3) * 0.42) * scale
  const trunk = addCylinder(root, build.barkMaterial, x, trunkHeight / 2, z, trunkRadius * 0.62, trunkRadius, trunkHeight, 14)
  trunk.rotation.z = (random(5) - 0.5) * 0.08
  trunk.castShadow = true
  trunk.receiveShadow = true

  const trunkTop = V3(x, trunkHeight, z)
  for (let rootIndex = 0; rootIndex < 5; rootIndex++) {
    const angle = rootIndex * Math.PI * 2 / 5 + random(rootIndex + 11) * 0.45
    const end = V3(
      x + Math.cos(angle) * (0.46 + random(rootIndex + 21) * 0.28) * scale,
      0.035,
      z + Math.sin(angle) * (0.46 + random(rootIndex + 31) * 0.28) * scale,
    )
    addBeamBetween(root, build.barkMaterial, V3(x, 0.28 * scale, z), end, 0.055 * scale, 7)
  }

  const leafIndex = (tone + 1) % build.leafBuckets.length
  const coreCenters = [
    trunkTop.clone().add(V3(0, 0.24 * scale, 0)),
    trunkTop.clone().add(V3(0.58 * scale, 0.12 * scale, 0.18 * scale)),
    trunkTop.clone().add(V3(-0.52 * scale, 0.18 * scale, -0.2 * scale)),
    trunkTop.clone().add(V3(-0.1 * scale, 0.34 * scale, 0.56 * scale)),
    trunkTop.clone().add(V3(0.12 * scale, 0.3 * scale, -0.54 * scale)),
  ]
  const canopyBottoms: number[] = []
  let foliageCardCount = 0
  coreCenters.forEach((center, index) => {
    const radius = (0.72 + random(index + 41) * 0.18) * scale
    const scaleY = 0.58 + random(index + 51) * 0.14
    const core = addMesh(
      root,
      organicCanopyGeometry(radius, seed + index * 131),
      build.leafCoreMaterials[leafIndex],
      center,
      V3(1.25, scaleY, 1.15),
    )
    core.castShadow = true
    canopyBottoms.push(center.y - radius * scaleY * 0.94)
    const cards = 13 + index
    addLeafBurst(center, radius * 1.2, leafIndex, cards, seed + index * 67)
    foliageCardCount += cards
  })

  for (let frondIndex = 0; frondIndex < 12; frondIndex++) {
    const angle = frondIndex * Math.PI * 2 / 12 + random(frondIndex + 71) * 0.36
    const origin = trunkTop.clone().add(V3(
      Math.cos(angle) * 0.38 * scale,
      0.16 * scale + random(frondIndex + 81) * 0.18 * scale,
      Math.sin(angle) * 0.38 * scale,
    ))
    const reach = (1.2 + random(frondIndex + 91) * 0.62) * scale
    const drop = (1.0 + random(frondIndex + 101) * 1.05) * scale
    const mid = origin.clone().add(V3(Math.cos(angle) * reach * 0.55, -drop * 0.38, Math.sin(angle) * reach * 0.55))
    const end = origin.clone().add(V3(Math.cos(angle) * reach, -drop, Math.sin(angle) * reach))
    addBeamBetween(root, build.leafCoreMaterials[leafIndex], origin, mid, 0.022 * scale, 5)
    addBeamBetween(root, build.leafCoreMaterials[leafIndex], mid, end, 0.014 * scale, 5)
    addLeafBurst(mid, 0.28 * scale, leafIndex, 6, seed + frondIndex * 101 + 3)
    addLeafBurst(end, 0.22 * scale, leafIndex, 4, seed + frondIndex * 103 + 7)
    foliageCardCount += 10
  }

  build.treeAudits.push({
    x,
    z,
    kind: 'willow',
    trunkTop: trunkHeight,
    canopyBottom: Math.min(...canopyBottoms),
    canopyCoreCount: coreCenters.length,
    foliageCardCount,
  })
  registerCollider(x, z, trunkRadius * 1.5, 'tree', 2.15 * scale, trunkHeight + 1.5 * scale)
}

function addLeafCardInstances(root: THREE.Group, build: WorldBuildContext) {
  const geometry = new THREE.PlaneGeometry(1, 0.72, 1, 1)
  const tintPalette = ['#f7f8eb', '#e5eccb', '#d3e1b9', '#edf0d7'].map(color => new THREE.Color(color))
  let cardMeshes = 0
  let cards = 0
  let instanceTinted = false
  let alphaToCoverage = true
  const ambientTreeLeafMeshes: THREE.InstancedMesh[] = []
  const addBuckets = (buckets: THREE.Matrix4[][], prefix: string, ambient: boolean) => {
    buckets.forEach((matrices, index) => {
      if (!matrices.length) return
      const leaves = new THREE.InstancedMesh(geometry, build.leafMaterials[index], matrices.length)
      leaves.name = `${prefix}-${index}`
      matrices.forEach((matrix, matrixIndex) => {
        leaves.setMatrixAt(matrixIndex, matrix)
        leaves.setColorAt(matrixIndex, tintPalette[(matrixIndex + index * 3) % tintPalette.length])
      })
      leaves.instanceMatrix.needsUpdate = true
      if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true
      cardMeshes += 1
      cards += matrices.length
      instanceTinted ||= !!leaves.instanceColor
      alphaToCoverage &&= build.leafMaterials[index].alphaToCoverage
      leaves.castShadow = false
      leaves.receiveShadow = false
      leaves.frustumCulled = false
      leaves.computeBoundingSphere()
      if (ambient) ambientTreeLeafMeshes.push(leaves)
      root.add(leaves)
    })
  }
  addBuckets(build.ambientLeafBuckets, 'ambient-tree-leaf-cards', true)
  addBuckets(build.leafBuckets, 'leaf-cards', false)
  return { cardMeshes, cards, instanceTinted, alphaToCoverage, ambientTreeLeafMeshes }
}

function addLeafBurst(center: THREE.Vector3, radius: number, leafIndex: number, count: number, seed: number) {
  const build = activeBuild
  if (!build) return
  const bucket = build.leafBuckets[leafIndex % build.leafBuckets.length]
  for (let index = 0; index < count; index++) {
    const theta = pseudoRandom(seed + index * 3) * Math.PI * 2
    const radial = Math.sqrt(pseudoRandom(seed + index * 7 + 1)) * radius
    const vertical = (pseudoRandom(seed + index * 11 + 2) - 0.5) * radius
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      pseudoRandom(seed + index * 13 + 3) * Math.PI,
      pseudoRandom(seed + index * 17 + 4) * Math.PI,
      pseudoRandom(seed + index * 19 + 5) * Math.PI,
    ))
    const scale = 0.86 + pseudoRandom(seed + index * 23 + 6) * 0.72
    bucket.push(new THREE.Matrix4().compose(
      center.clone().add(V3(Math.cos(theta) * radial, vertical, Math.sin(theta) * radial)),
      quaternion,
      V3(scale, scale, scale),
    ))
  }
}

function makeBench(root: THREE.Group, x: number, z: number, rotationY = 0, hero = false, forcePlacement = false) {
  if (!forcePlacement && !placementClear(x, z, 1.0, 'bench')) return new THREE.Group()
  const wood = activeBuild?.woodMaterial ?? standardMaterial('#a47851', 0.95)
  const metal = activeBuild?.benchMetalMaterial ?? standardMaterial('#3f504b', 0.55, 0.15)
  const cushion = activeBuild?.benchCushionMaterial ?? standardMaterial('#708878', 0.94)
  const group = new THREE.Group()
  group.name = 'bench-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  if (hero) {
    group.userData.externalReplacement = 'bench'
    group.userData.keepDynamic = true
  }
  addBox(group, wood, 0, 0.4, 0, 1.72, 0.14, 0.5)
  for (let slat = 0; slat < 5; slat++) {
    addBox(group, wood, 0, 0.5, -0.19 + slat * 0.095, 1.52, 0.065, 0.075)
  }
  addBox(group, wood, 0, 0.36, 0.22, 1.65, 0.13, 0.085)
  for (const sx of [-0.58, 0.58]) {
    for (const sz of [-0.17, 0.17]) {
      addBox(group, metal, sx, 0.21, sz, 0.075, 0.42, 0.075)
      addBox(group, metal, sx * 1.35, 0.2, sz, 0.07, 0.4, 0.07)
    }
  }
  addBox(group, metal, 0, 0.16, 0, 1.3, 0.055, 0.055)
  for (const sx of [-0.74, 0.74]) {
    addBox(group, metal, sx, 0.53, -0.03, 0.09, 0.18, 0.5)
    addBox(group, metal, sx, 0.65, -0.04, 0.12, 0.075, 0.56)
    addBox(group, metal, sx, 0.67, 0.22, 0.075, 0.18, 0.07)
    addBox(group, metal, sx, 0.82, -0.23, 0.075, 0.7, 0.075)
  }
  for (const [y, width] of [[0.73, 1.45], [0.88, 1.42], [1.02, 1.3]] as const) {
    const rail = addMesh(group, new THREE.BoxGeometry(width, 0.085, 0.07), wood, V3(0, y, -0.24))
    rail.rotation.x = -0.08
  }
  addBox(group, cushion, 0, 0.555, 0.035, 1.38, 0.055, 0.37)
  for (const sx of [-0.8, 0.8]) {
    addMesh(group, new THREE.SphereGeometry(0.035, 10, 8), metal, V3(sx, 0.57, 0.23))
  }
  // Replacement benches stay together for the asynchronous asset swap.
  if (hero) mergeStaticChildren(group)
  root.add(group)
  registerLinearCollider(x, z, 1.72, 0.72, rotationY, 'bench', 1.1)
  activeBuild?.seats.push({
    id: `bench-seat-${activeBuild.seats.length}`,
    label: hero ? 'Painted bench' : 'Garden bench',
    position: { x, y: 0.42, z },
    rotation: rotationY,
  })
  return group
}

function makeHeroTreeFallback(root: THREE.Group, x: number, z: number, rotationY = 0, targetHeight = 6.4, trunkRadius = 0.55) {
  if (!placementClear(x, z, trunkRadius * 1.7, 'tree')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'hero-tree-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'heroTree'
  group.userData.keepDynamic = true
  group.userData.targetHeight = targetHeight
  addCylinder(group, build.barkMaterial, 0, targetHeight * 0.3, 0, trunkRadius * 0.68, trunkRadius, targetHeight * 0.6, 18)
  for (const [ox, oy, oz, scale] of [
    [0, targetHeight * 0.68, 0, 1.45],
    [-1.2, targetHeight * 0.61, 0.3, 1.05],
    [1.15, targetHeight * 0.63, -0.25, 1.12],
    [-0.35, targetHeight * 0.78, 0.9, 0.96],
    [0.45, targetHeight * 0.74, -0.85, 1],
  ] as const) {
    const core = addMesh(group, organicCanopyGeometry(scale, 1600 + ox * 31 + oz * 17), build.leafCoreMaterials[0], V3(ox, oy, oz), V3(1.2, 0.74, 1.08))
    core.castShadow = true
  }
  root.add(group)
  registerCollider(x, z, trunkRadius, 'tree', Math.max(3.8, trunkRadius * 4.2), targetHeight)
  return group
}

function makeFernFallback(root: THREE.Group, x: number, z: number, rotationY = 0) {
  if (!placementClear(x, z, 0.28, 'structure')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'ground-fern-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'groundFern'
  group.userData.keepDynamic = true
  group.userData.targetHeight = 0.52
  const material = build.grassDarkMaterial
  for (let index = 0; index < 6; index++) {
    const angle = index * Math.PI * 2 / 6 + 0.2
    const frond = addMesh(
      group,
      new THREE.PlaneGeometry(0.46 + (index % 2) * 0.12, 0.13),
      material,
      V3(Math.cos(angle) * 0.12, 0.18 + (index % 3) * 0.045, Math.sin(angle) * 0.12),
      undefined,
      new THREE.Euler(0, -angle, 0.42 + (index % 3) * 0.08),
    )
    frond.castShadow = false
  }
  root.add(group)
  return group
}

function makeShrubFallback(root: THREE.Group, x: number, z: number, rotationY = 0, targetHeight = 1.15) {
  if (!placementClear(x, z, 0.72, 'structure')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'hero-shrub-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'heroShrub'
  group.userData.keepDynamic = true
  group.userData.targetHeight = targetHeight
  for (const [lx, ly, lz, scale] of [
    [0, targetHeight * 0.45, 0, 0.58],
    [-0.34, targetHeight * 0.36, 0.08, 0.42],
    [0.32, targetHeight * 0.38, -0.08, 0.45],
    [0.05, targetHeight * 0.62, 0.12, 0.36],
  ] as const) {
    const crown = addMesh(
      group,
      new THREE.IcosahedronGeometry(scale, 2),
      build.leafCoreMaterials[1],
      V3(lx, ly, lz),
      V3(1.08, 0.8, 1),
    )
    crown.castShadow = true
    crown.receiveShadow = true
  }
  for (let index = 0; index < 7; index++) {
    const angle = index * Math.PI * 2 / 7 + 0.3
    const blossom = addMesh(
      group,
      new THREE.SphereGeometry(0.045 + (index % 3) * 0.008, 8, 6),
      index % 2 ? build.leafMaterials[1] : activeBuild?.woodMaterial ?? build.leafMaterials[0],
      V3(Math.cos(angle) * 0.38, targetHeight * (0.48 + (index % 4) * 0.07), Math.sin(angle) * 0.3),
    )
    blossom.castShadow = false
  }
  root.add(group)
  registerCollider(x, z, 0.58, 'structure', 0.85, targetHeight)
  return group
}

function makeGrassPatchFallback(root: THREE.Group, x: number, z: number, rotationY = 0, targetHeight = 0.52) {
  if (!placementClear(x, z, 0.34, 'structure')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'ground-grass-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'groundGrass'
  group.userData.keepDynamic = true
  group.userData.targetHeight = targetHeight
  for (let index = 0; index < 9; index++) {
    const angle = index * 2.39996
    const radius = 0.08 + (index % 4) * 0.055
    const blade = addMesh(
      group,
      new THREE.PlaneGeometry(0.18 + (index % 3) * 0.035, targetHeight * (0.72 + (index % 4) * 0.07)),
      build.grassDarkMaterial,
      V3(Math.cos(angle) * radius, targetHeight * 0.38, Math.sin(angle) * radius),
      undefined,
      new THREE.Euler(0.06, -angle + Math.PI / 2, (index % 2 ? -1 : 1) * 0.14),
    )
    blade.castShadow = false
  }
  root.add(group)
  return group
}

function makeMossRockFallback(root: THREE.Group, x: number, z: number, radius = 0.58, rotationY = 0) {
  if (!placementClear(x, z, radius, 'rock')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'moss-rock-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'mossRock'
  group.userData.keepDynamic = true
  group.userData.targetDiameter = radius * 2.25
  const stone = addMesh(
    group,
    new THREE.DodecahedronGeometry(radius, 1),
    build.stoneMaterial,
    V3(0, radius * 0.72, 0),
    V3(1.15, 0.72, 0.95),
  )
  stone.castShadow = true
  stone.receiveShadow = true
  const moss = addMesh(
    group,
    new THREE.SphereGeometry(radius * 0.7, 18, 10),
    build.grassDarkMaterial,
    V3(-radius * 0.08, radius * 1.08, 0),
    V3(1.05, 0.18, 0.82),
  )
  moss.castShadow = true
  moss.receiveShadow = true
  root.add(group)
  registerCollider(x, z, radius * 0.9, 'rock', radius, radius * 1.3)
  return group
}

function addStorybookGroundDetails(root: THREE.Group) {
  for (const [x, z, rotation, height] of [
    [-58.5, 8.5, 0.4, 1.3],
    [-24.5, 18.5, 1.1, 1.05],
    [24.5, 17.5, 2.2, 1.2],
    [42.5, 33.5, 0.8, 1.1],
    [7.5, 53.5, 1.6, 1.25],
    [60.5, 8.5, 2.8, 1.05],
    [-63.5, 35.5, 0.2, 1.2],
    [-62.5, -27.5, 1.9, 1.3],
    [-18.5, 37.5, 0.9, 1.18],
    [28.5, 37.5, 2.4, 1.12],
    [52.5, 61.5, 1.7, 1.24],
    [-44.5, -48.5, 0.5, 1.16],
  ] as const) makeShrubFallback(root, x, z, rotation, height)

  for (const [x, z, rotation, height] of [
    [-23.5, 21.5, 0.2, 0.5],
    [5.5, 52.5, 1.2, 0.46],
    [-54.5, 8.5, 2.1, 0.56],
    [-64.5, 33.5, 0.7, 0.5],
    [2.5, -2.5, 1.8, 0.44],
    [-66.5, 62.5, 2.6, 0.58],
    [27.5, -54.5, 0.5, 0.48],
    [55.5, -28.5, 1.4, 0.46],
    [-16.5, 16.5, 0.9, 0.52],
    [24.5, 20.5, 1.8, 0.48],
    [44.5, 47.5, 2.5, 0.54],
    [-38.5, -43.5, 0.7, 0.5],
    [62.5, 12.5, 1.1, 0.46],
    [-8.5, 66.5, 2.8, 0.55],
  ] as const) makeGrassPatchFallback(root, x, z, rotation, height)

  for (const [x, z, radius, rotation] of [
    [7.5, -38.5, 0.66, 0.4],
    [29.5, -54.5, 0.52, 1.1],
    [-16.5, -15.5, 0.48, 2.2],
    [36.5, 60.5, 0.6, 0.8],
    [-70.5, 65.5, 0.58, 1.5],
    [65.5, -60.5, 0.5, 2.8],
    [14.5, 45.5, 0.54, 0.6],
    [-47.5, -45.5, 0.5, 1.9],
    [56.5, 48.5, 0.56, 2.4],
  ] as const) makeMossRockFallback(root, x, z, radius, rotation)

  for (const [x, z, rotation] of [
    [-20.5, 14.5, 0.5],
    [4.5, -16.5, 1.8],
    [43.5, 30.5, 2.6],
    [57.5, -34.5, 1.1],
    [-61.5, 59.5, 2.2],
  ] as const) makeFernFallback(root, x, z, rotation)
}

function makeSeatingSetFallback(root: THREE.Group, x: number, z: number, rotationY = 0) {
  if (!placementClear(x, z, 1.55, 'structure')) return null
  const build = activeBuild
  if (!build) return null
  const group = new THREE.Group()
  group.name = 'seating-set-fallback'
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  group.userData.externalReplacement = 'seatingSet'
  group.userData.keepDynamic = true
  group.userData.targetHeight = 1.05
  addBox(group, build.woodMaterial, 0, 0.72, 0, 1.8, 0.12, 0.82)
  for (const [lx, lz] of [[-0.72, -0.27], [0.72, -0.27], [-0.72, 0.27], [0.72, 0.27]] as const) {
    addBox(group, build.benchMetalMaterial, lx, 0.35, lz, 0.08, 0.7, 0.08)
  }
  for (const lx of [-1.22, 1.22]) {
    addBox(group, build.woodMaterial, lx, 0.46, 0, 0.68, 0.1, 0.58)
    addBox(group, build.woodMaterial, lx + Math.sign(lx) * 0.3, 0.78, 0, 0.08, 0.7, 0.58)
  }
  root.add(group)
  registerCollider(x, z, 1.15, 'structure', 1.35, 1.05)
  const cosine = Math.cos(rotationY)
  const sine = Math.sin(rotationY)
  for (const [index, localX] of [-0.82, 0.82].entries()) {
    activeBuild?.seats.push({
      id: `outdoor-chair-${activeBuild.seats.length}`,
      label: 'Outdoor chair',
      position: { x: x + cosine * localX, y: 0.46, z: z - sine * localX },
      rotation: rotationY + (index === 0 ? Math.PI / 2 : -Math.PI / 2),
    })
  }
  return group
}

function makeRaisedPlanter(root: THREE.Group, x: number, z: number, radius = 1.35) {
  if (!placementClear(x, z, radius + 0.15, 'structure')) return
  const stone = activeBuild?.stoneMaterial ?? standardMaterial('#b7b3a5', 0.94)
  const grass = activeBuild?.grassDarkMaterial ?? standardMaterial('#8ba56e', 1)
  addCylinder(root, stone, x, 0.13, z, radius, radius * 0.94, 0.26, 28)
  addCylinder(root, grass, x, 0.28, z, radius * 0.86, radius * 0.82, 0.1, 28)
  const mound = addMesh(
    root,
    new THREE.SphereGeometry(radius * 0.88, 28, 16),
    grass,
    V3(x, 0.29, z),
    V3(1, 0.3, 1),
  )
  mound.castShadow = true
  mound.receiveShadow = true
  for (let index = 0; index < 6; index++) {
    const angle = index * Math.PI * 2 / 6 + pseudoRandom(index + x * 7 + z * 11) * 0.35
    const distance = radius * (0.48 + pseudoRandom(index + x * 13 + z * 17) * 0.3)
    const pebble = addMesh(
      root,
      new THREE.DodecahedronGeometry(0.1 + pseudoRandom(index + 211) * 0.08, 0),
      stone,
      V3(x + Math.cos(angle) * distance, 0.34, z + Math.sin(angle) * distance),
    )
    pebble.scale.set(1.2, 0.65, 0.9)
  }
  registerCollider(x, z, radius + 0.08, 'structure', radius + 0.25, 0.72)
}

function makeMeadowMound(root: THREE.Group, x: number, z: number, radius = 2.1, height = 0.5) {
  if (!placementClear(x, z, radius * 0.72, 'structure')) return
  const grass = activeBuild?.grassMaterial ?? standardMaterial('#8ea875', 1)
  const darkGrass = activeBuild?.grassDarkMaterial ?? standardMaterial('#748f60', 1)
  for (let index = 0; index < 3; index++) {
    const angle = index * Math.PI * 2 / 3 + pseudoRandom(index + x * 3 + z * 5) * 0.3
    const offset = radius * (index === 0 ? 0 : 0.28)
    const mound = addMesh(
      root,
      new THREE.SphereGeometry(radius * (index === 0 ? 1 : 0.7), 28, 16),
      index === 1 ? darkGrass : grass,
      V3(x + Math.cos(angle) * offset, height * (index === 0 ? 0.34 : 0.23), z + Math.sin(angle) * offset),
      V3(1, height / radius * (index === 0 ? 0.72 : 0.58), 1),
    )
    mound.castShadow = true
    mound.receiveShadow = true
  }
  registerCollider(x, z, radius * 0.76, 'structure', radius * 0.92, height + 0.25)
}

function makeLamp(root: THREE.Group, x: number, z: number) {
  if (!placementClear(x, z, 0.16, 'lamp')) return new THREE.PointLight('#ffd98f', 0, 0, 2)
  const metal = standardMaterial('#344b47', 0.5, 0.2)
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  const hero = Math.hypot(x, z) < 12
  if (hero) {
    group.name = 'lamp-hero-fallback'
    group.userData.externalReplacement = 'heroLamp'
    group.userData.keepDynamic = true
  }
  root.add(group)
  addCylinder(group, metal, 0, 1.15, 0, 0.045, 0.07, 2.3, 10)
  const cap = addMesh(
    group,
    new THREE.ConeGeometry(0.24, 0.28, 18, 1, true),
    standardMaterial('#d9b77b', 0.55, 0.12),
    V3(0, 2.3, 0),
  )
  cap.castShadow = true
  const globe = addMesh(
    group,
    new THREE.SphereGeometry(0.16, 18, 12),
    new THREE.MeshStandardMaterial({ color: '#fff1bf', emissive: '#ffca6b', emissiveIntensity: 0.4, roughness: 0.3 }),
    V3(0, 2.13, 0),
  )
  globe.castShadow = false
  const light = new THREE.PointLight('#ffd98f', 0.65, 7, 2)
  light.position.set(0, 2.12, 0)
  group.add(light)
  registerCollider(x, z, 0.16, 'lamp', 0.22, 2.7)
  return light
}

function makeRock(
  root: THREE.Group,
  x: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  rotationY = 0,
  seed = 0,
  hero = false,
  collides = true,
) {
  if (!placementClear(x, z, Math.max(scaleX, scaleZ) * 0.76, 'rock')) return null
  const geometry = new THREE.DodecahedronGeometry(1, 1)
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    const variation = 0.82 + vertexNoise(seed, x, y, z) * 0.34
    positions.setXYZ(index, x * variation, y * (0.88 + variation * 0.12), z * variation)
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
  const rock = addMesh(
    root,
    geometry,
    activeBuild?.stoneMaterial ?? standardMaterial('#a8a79b', 0.95),
    V3(x, 0.025 + scaleY * 0.92, z),
    V3(scaleX, scaleY, scaleZ),
    new THREE.Euler(pseudoRandom(seed + 3) * 0.18, rotationY, pseudoRandom(seed + 11) * 0.18),
  )
  rock.castShadow = true
  rock.receiveShadow = true
  if (hero) {
    rock.name = 'rock-hero-fallback'
    rock.userData.externalReplacement = 'heroRock'
    rock.userData.keepDynamic = true
    rock.userData.targetDiameter = Math.max(scaleX, scaleZ) * 2.35
  }
  if (collides && Math.max(scaleX, scaleZ) > 0.28) registerCollider(x, z, Math.max(scaleX, scaleZ) * 0.76, 'rock', Math.max(scaleX, scaleZ) * 0.9, scaleY * 2.15)
  return rock
}

export interface WorldInteractiveProps {
  springDoorPivot: THREE.Group | null
  jacarandaTramDoors: THREE.Group[]
  autumnLanternGlow: THREE.MeshStandardMaterial | null
  autumnLanternLights: THREE.PointLight[]
  winterShojiDoors: THREE.Group[]
  winterGlowMaterial: THREE.MeshStandardMaterial | null
  sakuraShojiDoors: THREE.Group[]
  sakuraGlowMaterial: THREE.MeshStandardMaterial | null
}

export interface WorldZoneChunk {
  zoneId: InteractiveZoneId
  group: THREE.Group
  staticShell: THREE.Group
  center: [number, number]
}

export interface WorldEnvironment {
  root: THREE.Group
  zoneChunks: Record<InteractiveZoneId, WorldZoneChunk>
  surfaceTextures: {
    wood: THREE.Texture
    stone: THREE.Texture
    path: THREE.Texture
    bark: THREE.Texture
    grass: THREE.Texture
  }
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  rim: THREE.DirectionalLight
  lightning: THREE.DirectionalLight
  water: THREE.Mesh
  waterBump: THREE.Texture
  shoreFoam: THREE.Mesh[]
  waterRipples: THREE.Mesh[]
  waterfallMaterial: THREE.ShaderMaterial
  waterfallMist: THREE.Points
  rain: THREE.Points
  rainSplashes: THREE.Points
  fireflies: THREE.Points
  lampLights: THREE.PointLight[]
  poiRings: Map<string, THREE.Mesh>
  ball: THREE.Mesh
  skyMaterial: THREE.ShaderMaterial
  clouds: THREE.Group[]
  butterflies: THREE.Group[]
  signs: THREE.Sprite[]
  ambientResidents: number
  springStudio: SpringStudioAudit
  autumnMaple: AutumnMapleAudit
  winterHotSpring: WinterHotSpringAudit
  winterWater: THREE.MeshStandardMaterial
  winterSteam: THREE.Points
  winterSnow: THREE.Points
  sakuraWaterside: SakuraWatersideAudit
  sakuraWater: THREE.MeshStandardMaterial
  sakuraPetals: THREE.Points
  colliders: WorldCollider[]
  surfaces: WalkableSurface[]
  seats: SeatInfo[]
  treeAudits: TreeAudit[]
  ambientTreeAnchors: AmbientTreeAnchor[]
  ambientTreeFallbackRoot: THREE.Group
  ambientTreeLeafMeshes: THREE.InstancedMesh[]
  foundationAudits: FoundationAudit[]
  architectureDetails: ArchitectureDetailAudit
  foliage: {
    cardMeshes: number
    cards: number
    instanceTinted: boolean
    alphaToCoverage: boolean
  }
  bakedGroundAo: THREE.Mesh
  textureResolution: number
  shadowMapSize: number
  windUniforms: WindUniforms[]
  interactiveProps: WorldInteractiveProps
}

interface SpringStudioAudit {
  levels: number
  easels: number
  domeRibs: number
  flowerInstances: number
  groundPetals: number
}

interface AutumnMapleAudit {
  pavilions: number
  pavilionTiers: number
  mapleTrees: number
  groundLeaves: number
  lanterns: number
  lakeColliders: number
}

interface WinterHotSpringAudit {
  springs: number
  lanterns: number
  steamParticles: number
  snowParticles: number
  snowDrifts: number
  plumTrees: number
  snowPines: number
}

interface SakuraWatersideAudit {
  house: number
  sakuraTrees: number
  blossomInstances: number
  groundPetals: number
  fallingPetals: number
  streamColliders: number
  lanterns: number
}

function materialBatchKey(material: THREE.Material) {
  const standard = material as THREE.MeshStandardMaterial
  const physical = material as THREE.MeshPhysicalMaterial
  return [
    material.type,
    standard.color?.getHexString() ?? '',
    standard.roughness ?? '',
    standard.metalness ?? '',
    standard.emissive?.getHexString() ?? '',
    standard.emissiveIntensity ?? '',
    physical.clearcoat ?? '',
    material.opacity,
    material.transparent ? 1 : 0,
    material.depthWrite ? 1 : 0,
    material.side,
    standard.map?.uuid ?? '',
    standard.alphaMap?.uuid ?? '',
    standard.normalMap?.uuid ?? '',
    standard.bumpMap?.uuid ?? '',
    standard.roughnessMap?.uuid ?? '',
    standard.metalnessMap?.uuid ?? '',
    standard.emissiveMap?.uuid ?? '',
  ].join('|')
}

function hasDynamicAncestor(object: THREE.Object3D) {
  let current: THREE.Object3D | null = object
  while (current) {
    if (current.userData.keepDynamic) return true
    current = current.parent
  }
  return false
}

function hasDynamicOrExternalAncestor(object: THREE.Object3D) {
  let current: THREE.Object3D | null = object
  while (current) {
    if (current.userData.keepDynamic || current.userData.externalReplacement) return true
    current = current.parent
  }
  return false
}

function packZoneChunk(
  zoneId: InteractiveZoneId,
  zoneGroup: THREE.Group,
  center: [number, number],
  skipMerge = false,
  dynamicMaterials?: Set<THREE.Material>,
): WorldZoneChunk {
  zoneGroup.name = `zone-chunk-${zoneId}`
  zoneGroup.updateMatrixWorld(true)
  const staticShell = new THREE.Group()
  staticShell.name = `zone-static-shell-${zoneId}`
  const staticMeshes: THREE.Mesh[] = []
  zoneGroup.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return
    if (Array.isArray(object.material) || object.material.transparent || object.material.opacity < 1) return
    if (object.material.userData.waterDepthLayer) return
    if (dynamicMaterials?.has(object.material)) {
      object.userData.keepDynamic = true
      return
    }
    if (hasDynamicOrExternalAncestor(object)) return
    staticMeshes.push(object)
  })
  for (const mesh of staticMeshes) staticShell.attach(mesh)
  if (!skipMerge) {
    simplifyStaticEnvironmentMaterials(zoneGroup)
    simplifyStaticEnvironmentMaterials(staticShell)
    mergeStaticWorldGeometry(staticShell)
  }
  zoneGroup.add(staticShell)
  zoneGroup.userData.keepDynamic = true
  return { zoneId, group: zoneGroup, staticShell, center }
}

function simplifyStaticEnvironmentMaterials(root: THREE.Group) {
  const replacements = new Map<THREE.Material, THREE.Material>()
  const simplify = (material: THREE.Material) => {
    const existing = replacements.get(material)
    if (existing) return existing
    const source = material as THREE.MeshStandardMaterial
    const mustKeepPbr = !source.isMeshStandardMaterial || source.userData.preservePbr
    if (mustKeepPbr) return material
    const simplified = new THREE.MeshLambertMaterial({
      color: source.color.clone(),
      map: source.map,
      alphaMap: source.alphaMap,
      lightMap: source.lightMap,
      aoMap: source.aoMap,
      emissive: source.emissive.clone(),
      emissiveIntensity: source.emissiveIntensity,
      emissiveMap: source.emissiveMap,
      bumpMap: source.bumpMap,
      bumpScale: source.bumpScale,
      normalMap: source.normalMap,
      normalMapType: source.normalMapType,
      normalScale: source.normalScale.clone(),
      displacementMap: source.displacementMap,
      displacementScale: source.displacementScale,
      displacementBias: source.displacementBias,
      transparent: source.transparent,
      opacity: source.opacity,
      alphaTest: source.alphaTest,
      alphaToCoverage: source.alphaToCoverage,
      alphaHash: source.alphaHash,
      side: source.side,
      blending: source.blending,
      depthTest: source.depthTest,
      depthWrite: source.depthWrite,
      vertexColors: source.vertexColors,
      flatShading: source.flatShading,
      wireframe: source.wireframe,
      toneMapped: source.toneMapped,
      fog: source.fog,
    })
    simplified.name = source.name
    if (source.userData.surfaceSlot) simplified.userData.surfaceSlot = source.userData.surfaceSlot
    if (source.userData.surfaceDetail) simplified.userData.surfaceDetail = source.userData.surfaceDetail
    replacements.set(material, simplified)
    return simplified
  }
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(simplify)
      : simplify(mesh.material)
  })
}

function makeBakedGroundAo(root: THREE.Group, colliders: WorldCollider[]) {
  const size = 1024
  const worldSize = WORLD_BOUNDS * 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')!
  context.clearRect(0, 0, size, size)
  const pixel = (value: number) => (value + WORLD_BOUNDS) / worldSize * size
  const ellipse = (x: number, z: number, radiusX: number, radiusZ: number, alpha: number) => {
    const px = pixel(x)
    const py = pixel(z)
    const rx = Math.max(1.5, radiusX / worldSize * size)
    const ry = Math.max(1.2, radiusZ / worldSize * size)
    context.save()
    context.translate(px, py)
    context.scale(rx, ry)
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, `rgba(28, 37, 27, ${alpha})`)
    gradient.addColorStop(0.52, `rgba(35, 45, 31, ${alpha * 0.68})`)
    gradient.addColorStop(0.82, `rgba(48, 58, 42, ${alpha * 0.22})`)
    gradient.addColorStop(1, 'rgba(48, 58, 42, 0)')
    context.fillStyle = gradient
    context.beginPath()
    context.arc(0, 0, 1, 0, Math.PI * 2)
    context.fill()
    context.restore()
  }
  for (const collider of colliders) {
    if (collider.kind === 'water') continue
    const height = collider.height ?? 1
    const offsetX = -height * 0.11
    const offsetZ = height * 0.075
    if (collider.kind === 'tree') {
      ellipse(collider.x + offsetX, collider.z + offsetZ, collider.radius * 2.4, collider.radius * 1.55, 0.17)
      ellipse(collider.x, collider.z, collider.radius * 1.35, collider.radius * 1.05, 0.29)
    } else if (collider.kind === 'rock') {
      ellipse(collider.x + offsetX * 0.45, collider.z + offsetZ * 0.45, collider.radius * 1.35, collider.radius * 0.9, 0.2)
    } else if (collider.kind === 'bench' || collider.kind === 'structure') {
      ellipse(collider.x + offsetX * 0.4, collider.z + offsetZ * 0.4, collider.radius * 1.18, collider.radius * 0.78, 0.19)
    } else if (collider.kind === 'lamp') {
      ellipse(collider.x, collider.z, collider.radius * 2.2, collider.radius * 1.8, 0.12)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'baked-ground-contact-ao-1k'
  texture.colorSpace = THREE.NoColorSpace
  texture.anisotropy = 4
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), material)
  mesh.name = 'baked-ground-contact-ao'
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.0035
  mesh.renderOrder = 1
  mesh.castShadow = false
  mesh.receiveShadow = false
  root.add(mesh)
  return mesh
}

function mergeStaticWorldGeometry(root: THREE.Group) {
  root.updateMatrixWorld(true)
  const packedMaterials = new Map<string, THREE.Material>()
  const packedMaterial = (kind: 'basic' | 'lambert', side: THREE.Side, fog: boolean, toneMapped: boolean, depthTest: boolean, depthWrite: boolean) => {
    const key = `${kind}|${side}|${fog}|${toneMapped}|${depthTest}|${depthWrite}`
    const existing = packedMaterials.get(key)
    if (existing) return existing
    const material = kind === 'basic'
      ? new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, side, fog, toneMapped, depthTest, depthWrite })
      : new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side, fog, toneMapped, depthTest, depthWrite })
    material.name = `packed-${key}`
    packedMaterials.set(key, material)
    return material
  }
  const colorPack = (object: THREE.Mesh) => {
    const material = object.material as THREE.MeshBasicMaterial | THREE.MeshLambertMaterial
    const supported = material instanceof THREE.MeshBasicMaterial || material instanceof THREE.MeshLambertMaterial
    const surfaceMaps = material instanceof THREE.MeshLambertMaterial
      ? material.normalMap || material.bumpMap || material.displacementMap || material.aoMap || material.lightMap || material.emissiveMap
      : null
    if (!supported || material.vertexColors || material.map || material.alphaMap || surfaceMaps ||
      material.transparent || material.opacity < 1 || material.alphaTest > 0 || material.wireframe || material.blending !== THREE.NormalBlending ||
      material.polygonOffset || material.depthWrite !== true || material.depthTest !== true) return null
    if (material instanceof THREE.MeshLambertMaterial && material.emissive.getHex() !== 0) return null
    const lambert = material instanceof THREE.MeshLambertMaterial
    const sourceColor = material.color
    const geometry = object.geometry.clone()
    const position = geometry.getAttribute('position')
    if (!position) return geometry
    const colors = new Float32Array(position.count * 3)
    for (let index = 0; index < position.count; index++) {
      colors[index * 3] = sourceColor.r
      colors[index * 3 + 1] = sourceColor.g
      colors[index * 3 + 2] = sourceColor.b
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return {
      geometry,
      material: packedMaterial(lambert ? 'lambert' : 'basic', material.side, material.fog, material.toneMapped, material.depthTest, material.depthWrite),
    }
  }
  const batches = new Map<string, {
    material: THREE.Material
    geometries: THREE.BufferGeometry[]
    meshes: THREE.Mesh[]
    castShadow: boolean
    receiveShadow: boolean
  }>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return
    if (Array.isArray(object.material) || object.material.transparent || object.material.opacity < 1) return
    if (hasDynamicAncestor(object)) return
    const packed = colorPack(object)
    const geometry = packed && 'geometry' in packed ? packed.geometry : object.geometry.clone()
    if (geometry !== object.geometry) geometry.applyMatrix4(object.matrixWorld)
    const material = packed && 'material' in packed ? packed.material : object.material
    const attributes = Object.keys(geometry.attributes)
      .sort()
      .map(name => `${name}:${geometry.getAttribute(name).itemSize}`)
      .join(',')
    const key = [
      materialBatchKey(material),
      geometry.index ? 'indexed' : 'plain',
      attributes,
      object.castShadow ? 1 : 0,
      object.receiveShadow ? 1 : 0,
    ].join('::')
    let batch = batches.get(key)
    if (!batch) {
      batch = {
        material,
        geometries: [],
        meshes: [],
        castShadow: object.castShadow,
        receiveShadow: object.receiveShadow,
      }
      batches.set(key, batch)
    }
    batch.geometries.push(geometry)
    batch.meshes.push(object)
  })

  // Partition only the most expensive batches. Splitting small props as well
  // costs more draw calls without removing much work outside the frustum.
  for (const [key, batch] of Array.from(batches)) {
    const vertices = batch.geometries.reduce((sum, geo) => sum + geo.getAttribute('position').count, 0)
    if (vertices < 100_000 || batch.meshes.length < 2) continue
    batches.delete(key)
    batch.meshes.forEach((mesh, index) => {
      const position = mesh.matrixWorld.elements
      const cell = `${key}::${Math.floor(position[12] / 48)},${Math.floor(position[14] / 48)}`
      let part = batches.get(cell)
      if (!part) {
        part = { ...batch, meshes: [], geometries: [] }
        batches.set(cell, part)
      }
      part.meshes.push(mesh)
      part.geometries.push(batch.geometries[index])
    })
  }
  for (const batch of batches.values()) {
    if (batch.meshes.length < 2) {
      batch.geometries.forEach(geometry => geometry.dispose())
      continue
    }
    const merged = mergeGeometries(batch.geometries, false)
    batch.geometries.forEach(geometry => geometry.dispose())
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, batch.material)
    mesh.name = `static-batch-${batch.meshes.length}`
    mesh.castShadow = batch.castShadow
    mesh.receiveShadow = batch.receiveShadow
    root.add(mesh)
    batch.meshes.forEach(original => original.removeFromParent())
  }
}

function makeJacarandaTree(
  _root: THREE.Group,
  x: number,
  z: number,
  scale: number,
  canopyA: THREE.Material,
  canopyB: THREE.Material,
  dense = false,
  forcePlacement = false,
): boolean {
  if (!forcePlacement && !placementClear(x, z, 0.42 * scale, 'tree')) return false
  const build = activeBuild
  const treeRoot = build?.ambientTreeRoot ?? _root
  const bark = build?.barkMaterial ?? standardMaterial('#71533f', 1)
  const trunk = addCylinder(treeRoot, bark, x, 2.5 * scale, z, 0.2 * scale, 0.32 * scale, 5 * scale, 14)
  trunk.castShadow = true
  for (const [angle, reach] of [[0.2, 1.15], [1.3, 0.95], [2.4, 1.2], [3.7, 1.0], [5.1, 1.15]] as const) {
    const branch = addMesh(
      treeRoot,
      new THREE.CylinderGeometry(0.08 * scale, 0.16 * scale, reach * scale, 10),
      bark,
      V3(x + Math.cos(angle) * reach * 0.28 * scale, 3.5 * scale, z + Math.sin(angle) * reach * 0.28 * scale),
    )
    branch.rotation.z = Math.cos(angle) * 0.8
    branch.rotation.x = Math.sin(angle) * 0.65
    branch.castShadow = true
  }
  const clusters: Array<readonly [number, number, number, number]> = dense ? Array.from({ length: 23 }, (_, index) => {
    if (index === 0) return [0, 5.35, 0, 0.82] as const
    const ring = Math.floor((index - 1) / 7)
    const slot = (index - 1) % 7
    const angle = slot / 7 * Math.PI * 2 + ring * 0.35
    const distance = ring === 0 ? 0.68 : ring === 1 ? 1.16 : 1.55
    const size = (ring === 0 ? 0.8 : ring === 1 ? 0.68 : 0.55) * (0.9 + pseudoRandom(index + 3201) * 0.2)
    return [Math.cos(angle) * distance, 5.08 + ring * 0.26 + (slot % 2 ? 0.12 : -0.06), Math.sin(angle) * distance, size] as const
  }) : [
    [0, 5.1, 0, 1.75], [-1.15, 4.75, 0.2, 1.2], [1.2, 4.85, -0.1, 1.3],
    [-0.35, 4.9, 1.05, 1.15], [0.45, 5.25, -1.05, 1.2], [1.65, 5.1, 0.85, 0.88],
    [-1.55, 5.15, -0.75, 0.92],
  ]
  clusters.forEach(([dx, y, dz, size], index) => {
    const canopy = addMesh(
      treeRoot,
      new THREE.IcosahedronGeometry(size * scale, 1),
      index % 2 ? canopyA : canopyB,
      V3(x + dx * scale, y * scale, z + dz * scale),
      V3(1.15, 0.72, 1.05),
    )
    canopy.castShadow = index < (dense ? 5 : 3)
  })
  registerCollider(x, z, 0.34 * scale, 'tree', 2.2 * scale, 5.5 * scale)
  if (build) {
    const colorA = (canopyA as THREE.MeshStandardMaterial).color
    const colorB = (canopyB as THREE.MeshStandardMaterial).color
    const season = colorA.b > colorA.r * 1.15
      ? 1
      : colorB.b < colorB.r * 0.55 ? 2 : colorB.r > colorB.g * 1.05 && colorB.b > colorB.g * 1.02 ? 3 : 0
    build.ambientTreeAnchors.push({
      x,
      z,
      height: 5.9 * scale,
      rotation: pseudoRandom(x * 1.91 + z * 3.07 + 811) * Math.PI * 2,
      phase: pseudoRandom(x * 2.17 + z * 4.31 + 827) * Math.PI * 2,
      tone: Math.abs(Math.round(x + z)) % 3,
      season,
    })
  }
  return true
}

function createSpringPaintingTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 0, 320)
  sky.addColorStop(0, '#dce9df')
  sky.addColorStop(0.5, '#f5dfd7')
  sky.addColorStop(1, '#d7b7a0')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 512, 320)
  ctx.fillStyle = '#f6cf9a'
  ctx.beginPath()
  ctx.arc(382, 82, 42, 0, Math.PI * 2)
  ctx.fill()
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = ['#8ca896', '#73917e', '#58786b', '#3e6056'][layer]
    ctx.beginPath()
    ctx.moveTo(0, 190 + layer * 24)
    for (let point = 0; point <= 8; point++) {
      const x = point * 64
      const y = 190 + layer * 24 - Math.sin(point * 1.43 + layer) * (32 - layer * 4)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(512, 320)
    ctx.lineTo(0, 320)
    ctx.closePath()
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255, 247, 232, .58)'
  ctx.lineWidth = 3
  for (let stroke = 0; stroke < 18; stroke++) {
    ctx.beginPath()
    ctx.moveTo(18 + stroke * 27, 118 + Math.sin(stroke) * 18)
    ctx.quadraticCurveTo(42 + stroke * 23, 84 + Math.cos(stroke * 1.7) * 22, 78 + stroke * 21, 112)
    ctx.stroke()
  }
  for (let flower = 0; flower < 42; flower++) {
    const x = 34 + pseudoRandom(flower + 301) * 444
    const y = 216 + pseudoRandom(flower + 401) * 72
    ctx.fillStyle = flower % 3 === 0 ? '#fff1ef' : flower % 3 === 1 ? '#e891a7' : '#f7c5d0'
    ctx.beginPath()
    ctx.arc(x, y, 2.5 + pseudoRandom(flower + 501) * 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'spring-studio-watercolor'
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

interface SpringStudioMaterials {
  path: THREE.Material
  stone: THREE.Material
  wood: THREE.Material
  water: THREE.Material
  shoreFoam: THREE.Material
  shoreFoamMeshes: THREE.Mesh[]
  waterRipples: THREE.Mesh[]
  lampLights: THREE.PointLight[]
  interactive?: WorldInteractiveProps
}

function makeSpringArtStudio(root: THREE.Group, materials: SpringStudioMaterials): SpringStudioAudit {
  const build = activeBuild
  if (!build) throw new Error('Spring Art Studio requires an active world build context')
  const siteX = -68.1
  const siteZ = 31.8
  const wall = facadeMaterial('#f2dfc6', 201, 0.9)
  wall.name = 'spring-studio-plaster-stone'
  const wallWarm = facadeMaterial('#e9c4b1', 203, 0.91)
  wallWarm.name = 'spring-studio-warm-plaster-stone'
  const trim = standardMaterial('#f7e8d7', 0.86)
  const roseTrim = standardMaterial('#c9808e', 0.78)
  const roof = build.stoneMaterial.clone()
  roof.name = 'spring-studio-slate-roof'
  roof.color.set('#7b918d')
  roof.roughness = 0.86
  roof.emissive.set('#162423')
  roof.emissiveIntensity = 0.16
  const roofTiles = roof.clone()
  roofTiles.name = 'spring-studio-raised-slate-tiles'
  roofTiles.color.set('#94aaa6')
  roofTiles.roughness = 0.76
  const brass = standardMaterial('#a97c4f', 0.5, 0.2)
  const porchGlow = new THREE.MeshStandardMaterial({
    color: '#ffe2b3',
    emissive: '#ffac5c',
    emissiveIntensity: 0.72,
    roughness: 0.34,
  })
  const glass = new THREE.MeshStandardMaterial({
    color: '#d9ebe5',
    emissive: '#8bb8b1',
    emissiveIntensity: 0.06,
    roughness: 0.18,
    metalness: 0.02,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const blossomA = standardMaterial('#eaa5b7', 0.9)
  const blossomB = standardMaterial('#f7cad4', 0.92)
  const groundPetalMaterial = standardMaterial('#f0b7c5', 0.94)
  const leaf = standardMaterial('#658464', 0.94)
  const painting = new THREE.MeshStandardMaterial({
    map: createSpringPaintingTexture(),
    roughness: 0.76,
    side: THREE.DoubleSide,
  })
  withSurfaceDetail(painting, 'fabric', [2, 2], 0.08, 207)

  addSmoothPathRibbon(root, materials.path, [[-38, 36], [-46, 36.1], [-53, 35], [-58.5, 32.5], [-61.2, 31.8]], 2.7)
  addOrganicPatch(root, materials.stone, -63.2, 0.04, 31.6, 3.55, 1.18, 0.82, 5.2)

  const studio = new THREE.Group()
  studio.name = 'spring-art-studio-building'
  studio.position.set(siteX, 0, siteZ)
  studio.rotation.y = Math.PI / 2
  root.add(studio)

  addBox(studio, materials.stone, -0.5, 0.1, -0.25, 6.2, 0.2, 4.1)
  addStoneFooting(studio, materials.stone, 6.05, 3.95, 0.18, 9201, 0.12)
  addBox(studio, wall, -1.55, 1.95, -0.3, 3.35, 3.7, 2.85)
  addBox(studio, wallWarm, -3.14, 1.85, -0.3, 0.18, 3.5, 2.7)
  for (const x of [-3.16, 0.05]) {
    for (const z of [-1.73, 1.17]) addBox(studio, materials.wood, x, 1.95, z, 0.1, 3.72, 0.1)
  }
  for (const y of [0.28, 3.7]) addBox(studio, materials.wood, -1.55, y, 1.17, 3.3, 0.09, 0.1)
  addBeamBetween(studio, materials.wood, V3(-3.16, 0.36, 1.18), V3(-2.47, 1.38, 1.18), 0.045, 6)
  addBeamBetween(studio, materials.wood, V3(0.05, 2.55, 1.18), V3(-0.68, 3.58, 1.18), 0.045, 6)
  for (const side of [-1, 1]) {
    const roofAssembly = new THREE.Group()
    roofAssembly.position.set(-1.55, 4.08, -0.3 + side * 0.72)
    roofAssembly.rotation.x = -side * 0.58
    studio.add(roofAssembly)
    const roofPanel = addMesh(roofAssembly, new THREE.BoxGeometry(3.75, 0.13, 1.95), roof, V3(0, 0, 0))
    roofPanel.castShadow = true
    addRoofShingleField(roofAssembly, roofTiles, 3.75, 1.95, 5, 10, side > 0 ? 9301 : 9401, 0.085)
  }
  addMesh(studio, new THREE.CylinderGeometry(0.1, 0.1, 3.8, 10), roseTrim, V3(-1.55, 4.55, -0.3), undefined, new THREE.Euler(0, 0, Math.PI / 2))
  addCylinder(studio, roof, -1.55, 4.63, -0.3, 0.075, 0.09, 3.9, 10).rotation.z = Math.PI / 2
  for (const z of [0.95, -1.28]) addBox(studio, trim, -1.55, 3.73, z, 3.92, 0.12, 0.16)
  addCylinder(studio, brass, -1.55, 3.66, 1.04, 0.045, 0.045, 3.92, 10).rotation.z = Math.PI / 2
  addCylinder(studio, brass, -3.46, 1.88, 1.04, 0.035, 0.042, 3.55, 10)
  addBox(studio, materials.stone, -1.55, 0.22, 1.15, 1.55, 0.18, 0.68)
  addBox(studio, materials.stone, -1.55, 0.11, 1.42, 1.25, 0.12, 0.5)
  addBox(studio, roseTrim, -1.55, 1.28, 1.145, 0.98, 2.28, 0.08)
  const springDoorPivot = new THREE.Group()
  springDoorPivot.name = 'spring-studio-door-pivot'
  springDoorPivot.userData.keepDynamic = true
  springDoorPivot.position.set(-1.98, 0, 1.19)
  studio.add(springDoorPivot)
  const doorGlass = addMesh(springDoorPivot, new THREE.PlaneGeometry(0.73, 1.87), glass, V3(0.43, 1.23, 0))
  doorGlass.castShadow = false
  doorGlass.receiveShadow = false
  addBox(springDoorPivot, materials.wood, 0.43, 1.23, 0.04, 0.06, 1.88, 0.05)
  for (const y of [0.55, 1.15, 1.75]) addBox(springDoorPivot, roseTrim, 0.43, y, 0.04, 0.8, 0.035, 0.035)
  for (const x of [0, 0.2, 0.66, 0.86]) addBox(springDoorPivot, roseTrim, x, 1.27, 0.04, 0.035, 1.95, 0.035)
  addCylinder(springDoorPivot, brass, 0.8, 1.18, 0.08, 0.035, 0.035, 0.1, 10).rotation.x = Math.PI / 2
  if (materials.interactive) materials.interactive.springDoorPivot = springDoorPivot
  addMesh(studio, new THREE.CircleGeometry(0.48, 22, 0, Math.PI), wallWarm, V3(-1.55, 2.55, 1.19))
  addBox(studio, trim, -1.55, 3.04, 1.18, 1.2, 0.12, 0.12)
  addBox(studio, materials.wood, -2.55, 2.17, 1.18, 1.05, 1.25, 0.07)
  addMesh(studio, new THREE.PlaneGeometry(0.88, 1.06), standardMaterial('#9ebbb2', 0.28, 0.04), V3(-2.55, 2.17, 1.23))
  addBox(studio, roseTrim, -2.55, 2.17, 1.26, 0.04, 1.1, 0.04)
  addBox(studio, roseTrim, -2.55, 2.17, 1.26, 0.94, 0.04, 0.04)
  for (const x of [-3.02, -2.08]) addBox(studio, roseTrim, x, 2.17, 1.24, 0.055, 1.14, 0.05)
  for (const shutterX of [-3.08, -2.02]) {
    addBox(studio, materials.wood, shutterX, 2.17, 1.28, 0.16, 1.18, 0.08)
    for (const y of [1.72, 1.87, 2.02, 2.17, 2.32, 2.47, 2.62]) {
      addBox(studio, roseTrim, shutterX, y, 1.33, 0.12, 0.025, 0.025)
    }
  }
  for (const x of [-2.86, -2.24]) {
    addBox(studio, materials.wood, x, 1.46, 1.28, 0.32, 0.22, 0.24)
    addMesh(studio, organicCanopyGeometry(0.15, 230 + Math.round((x + 3) * 10)), leaf, V3(x, 1.57, 1.31), V3(1.2, 0.55, 0.8)).castShadow = false
  }
  addWindowPlanter(studio, materials.wood, leaf, blossomA, -2.55, 1.34, 1.36, 1.0, 9501)
  for (const x of [-3.18, 0.02]) addCylinder(studio, roofTiles, x, 1.85, 1.12, 0.045, 0.055, 3.34, 8)
  addBox(studio, brass, -0.72, 2.33, 1.22, 0.34, 0.035, 0.035)
  addMesh(studio, new THREE.SphereGeometry(0.13, 12, 8), porchGlow, V3(-0.54, 2.21, 1.23), V3(0.78, 1.1, 0.78))
  addCylinder(studio, brass, -0.54, 2.35, 1.23, 0.035, 0.05, 0.16, 8)

  const towerX = 1.08
  const towerZ = -0.42
  addCylinder(studio, wallWarm, towerX, 1.62, towerZ, 1.04, 1.14, 3.24, 28)
  addCylinder(studio, materials.stone, towerX, 3.24, towerZ, 1.86, 1.77, 0.2, 36)
  addMesh(studio, new THREE.TorusGeometry(1.77, 0.045, 8, 44), roseTrim, V3(towerX, 3.37, towerZ), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  for (let post = 0; post < 18; post++) {
    const angle = post / 18 * Math.PI * 2
    addCylinder(studio, trim, towerX + Math.cos(angle) * 1.72, 3.65, towerZ + Math.sin(angle) * 1.72, 0.028, 0.038, 0.58, 7)
  }
  const rail = addMesh(studio, new THREE.TorusGeometry(1.72, 0.035, 7, 48), roseTrim, V3(towerX, 3.94, towerZ), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  rail.castShadow = true
  for (const angle of [0.18, 1.35, 2.55, 3.82, 5.16]) {
    addBox(studio, roseTrim, towerX + Math.cos(angle) * 1.58, 3.43, towerZ + Math.sin(angle) * 1.58, 0.34, 0.22, 0.3, -angle)
    addMesh(studio, organicCanopyGeometry(0.19, 260 + Math.round(angle * 10)), blossomA, V3(towerX + Math.cos(angle) * 1.58, 3.64, towerZ + Math.sin(angle) * 1.58), V3(1, 0.75, 1)).castShadow = false
  }

  for (let column = 0; column < 8; column++) {
    const angle = column / 8 * Math.PI * 2
    addCylinder(studio, trim, towerX + Math.cos(angle) * 1.43, 4.18, towerZ + Math.sin(angle) * 1.43, 0.055, 0.075, 1.85, 8)
  }
  const rotunda = addMesh(studio, new THREE.CylinderGeometry(1.48, 1.48, 1.85, 28, 1, true), glass, V3(towerX, 4.18, towerZ))
  rotunda.castShadow = false
  rotunda.receiveShadow = false
  addMesh(studio, new THREE.TorusGeometry(1.49, 0.045, 8, 44), roseTrim, V3(towerX, 5.11, towerZ), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  const dome = addMesh(studio, new THREE.SphereGeometry(1.49, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, V3(towerX, 5.12, towerZ))
  dome.castShadow = false
  dome.receiveShadow = false
  for (let rib = 0; rib < 8; rib++) {
    const angle = rib / 8 * Math.PI * 2
    const points = Array.from({ length: 9 }, (_, index) => {
      const phi = index / 8 * Math.PI / 2
      return V3(Math.cos(angle) * Math.cos(phi) * 1.52, Math.sin(phi) * 1.52, Math.sin(angle) * Math.cos(phi) * 1.52)
    })
    addMesh(studio, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.025, 6, false), roseTrim, V3(towerX, 5.12, towerZ))
  }
  addCylinder(studio, brass, towerX, 6.78, towerZ, 0.025, 0.035, 0.34, 8)
  addMesh(studio, new THREE.ConeGeometry(0.11, 0.28, 5), brass, V3(towerX, 7.0, towerZ), undefined, new THREE.Euler(0, 0.4, 0.18))

  for (let step = 0; step < 15; step++) {
    const angle = 1.05 + step * 0.25
    const radius = 2.05
    const stepHeight = 0.13 + step * 0.205
    addBox(
      studio,
      materials.stone,
      towerX + Math.cos(angle) * radius,
      stepHeight,
      towerZ + Math.sin(angle) * radius,
      0.78,
      0.13,
      0.43,
      -angle,
    )
  }
  const stairRailPoints = Array.from({ length: 18 }, (_, index) => {
    const angle = 1.05 + index / 17 * 3.75
    return V3(towerX + Math.cos(angle) * 2.32, 0.65 + index / 17 * 2.85, towerZ + Math.sin(angle) * 2.32)
  })
  addMesh(studio, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stairRailPoints), 28, 0.035, 7, false), brass, V3(0, 0, 0))

  const cottageCenter = { x: siteX - 0.3, z: siteZ + 1.55 }
  const towerCenter = { x: siteX + towerZ, z: siteZ - towerX }
  registerCollider(cottageCenter.x, cottageCenter.z, 2.35, 'structure', 2.5, 4.85)
  registerCollider(towerCenter.x, towerCenter.z, 2.45, 'structure', 2.7, 7.1)

  const pondX = -62.2
  const pondZ = 36.3
  addMesh(root, new THREE.TorusGeometry(1.8, 0.12, 9, 40), materials.stone, V3(pondX, 0.07, pondZ), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  addCircle(root, materials.water, pondX, 0.095, pondZ, 1.72, 48)
  materials.shoreFoamMeshes.push(addShoreFoamRing(root, materials.shoreFoam, pondX, 0.105, pondZ, 1.69, 0.3))
  materials.waterRipples.push(addWaterRipple(root, pondX - 0.5, 0.112, pondZ + 0.2, 0.15))
  materials.waterRipples.push(addWaterRipple(root, pondX + 0.55, 0.112, pondZ - 0.35, 0.62))
  for (const [x, z, scale, seed] of [[pondX - 1.25, pondZ - 0.9, 0.34, 911], [pondX + 1.2, pondZ + 0.8, 0.31, 912], [pondX + 1.55, pondZ - 0.75, 0.27, 913]] as const) {
    makeRock(root, x, z, scale, scale * 0.62, scale, seed * 0.17, seed, false)
  }
  addCircle(root, leaf, pondX - 0.45, 0.116, pondZ + 0.38, 0.18, 16)
  addCircle(root, leaf, pondX + 0.42, 0.117, pondZ - 0.15, 0.14, 16)
  registerCollider(pondX, pondZ, 1.92, 'water', 2.02, 0.25)

  const easel = new THREE.Group()
  easel.name = 'spring-studio-easel'
  easel.position.set(-61.2, 0, 29.8)
  easel.rotation.y = Math.PI * 0.46
  root.add(easel)
  addBeamBetween(easel, materials.wood, V3(-0.44, 0.02, -0.22), V3(-0.2, 1.68, 0.05), 0.035, 7)
  addBeamBetween(easel, materials.wood, V3(0.44, 0.02, -0.22), V3(0.2, 1.68, 0.05), 0.035, 7)
  addBeamBetween(easel, materials.wood, V3(0, 0.02, 0.32), V3(0, 1.62, 0.03), 0.035, 7)
  addBox(easel, materials.wood, 0, 0.82, 0.05, 1.05, 0.09, 0.18)
  addBox(easel, materials.wood, 0, 1.34, -0.01, 1.2, 0.9, 0.07)
  const easelCanvas = addMesh(easel, new THREE.PlaneGeometry(1.08, 0.78), painting, V3(0, 1.34, 0.04))
  easelCanvas.userData.keepDynamic = true
  addCylinder(easel, materials.wood, 0.55, 1.04, 0.18, 0.16, 0.18, 0.06, 12)
  registerCollider(-61.2, 29.8, 0.68, 'structure', 0.76, 1.9)

  makeBench(root, -60.1, 33.3, 0)
  makeBench(root, -63.1, 27.4, Math.PI, true)
  materials.lampLights.push(makeLamp(root, -59.3, 32.5))
  materials.lampLights.push(makeLamp(root, -65.7, 27.2))
  makeSign(root, 'SPRING ART STUDIO', -60.4, 27.2, Math.PI / 2)
  makeJacarandaTree(root, -71.0, 35.2, 1.1, blossomA, blossomB, true)
  makeJacarandaTree(root, -58.7, 37.3, 0.88, blossomB, blossomA, true)

  const flowerCenters = [[-64.8, 35.5, 1.2], [-60.7, 35.1, 1.05], [-68.9, 28.1, 1.1], [-61.9, 27.7, 0.95]]
  for (const [x, z, radius] of flowerCenters) {
    addCircle(root, standardMaterial('#725f4f', 1), x, 0.045, z, radius, 24)
    for (const side of [-1, 1]) addBox(root, materials.stone, x + side * radius * 0.72, 0.11, z, 0.13, 0.18, radius * 1.5, side * 0.25)
  }
  const flowerCount = 156
  const blossomGeometry = new THREE.IcosahedronGeometry(0.055, 0)
  const flowerMesh = new THREE.InstancedMesh(blossomGeometry, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 }), flowerCount)
  const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.011, 0.26, 4), leaf, flowerCount)
  const dummy = new THREE.Object3D()
  const colors = ['#f3a7b8', '#f8d5dc', '#e788a0', '#fff0dc', '#dda0b7']
  for (let index = 0; index < flowerCount; index++) {
    const patch = flowerCenters[index % flowerCenters.length]
    const angle = pseudoRandom(index + 701) * Math.PI * 2
    const radius = Math.sqrt(pseudoRandom(index + 801)) * patch[2] * 0.83
    const x = patch[0] + Math.cos(angle) * radius
    const z = patch[1] + Math.sin(angle) * radius
    const height = 0.17 + pseudoRandom(index + 901) * 0.22
    dummy.position.set(x, height, z)
    dummy.rotation.set(0, pseudoRandom(index + 1001) * Math.PI, 0)
    dummy.scale.setScalar(0.72 + pseudoRandom(index + 1101) * 0.7)
    dummy.updateMatrix()
    flowerMesh.setMatrixAt(index, dummy.matrix)
    flowerMesh.setColorAt(index, new THREE.Color(colors[index % colors.length]))
    dummy.position.y = height * 0.5
    dummy.scale.set(1, height / 0.26, 1)
    dummy.updateMatrix()
    stemMesh.setMatrixAt(index, dummy.matrix)
  }
  flowerMesh.name = 'spring-studio-flowers'
  stemMesh.name = 'spring-studio-flower-stems'
  flowerMesh.castShadow = false
  stemMesh.castShadow = false
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true
  root.add(flowerMesh, stemMesh)

  const groundPetalCount = 180
  const groundPetals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.085, 0.042), groundPetalMaterial, groundPetalCount)
  for (let index = 0; index < groundPetalCount; index++) {
    const patch = index % 3 === 0 ? [-61.2, 30.2, 3.2] : [-68.0, 35.2, 3.6]
    const angle = pseudoRandom(index + 1201) * Math.PI * 2
    const radius = Math.sqrt(pseudoRandom(index + 1301)) * patch[2]
    dummy.position.set(patch[0] + Math.cos(angle) * radius, 0.055, patch[1] + Math.sin(angle) * radius)
    dummy.rotation.set(-Math.PI / 2, 0, pseudoRandom(index + 1401) * Math.PI)
    dummy.scale.setScalar(0.72 + pseudoRandom(index + 1501) * 0.8)
    dummy.updateMatrix()
    groundPetals.setMatrixAt(index, dummy.matrix)
  }
  groundPetals.name = 'spring-studio-ground-petals'
  groundPetals.castShadow = false
  groundPetals.receiveShadow = false
  root.add(groundPetals)

  makePerchedBird(root, -59.7, 1.34, 30.05, -1.25, '#f4eadb', 23)
  for (let bloom = 0; bloom < 22; bloom++) {
    const angle = bloom * 2.39996
    const radius = 1.2 + (bloom % 5) * 0.55
    addMesh(
      root,
      organicCanopyGeometry(0.09 + (bloom % 3) * 0.025, 1500 + bloom),
      bloom % 2 ? blossomA : leaf,
      V3(-68.0 + Math.cos(angle) * radius, 0.32 + (bloom % 4) * 0.17, 35.2 + Math.sin(angle) * radius),
      V3(1, 0.7, 1),
    ).castShadow = false
  }

  settleFoundation(root, studio, 0, 'spring-art-studio-building')

  return {
    levels: 3,
    easels: 1,
    domeRibs: 8,
    flowerInstances: flowerCount,
    groundPetals: groundPetalCount,
  }
}

interface AutumnMapleMaterials {
  path: THREE.Material
  wood: THREE.Material
  lampLights: THREE.PointLight[]
  waterRipples: THREE.Mesh[]
  interactive?: WorldInteractiveProps
}

function makeHexRoof(
  parent: THREE.Group,
  radius: number,
  height: number,
  roofMaterial: THREE.Material,
  trimMaterial: THREE.Material,
  tileMaterial: THREE.Material = roofMaterial,
) {
  const roof = new THREE.Group()
  const sides = 6
  const rows = 7
  const columns = 8
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const topRadius = 0.1
  const pointAt = (face: number, u: number, v: number) => {
    const angleA = face / sides * Math.PI * 2
    const angleB = (face + 1) / sides * Math.PI * 2
    const topA = V3(Math.cos(angleA) * topRadius, height, Math.sin(angleA) * topRadius)
    const topB = V3(Math.cos(angleB) * topRadius, height, Math.sin(angleB) * topRadius)
    const bottomA = V3(Math.cos(angleA) * radius, 0, Math.sin(angleA) * radius)
    const bottomB = V3(Math.cos(angleB) * radius, 0, Math.sin(angleB) * radius)
    const top = topA.lerp(topB, u)
    const bottom = bottomA.lerp(bottomB, u)
    const cornerLift = Math.pow(Math.abs(u - 0.5) * 2, 2.2) * 0.22 * v * v
    const sag = Math.sin(v * Math.PI) * height * 0.17
    return V3(
      THREE.MathUtils.lerp(top.x, bottom.x, v),
      THREE.MathUtils.lerp(top.y, bottom.y, v) - sag + cornerLift,
      THREE.MathUtils.lerp(top.z, bottom.z, v),
    )
  }
  for (let side = 0; side < sides; side++) {
    const offset = positions.length / 3
    for (let row = 0; row <= rows; row++) {
      const v = row / rows
      for (let column = 0; column <= columns; column++) {
        const u = column / columns
        const point = pointAt(side, u, v)
        positions.push(point.x, point.y, point.z)
        uvs.push(u, v)
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = offset + row * (columns + 1) + column
        const b = a + columns + 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  roof.add(new THREE.Mesh(geometry, roofMaterial))
  for (let side = 0; side < sides; side++) {
    const ridgePoints = Array.from({ length: 9 }, (_, index) => pointAt(side, 0, index / 8))
    const ridge = addMesh(roof, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridgePoints), 12, 0.032, 6, false), trimMaterial, V3(0, 0, 0))
    ridge.castShadow = true
    addBeamBetween(roof, trimMaterial, pointAt(side, 0, 1), pointAt(side, 1, 1), 0.03, 6)
    const eavePoints = Array.from({ length: 13 }, (_, index) => pointAt(side, index / 12, 1))
    addMesh(roof, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(eavePoints), 12, 0.024, 5, false), trimMaterial, V3(0, 0, 0))
    for (let band = 1; band <= 4; band++) {
      const bandPoints = Array.from({ length: 9 }, (_, index) => pointAt(side, index / 8, band / 5.15))
      addMesh(roof, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bandPoints), 10, 0.013, 4, false), tileMaterial, V3(0, 0, 0))
      if (activeBuild) activeBuild.architectureDetails.roofTileBands += 1
    }
  }
  parent.add(roof)
  return roof
}

function addPalaceLantern(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  glowMaterial: THREE.Material,
  redMaterial: THREE.Material,
  lampLights: THREE.PointLight[],
) {
  const lantern = new THREE.Group()
  lantern.position.set(x, y, z)
  lantern.scale.setScalar(scale)
  parent.add(lantern)
  addCylinder(lantern, redMaterial, 0, 0.26, 0, 0.012, 0.012, 0.3, 6)
  addCylinder(lantern, redMaterial, 0, 0.11, 0, 0.13, 0.15, 0.055, 6)
  addCylinder(lantern, glowMaterial, 0, 0, 0, 0.12, 0.105, 0.2, 8)
  addCylinder(lantern, redMaterial, 0, -0.12, 0, 0.075, 0.12, 0.055, 6)
  addCylinder(lantern, redMaterial, 0, -0.25, 0, 0.025, 0.035, 0.18, 6)
  const light = new THREE.PointLight('#ffb45a', 0.62, 5.5, 1.8)
  light.position.set(0, -0.02, 0)
  lantern.add(light)
  lampLights.push(light)
  return lantern
}

function makeHexPavilion(
  root: THREE.Group,
  x: number,
  z: number,
  scale: number,
  tiers: 1 | 2,
  materials: {
    marble: THREE.Material
    red: THREE.Material
    roof: THREE.Material
    glow: THREE.Material
    lampLights: THREE.PointLight[]
  },
) {
  const group = new THREE.Group()
  group.name = tiers === 2 ? 'autumn-grand-pavilion' : 'autumn-waterside-pavilion'
  group.position.set(x, 0.065, z)
  group.scale.setScalar(scale)
  root.add(group)

  addCylinder(group, materials.marble, 0, 0.04, 0, 2.5, 2.58, 0.08, 48)
  addCylinder(group, materials.marble, 0, 0.11, 0, 2.28, 2.34, 0.06, 48)
  addStoneFooting(group, materials.marble, 4.45, 4.45, 0.16, tiers === 2 ? 12801 : 12901, 0.1)
  const radius = 1.9
  const columnHeight = 1.82
  const roofTiles = materials.roof.clone()
  if (roofTiles instanceof THREE.MeshStandardMaterial) {
    roofTiles.name = tiers === 2 ? 'autumn-grand-pavilion-tile-bands' : 'autumn-waterside-pavilion-tile-bands'
    roofTiles.color.set('#51686a')
    roofTiles.roughness = 0.7
  }
  for (let column = 0; column < 6; column++) {
    const angle = column / 6 * Math.PI * 2
    const px = Math.cos(angle) * radius
    const pz = Math.sin(angle) * radius
    addCylinder(group, materials.marble, px, 0.24, pz, 0.14, 0.16, 0.12, 12)
    addCylinder(group, materials.red, px, 0.24 + columnHeight * 0.5, pz, 0.085, 0.1, columnHeight, 12)
    registerCollider(x + px * scale, z + pz * scale, 0.11 * scale, 'structure', 0.18 * scale, 2.5 * scale)
  }
  const lowerBeam = addMesh(group, new THREE.TorusGeometry(radius, 0.07, 6, 6), materials.red, V3(0, columnHeight + 0.18, 0), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  lowerBeam.castShadow = true
  for (let side = 0; side < 6; side++) {
    const angleA = side / 6 * Math.PI * 2
    const angleB = (side + 1) / 6 * Math.PI * 2
    const a = V3(Math.cos(angleA) * 2.16, 0, Math.sin(angleA) * 2.16)
    const b = V3(Math.cos(angleB) * 2.16, 0, Math.sin(angleB) * 2.16)
    const mid = a.clone().lerp(b, 0.5)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    const rotation = -Math.atan2(dz, dx)
    addCylinder(group, materials.marble, a.x, 0.62, a.z, 0.07, 0.09, 0.75, 8)
    if (Math.cos((angleA + angleB) * 0.5) > 0.8) continue
    for (const y of [0.44, 0.78]) addBox(group, materials.marble, mid.x, y, mid.z, length - 0.12, 0.055, 0.055, rotation)
  }
  for (const side of [-1, 1]) addPalaceLantern(group, side * 0.65, columnHeight + 0.02, 0.25, 0.86, materials.glow, materials.red, materials.lampLights)
  const lowerRoof = makeHexRoof(group, 2.42, 0.76, materials.roof, materials.marble, roofTiles)
  lowerRoof.position.y = columnHeight + 0.2

  if (tiers === 2) {
    addCylinder(group, materials.marble, 0, 2.62, 0, 2.1, 2.16, 0.13, 44)
    const upperRadius = 1.68
    const upperHeight = 1.15
    for (let column = 0; column < 6; column++) {
      const angle = column / 6 * Math.PI * 2
      addCylinder(group, materials.red, Math.cos(angle) * upperRadius, 2.68 + upperHeight * 0.5, Math.sin(angle) * upperRadius, 0.065, 0.078, upperHeight, 10)
    }
    addMesh(group, new THREE.TorusGeometry(upperRadius, 0.055, 6, 6), materials.red, V3(0, 3.82, 0), undefined, new THREE.Euler(Math.PI / 2, 0, 0)).castShadow = true
    for (let side = 0; side < 6; side++) {
      const angle = side / 6 * Math.PI * 2
      addCylinder(group, materials.marble, Math.cos(angle) * 1.94, 2.98, Math.sin(angle) * 1.94, 0.045, 0.055, 0.52, 7)
    }
    const upperRoof = makeHexRoof(group, 2.24, 0.86, materials.roof, materials.marble, roofTiles)
    upperRoof.position.y = 3.9
    addCylinder(group, materials.marble, 0, 4.98, 0, 0.045, 0.085, 0.42, 10)
    addMesh(group, new THREE.ConeGeometry(0.12, 0.34, 6), materials.marble, V3(0, 5.2, 0))
  } else {
    addCylinder(group, materials.marble, 0, columnHeight + 1.0, 0, 0.035, 0.07, 0.3, 8)
    addMesh(group, new THREE.ConeGeometry(0.09, 0.24, 6), materials.marble, V3(0, columnHeight + 1.26, 0))
  }
  settleFoundation(root, group, 0.067, group.name)
}

function makeAutumnMapleIsland(root: THREE.Group, materials: AutumnMapleMaterials): AutumnMapleAudit {
  const build = activeBuild
  if (!build) throw new Error('Autumn Maple Island requires an active world build context')
  const centerX = -66
  const centerZ = -24
  const lanternCountBefore = materials.lampLights.length
  const lakeRadius = 9.45
  const islandRadius = 5.72
  const islandY = 0.065
  const marble = build.stoneMaterial.clone()
  marble.color.set('#e7e0d2')
  marble.roughness = 0.84
  const red = withSurfaceDetail(standardMaterial('#8f332a', 0.82), 'wood', [3, 3], 0.09, 301)
  const roof = withSurfaceDetail(standardMaterial('#33484a', 0.76), 'stone', [4, 4], 0.1, 303)
  const glow = new THREE.MeshStandardMaterial({ color: '#ffe1a1', emissive: '#ff9e3d', emissiveIntensity: 0.7, roughness: 0.35 })
  glow.userData.preservePbr = true
  if (materials.interactive) materials.interactive.autumnLanternGlow = glow
  const water = new THREE.MeshStandardMaterial({
    color: '#40585d',
    roughness: 0.16,
    metalness: 0.18,
    bumpMap: build.textures.waterBump,
    bumpScale: 0.075,
    roughnessMap: build.textures.waterBump,
    side: THREE.DoubleSide,
    emissive: '#15282b',
    emissiveIntensity: 0.08,
  })
  applyStorybookWater(water, { tint: '#40585d', highlight: '#e6b779', detailRepeat: [2.2, 3.4] })
  const ripple = new THREE.MeshBasicMaterial({ color: '#9eb8b5', side: THREE.DoubleSide })
  const mapleA = standardMaterial('#a82b1e', 0.9)
  const mapleB = standardMaterial('#d95a26', 0.88)

  addCircle(root, water, centerX, 0.018, centerZ, lakeRadius, 96)
  addCylinder(root, build.stoneMaterial, centerX, islandY * 0.5, centerZ, islandRadius, islandRadius * 1.035, islandY, 64)
  addCircle(root, build.stoneMaterial, centerX, islandY + 0.002, centerZ, islandRadius - 0.06, 64)
  for (let rockIndex = 0; rockIndex < 22; rockIndex++) {
    if (rockIndex === 0) continue
    const angle = rockIndex / 22 * Math.PI * 2
    const radius = islandRadius + 0.02 + (rockIndex % 3) * 0.06
    const size = 0.28 + (rockIndex % 4) * 0.07
    makeRock(
      root,
      centerX + Math.cos(angle) * radius,
      centerZ + Math.sin(angle) * radius,
      size * 1.2,
      size * 0.72,
      size,
      angle,
      1700 + rockIndex,
    )
  }

  addSmoothPathRibbon(root, materials.path, [[-38, -36], [-45, -32], [-51, -27.5], [-55.8, -24.7]], 3)
  for (let plank = 0; plank < 12; plank++) {
    addBox(root, materials.wood, -56.3 - plank * 0.38, 0.105, -24.2, 0.36, 0.11, 2.15)
  }
  for (const side of [-1, 1]) {
    addBox(root, materials.wood, -58.4, 0.18, -24.2 + side * 1.07, 4.7, 0.14, 0.12)
    for (const x of [-56.4, -58.4, -60.4]) addBox(root, materials.wood, x, 0.43, -24.2 + side * 1.07, 0.12, 0.72, 0.12)
  }

  makeHexPavilion(root, -67.2, -25.0, 1.1, 2, { marble, red, roof, glow, lampLights: materials.lampLights })
  makeHexPavilion(root, -63.3, -21.6, 0.7, 1, { marble, red, roof, glow, lampLights: materials.lampLights })
  addPalaceLantern(root, -58.4, 1.02, -25.45, 0.72, glow, red, materials.lampLights)
  addPalaceLantern(root, -58.4, 1.02, -22.95, 0.72, glow, red, materials.lampLights)
  if (materials.interactive) {
    materials.interactive.autumnLanternLights.push(...materials.lampLights.slice(lanternCountBefore))
  }

  let mapleTrees = 0
  for (const [x, z, scale] of [
    [-70.8, -26.4, 0.92], [-69.8, -20.5, 0.86], [-62.0, -21.0, 0.72],
    [-62.1, -27.5, 0.74], [-66.0, -18.6, 0.7], [-70.8, -23.5, 0.84],
  ] as const) {
    if (makeJacarandaTree(root, x, z, scale, mapleA, mapleB, true, true)) mapleTrees++
  }

  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, -0.055)
  leafShape.lineTo(0.022, -0.012)
  leafShape.lineTo(0.075, -0.005)
  leafShape.lineTo(0.038, 0.028)
  leafShape.lineTo(0.055, 0.067)
  leafShape.lineTo(0.018, 0.05)
  leafShape.lineTo(0, 0.086)
  leafShape.lineTo(-0.018, 0.05)
  leafShape.lineTo(-0.055, 0.067)
  leafShape.lineTo(-0.038, 0.028)
  leafShape.lineTo(-0.075, -0.005)
  leafShape.lineTo(-0.022, -0.012)
  leafShape.closePath()
  const mapleLeafGeometry = new THREE.ShapeGeometry(leafShape, 2)
  const groundLeafItems: THREE.Matrix4[] = []
  const groundLeafColors: THREE.Color[] = []
  const dummy = new THREE.Object3D()
  const leafPalette = ['#7b1712', '#a52518', '#ce3a1d', '#e35a22', '#f0812f', '#65100e']
  let attempts = 0
  while (groundLeafItems.length < 240 && attempts < 2000) {
    attempts++
    const angle = pseudoRandom(attempts + 1901) * Math.PI * 2
    const radius = 1.2 + Math.sqrt(pseudoRandom(attempts + 2001)) * (islandRadius - 1.5)
    const x = centerX + Math.cos(angle) * radius
    const z = centerZ + Math.sin(angle) * radius
    if (Math.hypot(x + 67.2, z + 25) < 2.65 * 1.1 || Math.hypot(x + 63.3, z + 21.6) < 1.75 * 0.7) continue
    if (x > -61.1 && Math.abs(z + 24.2) < 1.35) continue
    dummy.position.set(x, islandY + 0.028 + pseudoRandom(attempts + 2101) * 0.018, z)
    dummy.rotation.set(-Math.PI / 2 + (pseudoRandom(attempts + 2201) - 0.5) * 0.3, pseudoRandom(attempts + 2301) * Math.PI * 2, (pseudoRandom(attempts + 2401) - 0.5) * 0.3)
    dummy.scale.setScalar(0.7 + pseudoRandom(attempts + 2501) * 0.7)
    dummy.updateMatrix()
    groundLeafItems.push(dummy.matrix.clone())
    groundLeafColors.push(new THREE.Color(leafPalette[attempts % leafPalette.length]))
  }
  const groundLeaves = new THREE.InstancedMesh(
    mapleLeafGeometry,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: THREE.DoubleSide }),
    groundLeafItems.length,
  )
  groundLeafItems.forEach((matrix, index) => {
    groundLeaves.setMatrixAt(index, matrix)
    groundLeaves.setColorAt(index, groundLeafColors[index])
  })
  groundLeaves.name = 'autumn-maple-ground-leaves'
  groundLeaves.castShadow = false
  groundLeaves.receiveShadow = true
  if (groundLeaves.instanceColor) groundLeaves.instanceColor.needsUpdate = true
  root.add(groundLeaves)

  const rippleGeometry = mergeGeometries([0.42, 0.94, 1.46].map(radius => new THREE.RingGeometry(radius, radius + 0.05, 32)), false)
  if (rippleGeometry) {
    const rippleMesh = addMesh(
      root,
      rippleGeometry,
      ripple,
      V3(centerX, 0.035, centerZ),
      undefined,
      new THREE.Euler(-Math.PI / 2, 0, 0),
    )
    rippleMesh.userData.phase = 0.24
    rippleMesh.userData.keepDynamic = true
    rippleMesh.castShadow = false
    rippleMesh.receiveShadow = false
    materials.waterRipples.push(rippleMesh)
  }

  makeBench(root, -61.2, -25.2, -Math.PI / 2, false, true)
  makeBench(root, -69.3, -27.2, 2.45, false, true)
  materials.lampLights.push(makeLamp(root, -60.9, -22.0))
  materials.lampLights.push(makeLamp(root, -69.8, -26.9))
  makeSign(root, 'AUTUMN MAPLE ISLAND', -55.6, -21.8, -Math.PI / 2)

  let lakeColliders = 0
  for (let index = 1; index < 32; index++) {
    if (index === 1 || index === 31) continue
    const angle = index / 32 * Math.PI * 2
    registerCollider(centerX + Math.cos(angle) * 7.62, centerZ + Math.sin(angle) * 7.62, 1.25, 'water', 1.3, 0.2)
    lakeColliders++
  }

  return {
    pavilions: 2,
    pavilionTiers: 3,
    mapleTrees,
    groundLeaves: groundLeafItems.length,
    lanterns: materials.lampLights.length - lanternCountBefore,
    lakeColliders,
  }
}

interface WinterHotSpringMaterials {
  path: THREE.Material
  wood: THREE.Material
  lampLights: THREE.PointLight[]
  interactive?: WorldInteractiveProps
}

interface WinterHotSpringResult {
  audit: WinterHotSpringAudit
  water: THREE.MeshStandardMaterial
  steam: THREE.Points
  snow: THREE.Points
}

function createWinterSnowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 512, 512)
  gradient.addColorStop(0, '#f9fbfd')
  gradient.addColorStop(0.55, '#e8edf2')
  gradient.addColorStop(1, '#dce5ec')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 512, 512)
  for (let index = 0; index < 1800; index++) {
    const x = pseudoRandom(index + 4201) * 512
    const y = pseudoRandom(index + 4301) * 512
    const alpha = 0.04 + pseudoRandom(index + 4401) * 0.14
    ctx.fillStyle = index % 4 === 0 ? `rgba(152,178,195,${alpha})` : `rgba(255,255,255,${alpha})`
    const size = 0.45 + pseudoRandom(index + 4501) * 1.4
    ctx.fillRect(x, y, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'winter-snow-albedo'
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(4, 4)
  texture.anisotropy = 4
  return texture
}

function createWinterSoftTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31)
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)')
  gradient.addColorStop(0.35, 'rgba(241,247,255,0.52)')
  gradient.addColorStop(1, 'rgba(226,239,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'winter-soft-particle'
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function makeWinterPine(
  root: THREE.Group,
  x: number,
  z: number,
  scale: number,
  snowMaterial: THREE.Material,
  needleMaterial: THREE.Material,
) {
  const bark = activeBuild?.barkMaterial ?? standardMaterial('#71533f', 1)
  addCylinder(root, bark, x, 2.3 * scale, z, 0.16 * scale, 0.25 * scale, 4.6 * scale, 12)
  for (let tier = 0; tier < 4; tier++) {
    const y = (1.4 + tier * 0.9) * scale
    const radius = (1.65 - tier * 0.28) * scale
    addMesh(root, new THREE.ConeGeometry(radius, 1.8 * scale, 10, 1, true), needleMaterial, V3(x, y, z))
    addMesh(root, new THREE.ConeGeometry(radius * 0.94, 0.5 * scale, 10, 1, true), snowMaterial, V3(x, y + 0.72 * scale, z))
  }
  registerCollider(x, z, 0.38 * scale, 'tree', 1.8 * scale, 6.2 * scale)
}

function makeWinterLantern(
  root: THREE.Group,
  x: number,
  z: number,
  scale: number,
  stoneMaterial: THREE.Material,
  snowMaterial: THREE.Material,
  glowMaterial: THREE.Material,
  lampLights: THREE.PointLight[],
  withLight: boolean,
) {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.scale.setScalar(scale)
  root.add(group)
  addCylinder(group, stoneMaterial, 0, 0.13, 0, 0.34, 0.4, 0.26, 8)
  addCylinder(group, stoneMaterial, 0, 0.54, 0, 0.16, 0.18, 0.55, 8)
  addCylinder(group, stoneMaterial, 0, 0.85, 0, 0.43, 0.36, 0.14, 8)
  addCylinder(group, glowMaterial, 0, 1.04, 0, 0.22, 0.25, 0.32, 6)
  addMesh(group, new THREE.ConeGeometry(0.55, 0.32, 6), stoneMaterial, V3(0, 1.32, 0))
  addMesh(group, new THREE.SphereGeometry(0.12, 10, 7), snowMaterial, V3(0, 1.49, 0), V3(1.4, 0.55, 1.4))
  if (withLight) {
    const light = new THREE.PointLight('#ffc27a', 0.7, 6.5, 1.7)
    light.position.set(0, 1.05, 0)
    group.add(light)
    lampLights.push(light)
  }
  registerCollider(x, z, 0.42 * scale, 'structure', 0.5 * scale, 1.7 * scale)
}

function makeWinterHotSpring(root: THREE.Group, materials: WinterHotSpringMaterials): WinterHotSpringResult {
  const build = activeBuild
  if (!build) throw new Error('Winter Hot Spring requires an active world build context')
  const centerX = -66
  const centerZ = -64
  const poolX = -63.2
  const poolZ = -64.8
  const snowTexture = createWinterSnowTexture()
  const snow = withSurfaceDetail(new THREE.MeshStandardMaterial({
    map: snowTexture,
    bumpMap: snowTexture,
    bumpScale: 0.035,
    normalMap: getSurfaceNormalTexture('granular', [30, 30], 401),
    normalScale: new THREE.Vector2(0.13, 0.13),
    color: '#f4f7fa',
    roughness: 0.92,
  }), 'granular', [30, 30], 0.13, 401)
  const snowFlat = flatMaterial('#e7edf2', 0.72)
  const warmGlow = new THREE.MeshStandardMaterial({ color: '#ffe2b7', emissive: '#ff9d42', emissiveIntensity: 0.72, roughness: 0.4 })
  const roof = build.stoneMaterial.clone()
  roof.name = 'winter-house-slate-roof'
  roof.color.set('#6f8189')
  roof.roughness = 0.84
  roof.emissive.set('#151d20')
  roof.emissiveIntensity = 0.18
  const roofTiles = roof.clone()
  roofTiles.name = 'winter-house-raised-slate-tiles'
  roofTiles.color.set('#82959d')
  roofTiles.roughness = 0.78
  const needle = standardMaterial('#233c33', 0.96)
  const scarf = standardMaterial('#a84343', 0.92)
  const dark = standardMaterial('#28303a', 0.85)
  const water = new THREE.MeshStandardMaterial({
    color: '#3f7f84',
    roughness: 0.15,
    metalness: 0.12,
    bumpMap: build.textures.waterBump,
    bumpScale: 0.085,
    roughnessMap: build.textures.waterBump,
    emissive: '#173d42',
    emissiveIntensity: 0.16,
  })
  applyStorybookWater(water, { tint: '#4d8790', highlight: '#ffe2bd', detailRepeat: [2.7, 3.2] })

  addSmoothPathRibbon(root, materials.path, [[-38, -36], [-45, -44], [-53, -52], [-58.8, -60.8], [-61.4, -62.2]], 3)
  addOrganicPatch(root, snow, centerX, 0.018, centerZ, 8.4, 1.16, 0.82, 8.8)
  addOrganicPatch(root, snowFlat, centerX + 0.3, 0.021, centerZ + 0.2, 7.9, 1.1, 0.78, 11.4)

  const house = new THREE.Group()
  house.name = 'winter-hot-spring-house'
  house.position.set(-69.7, 0, -64.4)
  house.rotation.y = Math.PI / 2
  root.add(house)
  addBox(house, build.stoneMaterial, 0, 0.11, 0, 4.6, 0.22, 3.8)
  addStoneFooting(house, build.stoneMaterial, 4.5, 3.7, 0.2, 10201, 0.13)
  addBox(house, build.woodMaterial, 0, 1.45, 0, 4.1, 2.5, 3.1)
  addBox(house, warmGlow, 0, 1.35, 1.57, 2.8, 1.55, 0.06)
  if (materials.interactive) {
    warmGlow.userData.preservePbr = true
    materials.interactive.winterGlowMaterial = warmGlow
  }
  const winterLeftShoji = new THREE.Group()
  winterLeftShoji.name = 'winter-shoji-left'
  winterLeftShoji.userData.keepDynamic = true
  const winterRightShoji = new THREE.Group()
  winterRightShoji.name = 'winter-shoji-right'
  winterRightShoji.userData.keepDynamic = true
  house.add(winterLeftShoji, winterRightShoji)
  for (const [panel, x] of [[winterLeftShoji, -1.15], [winterLeftShoji, -0.38], [winterRightShoji, 0.38], [winterRightShoji, 1.15]] as const) {
    addBox(panel, build.woodMaterial, x, 1.35, 1.62, 0.065, 1.64, 0.05)
  }
  for (const y of [0.82, 1.36, 1.9]) {
    addBox(winterLeftShoji, build.woodMaterial, -0.7, y, 1.62, 1.4, 0.055, 0.05)
    addBox(winterRightShoji, build.woodMaterial, 0.7, y, 1.62, 1.4, 0.055, 0.05)
  }
  if (materials.interactive) materials.interactive.winterShojiDoors.push(winterLeftShoji, winterRightShoji)
  for (const side of [-1, 1]) {
    const roofAssembly = new THREE.Group()
    roofAssembly.position.set(0, 3.08, side * 0.77)
    roofAssembly.rotation.x = -side * 0.52
    house.add(roofAssembly)
    const roofPanel = addMesh(roofAssembly, new THREE.BoxGeometry(4.55, 0.14, 2.1), roof, V3(0, 0, 0))
    roofPanel.castShadow = true
    const snowPanel = addMesh(roofAssembly, new THREE.BoxGeometry(4.62, 0.1, 2.13), snow, V3(0, 0.13, 0))
    snowPanel.castShadow = true
    addRoofShingleField(roofAssembly, roofTiles, 4.5, 2.05, 6, 11, side > 0 ? 10301 : 10401, 0.19)
  }
  addCylinder(house, roof, 0, 3.59, 0, 0.09, 0.11, 4.68, 10).rotation.z = Math.PI / 2
  addCylinder(house, build.woodMaterial, 0, 2.92, 1.68, 0.045, 0.045, 4.5, 10).rotation.z = Math.PI / 2
  addCylinder(house, build.woodMaterial, -2.23, 1.48, 1.68, 0.035, 0.042, 2.9, 10)
  for (const x of [-1.75, 0, 1.75]) addBox(house, build.woodMaterial, x, 2.87, 1.46, 0.11, 0.45, 0.11)
  for (let plank = 0; plank < 9; plank++) addBox(house, build.woodMaterial, 0, 0.18, 2.0 + plank * 0.24, 4.5, 0.12, 0.22)
  for (const x of [-2.05, 2.05]) addBox(house, build.woodMaterial, x, 0.62, 2.5, 0.1, 0.95, 0.1)
  addBox(house, build.woodMaterial, 0, 1.21, 3.1, 4.4, 0.12, 0.12)
  for (const x of [-1.9, -0.95, 0, 0.95, 1.9]) addBox(house, build.woodMaterial, x, 0.72, 3.1, 0.08, 1.05, 0.08)
  addWindowPlanter(house, build.woodMaterial, needle, snow, 0, 0.65, 1.75, 3.25, 10501)
  addBox(house, build.stoneMaterial, 1.55, 3.18, -0.75, 0.52, 2.25, 0.55)
  addBox(house, build.stoneMaterial, 1.55, 4.28, -0.75, 0.68, 0.16, 0.7)
  for (const y of [3.42, 3.72, 4.02]) addBox(house, build.stoneMaterial, 1.55, y, -0.75, 0.58, 0.055, 0.61)
  addMesh(house, new THREE.SphereGeometry(0.34, 12, 8), snow, V3(1.55, 4.4, -0.75), V3(1, 0.32, 1)).castShadow = false
  for (const x of [-2.17, 2.17]) addCylinder(house, build.stoneMaterial, x, 1.58, 1.51, 0.045, 0.055, 2.82, 8)
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4 - row; column++) {
      const log = addCylinder(
        house,
        build.woodMaterial,
        -2.43,
        0.18 + row * 0.15,
        -1.02 + column * 0.2 + row * 0.1,
        0.055,
        0.065,
        0.56,
        7,
      )
      log.rotation.z = Math.PI / 2
    }
  }
  materials.lampLights.push(new THREE.PointLight('#ffbe74', 0.9, 6, 1.6))
  materials.lampLights[materials.lampLights.length - 1].position.set(-68.1, 1.8, -64.4)
  root.add(materials.lampLights[materials.lampLights.length - 1])
  registerCollider(-69.7, -64.4, 2.25, 'structure', 2.5, 4.3)
  settleFoundation(root, house, 0, house.name)

  addMesh(root, new THREE.TorusGeometry(2.22, 0.2, 9, 48), build.stoneMaterial, V3(poolX, 0.09, poolZ), V3(1.1, 0.9, 1), new THREE.Euler(Math.PI / 2, 0, 0))
  const poolWater = addMesh(root, new THREE.CircleGeometry(2.06, 64), water, V3(poolX, 0.115, poolZ), V3(1.1, 0.9, 1), new THREE.Euler(-Math.PI / 2, 0, 0))
  poolWater.castShadow = false
  addMesh(root, new THREE.RingGeometry(1.92, 2.02, 48), snowFlat, V3(poolX, 0.122, poolZ), V3(1.1, 0.9, 1), new THREE.Euler(-Math.PI / 2, 0, 0)).castShadow = false
  for (let rockIndex = 0; rockIndex < 10; rockIndex++) {
    const angle = rockIndex / 10 * Math.PI * 2
    makeRock(root, poolX + Math.cos(angle) * 2.34 * 1.08, poolZ + Math.sin(angle) * 2.15, 0.34, 0.25, 0.3, angle, 2600 + rockIndex)
  }
  registerCollider(poolX, poolZ, 2.42, 'water', 2.55, 0.3)

  const plum = makeJacarandaTree(root, -59.4, -67.3, 0.82, standardMaterial('#a5364d', 0.9), standardMaterial('#e3aeb8', 0.92), true, true)
  makeWinterPine(root, -71.1, -67.7, 1.0, snow, needle)
  makeWinterPine(root, -61.1, -69.0, 0.78, snow, needle)

  let lanterns = 0
  for (const [x, z, scale, withLight] of [
    [-62.1, -61.3, 0.9, true], [-60.2, -66.3, 0.8, false], [-67.7, -67.7, 0.9, true], [-65.4, -61.2, 0.72, false],
  ] as const) {
    makeWinterLantern(root, x, z, scale, build.stoneMaterial, snow, warmGlow, materials.lampLights, withLight)
    lanterns++
  }

  for (let bamboo = 0; bamboo < 7; bamboo++) {
    const x = -68.8 + (bamboo % 3) * 0.28
    const z = -60.8 - Math.floor(bamboo / 3) * 0.24
    addCylinder(root, needle, x, 1.55 + (bamboo % 2) * 0.22, z, 0.035, 0.055, 3.1 + (bamboo % 2) * 0.44, 7)
    addMesh(root, new THREE.SphereGeometry(0.12, 7, 5), snow, V3(x, 2.8 + (bamboo % 2) * 0.22, z), V3(1.3, 0.45, 1.3)).castShadow = false
  }

  addMesh(root, new THREE.SphereGeometry(0.32, 14, 10), snow, V3(-61.2, 0.34, -59.3), V3(1, 0.95, 1))
  addMesh(root, new THREE.SphereGeometry(0.23, 14, 10), snow, V3(-61.2, 0.72, -59.3))
  addMesh(root, new THREE.SphereGeometry(0.17, 12, 8), snow, V3(-61.2, 1.01, -59.3))
  addMesh(root, new THREE.TorusGeometry(0.16, 0.035, 6, 16), scarf, V3(-61.2, 0.9, -59.3), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  addCylinder(root, dark, -61.2, 1.2, -59.3, 0.13, 0.16, 0.12, 10)
  for (const x of [-61.26, -61.14]) addMesh(root, new THREE.SphereGeometry(0.015, 6, 4), dark, V3(x, 1.04, -59.15)).castShadow = false
  registerCollider(-61.2, -59.3, 0.36, 'structure', 0.45, 1.35)

  for (const [x, z, scaleX, scaleY, scaleZ] of [
    [-61.0, -63.0, 1.2, 0.18, 0.65], [-68.7, -62.0, 1.3, 0.16, 0.7], [-65.2, -68.7, 1.6, 0.2, 0.72],
  ] as const) {
    addMesh(root, new THREE.SphereGeometry(1, 14, 8), snow, V3(x, scaleY * 0.6, z), V3(scaleX, scaleY, scaleZ))
  }

  makeBench(root, -62.0, -62.0, Math.PI, false, true)
  makeBench(root, -64.7, -68.0, 0.25, false, true)
  makeSign(root, 'WINTER HOT SPRING', -60.5, -56.8, -Math.PI / 2)

  const particleTexture = createWinterSoftTexture()
  const steamPositions = new Float32Array(56 * 3)
  for (let index = 0; index < 56; index++) {
    steamPositions[index * 3] = poolX + (pseudoRandom(index + 4701) - 0.5) * 2.5
    steamPositions[index * 3 + 1] = 0.2 + pseudoRandom(index + 4801) * 1.9
    steamPositions[index * 3 + 2] = poolZ + (pseudoRandom(index + 4901) - 0.5) * 1.8
  }
  const steamGeometry = new THREE.BufferGeometry()
  steamGeometry.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3))
  const steam = new THREE.Points(steamGeometry, new THREE.PointsMaterial({
    color: '#f0f5ff',
    map: particleTexture,
    size: 0.62,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    alphaTest: 0.02,
  }))
  steam.name = 'winter-hot-spring-steam'
  root.add(steam)

  const snowPositions = new Float32Array(140 * 3)
  for (let index = 0; index < 140; index++) {
    snowPositions[index * 3] = centerX + (pseudoRandom(index + 5001) - 0.5) * 15
    snowPositions[index * 3 + 1] = 0.5 + pseudoRandom(index + 5101) * 6.5
    snowPositions[index * 3 + 2] = centerZ + (pseudoRandom(index + 5201) - 0.5) * 11
  }
  const snowGeometry = new THREE.BufferGeometry()
  snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3))
  const snowParticles = new THREE.Points(snowGeometry, new THREE.PointsMaterial({
    color: '#f7fbff',
    map: particleTexture,
    size: 0.13,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    alphaTest: 0.02,
  }))
  snowParticles.name = 'winter-hot-spring-snow'
  root.add(snowParticles)

  return {
    audit: {
      springs: 1,
      lanterns,
      steamParticles: 56,
      snowParticles: 140,
      snowDrifts: 3,
      plumTrees: plum ? 1 : 0,
      snowPines: 2,
    },
    water,
    steam,
    snow: snowParticles,
  }
}

interface SakuraWatersideMaterials {
  path: THREE.Material
  wood: THREE.Material
  lampLights: THREE.PointLight[]
  interactive?: WorldInteractiveProps
}

interface SakuraWatersideResult {
  audit: SakuraWatersideAudit
  water: THREE.MeshStandardMaterial
  petals: THREE.Points
}

function createSakuraBlossomGeometry() {
  const petals: THREE.BufferGeometry[] = []
  for (let petal = 0; petal < 5; petal++) {
    const angle = petal / 5 * Math.PI * 2
    const geometry = new THREE.CircleGeometry(0.06, 8)
    geometry.scale(0.72, 1.15, 1)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(Math.cos(angle) * 0.055, 0.018, Math.sin(angle) * 0.055)
    geometry.rotateY(-angle)
    petals.push(geometry)
  }
  return mergeGeometries(petals, false)
}

function makeSakuraWatersideRoom(root: THREE.Group, materials: SakuraWatersideMaterials): SakuraWatersideResult {
  const build = activeBuild
  if (!build) throw new Error('Sakura Waterside Room requires an active world build context')
  const centerX = 64
  const centerZ = -28
  const streamPoints: Array<[number, number]> = [[57, -25.6], [60, -25.2], [63, -25.4], [66, -25.8], [69, -26.2], [72, -25.7]]
  const water = new THREE.MeshStandardMaterial({
    color: '#4e9fac',
    roughness: 0.17,
    metalness: 0.12,
    bumpMap: build.textures.waterBump,
    bumpScale: 0.07,
    roughnessMap: build.textures.waterBump,
    emissive: '#183e46',
    emissiveIntensity: 0.1,
    side: THREE.DoubleSide,
  })
  applyStorybookWater(water, { tint: '#4e9fac', highlight: '#ffe4ec', detailRepeat: [2.5, 3.6] })
  const warm = new THREE.MeshStandardMaterial({ color: '#ffe0b5', emissive: '#ffbd68', emissiveIntensity: 0.45, roughness: 0.4 })
  warm.userData.preservePbr = true
  if (materials.interactive) materials.interactive.sakuraGlowMaterial = warm
  const blossomMaterial = new THREE.MeshBasicMaterial({
    color: '#ffffff',
  })
  const roof = build.stoneMaterial.clone()
  roof.name = 'sakura-house-slate-roof'
  roof.color.set('#6a7b85')
  roof.roughness = 0.82
  roof.emissive.set('#151d20')
  roof.emissiveIntensity = 0.18
  const roofTiles = roof.clone()
  roofTiles.name = 'sakura-house-raised-slate-tiles'
  roofTiles.color.set('#81939c')
  roofTiles.roughness = 0.76
  const sakuraFoliage = standardMaterial('#5f7f5b', 0.92)
  const sakuraBlossom = standardMaterial('#f1aac0', 0.86)
  const blossomGeometry = createSakuraBlossomGeometry()

  addSmoothPathRibbon(root, materials.path, [[56, 8], [59, 0], [61, -8], [62, -14], [63, -18.5]], 3)
  const stream = addSmoothPathRibbon(root, water, streamPoints, 3.15, 0.065)
  stream.name = 'sakura-stream-surface'

  const treeData = [
    [60.1, -31.0, 0.96], [67.9, -30.8, 1.04], [59.8, -22.2, 0.78], [68.3, -22.0, 0.84],
  ] as const
  const blossomMatrices: THREE.Matrix4[] = []
  const blossomColors: THREE.Color[] = []
  const dummy = new THREE.Object3D()
  const palette = ['#fff4f7', '#ffd4e1', '#f8b8cb', '#ef9eb8']
  const treeRoot = build.ambientTreeRoot
  treeData.forEach(([x, z, scale], treeIndex) => {
    addCylinder(treeRoot, build.barkMaterial, x, 2.15 * scale, z, 0.14 * scale, 0.24 * scale, 4.3 * scale, 12)
    for (let branch = 0; branch < 5; branch++) {
      const angle = branch / 5 * Math.PI * 2 + treeIndex * 0.4
      addBeamBetween(
        treeRoot,
        build.barkMaterial,
        V3(x, 2.3 * scale, z),
        V3(x + Math.cos(angle) * 1.35 * scale, (3.6 + branch % 2 * 0.35) * scale, z + Math.sin(angle) * 1.35 * scale),
        0.065 * scale,
        8,
      )
    }
    registerCollider(x, z, 0.31 * scale, 'tree', 1.7 * scale, 5.1 * scale)
    build.ambientTreeAnchors.push({
      x,
      z,
      height: 5.3 * scale,
      rotation: pseudoRandom(x * 1.73 + z * 2.91 + 8101) * Math.PI * 2,
      phase: pseudoRandom(x * 2.29 + z * 3.77 + 8111) * Math.PI * 2,
      tone: treeIndex % 3,
      season: 3,
    })
    for (let blossom = 0; blossom < 80; blossom++) {
      const ring = Math.floor(blossom / 28)
      const angle = pseudoRandom(blossom + treeIndex * 311 + 5401) * Math.PI * 2
      const radius = (0.45 + Math.sqrt(pseudoRandom(blossom + treeIndex * 317 + 5501)) * (1.65 + ring * 0.25)) * scale
      const height = (3.45 + ring * 0.48 + (pseudoRandom(blossom + treeIndex * 331 + 5601) - 0.5) * 0.72) * scale
      dummy.position.set(x + Math.cos(angle) * radius, height, z + Math.sin(angle) * radius * 0.86)
      dummy.rotation.set(pseudoRandom(blossom + treeIndex * 337 + 5701) * 0.8, angle, pseudoRandom(blossom + treeIndex * 347 + 5801) * 0.7)
      dummy.scale.setScalar((0.8 + pseudoRandom(blossom + treeIndex * 349 + 5901) * 0.55) * scale)
      dummy.updateMatrix()
      blossomMatrices.push(dummy.matrix.clone())
      blossomColors.push(new THREE.Color(palette[(blossom + treeIndex) % palette.length]))
    }
  })
  const blossoms = new THREE.InstancedMesh(blossomGeometry, blossomMaterial, blossomMatrices.length)
  blossomMatrices.forEach((matrix, index) => {
    blossoms.setMatrixAt(index, matrix)
    blossoms.setColorAt(index, blossomColors[index])
  })
  blossoms.name = 'sakura-instanced-blossoms'
  blossoms.castShadow = false
  blossoms.receiveShadow = false
  blossoms.frustumCulled = false
  blossoms.computeBoundingSphere()
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true
  root.add(blossoms)

  const house = new THREE.Group()
  house.name = 'sakura-waterside-house'
  house.position.set(64, 0, -31.2)
  root.add(house)
  addBox(house, build.stoneMaterial, 0, 0.1, 0, 6.3, 0.2, 4.2)
  addStoneFooting(house, build.stoneMaterial, 6.15, 4.1, 0.2, 11201, 0.13)
  addBox(house, build.woodMaterial, 0, 1.5, 0, 5.9, 2.7, 3.8)
  addBox(house, materials.wood, 0, 3.16, 1.91, 5.92, 0.72, 0.16)
  addBox(house, materials.wood, 0, 2.87, 2.0, 6.08, 0.16, 0.24)
  addBox(house, warm, 0, 1.4, 1.92, 3.8, 1.7, 0.06)
  const sakuraLeftShoji = new THREE.Group()
  sakuraLeftShoji.name = 'sakura-shoji-left'
  sakuraLeftShoji.userData.keepDynamic = true
  const sakuraRightShoji = new THREE.Group()
  sakuraRightShoji.name = 'sakura-shoji-right'
  sakuraRightShoji.userData.keepDynamic = true
  house.add(sakuraLeftShoji, sakuraRightShoji)
  for (const [panel, x] of [[sakuraLeftShoji, -1.9], [sakuraLeftShoji, -0.95], [sakuraLeftShoji, 0], [sakuraRightShoji, 0.95], [sakuraRightShoji, 1.9]] as const) {
    addBox(panel, materials.wood, x, 1.4, 1.97, 0.065, 1.75, 0.05)
  }
  for (const y of [0.58, 1.16, 1.74, 2.25]) {
    addBox(sakuraLeftShoji, materials.wood, -0.95, y, 1.97, 1.95, 0.055, 0.05)
    addBox(sakuraRightShoji, materials.wood, 0.95, y, 1.97, 1.95, 0.055, 0.05)
  }
  if (materials.interactive) materials.interactive.sakuraShojiDoors.push(sakuraLeftShoji, sakuraRightShoji)
  for (const side of [-1, 1]) {
    const roofAssembly = new THREE.Group()
    roofAssembly.position.set(0, 3.08, side * 0.93)
    roofAssembly.rotation.x = -side * 0.48
    house.add(roofAssembly)
    const roofPanel = addMesh(roofAssembly, new THREE.BoxGeometry(6.6, 0.15, 2.55), roof, V3(0, 0, 0))
    roofPanel.castShadow = true
    addRoofShingleField(roofAssembly, roofTiles, 6.55, 2.5, 7, 14, side > 0 ? 11301 : 11401, 0.09)
  }
  addMesh(house, new THREE.CylinderGeometry(0.1, 0.1, 6.5, 8), roof, V3(0, 3.62, 0), undefined, new THREE.Euler(0, 0, Math.PI / 2))
  addCylinder(house, roof, 0, 3.72, 0, 0.1, 0.12, 6.72, 10).rotation.z = Math.PI / 2
  addCylinder(house, materials.wood, 0, 2.91, 2.03, 0.046, 0.046, 6.55, 10).rotation.z = Math.PI / 2
  addCylinder(house, materials.wood, -3.28, 1.48, 2.03, 0.036, 0.044, 2.88, 10)
  for (const x of [-2.65, 0, 2.65]) addBox(house, materials.wood, x, 2.88, 1.82, 0.12, 0.48, 0.12)
  for (let plank = 0; plank < 10; plank++) addBox(house, materials.wood, 0, 0.18, 2.25 + plank * 0.19, 6.55, 0.1, 0.18)
  for (const x of [-3.18, 3.18]) {
    for (const z of [2.25, 3.65]) addBox(house, materials.wood, x, 0.62, z, 0.1, 0.95, 0.1)
    addBox(house, materials.wood, x, 1.17, 2.95, 0.1, 0.1, 1.45)
  }
  addMesh(house, new THREE.TorusGeometry(0.58, 0.055, 8, 28), materials.wood, V3(-1.9, 1.75, 2.04))
  addMesh(house, new THREE.CircleGeometry(0.51, 28), warm, V3(-1.9, 1.75, 2.0))
  addWindowPlanter(house, materials.wood, sakuraFoliage, sakuraBlossom, 0.85, 0.64, 1.86, 4.15, 11501)
  for (const x of [-3.25, 3.25]) addCylinder(house, materials.wood, x, 1.42, 2.02, 0.045, 0.055, 2.72, 8)
  for (const x of [-1.85, 1.85]) {
    addCylinder(house, materials.wood, x, 2.63, 2.1, 0.018, 0.018, 0.3, 6)
    addCylinder(house, warm, x, 2.43, 2.1, 0.1, 0.14, 0.22, 8)
    addCylinder(house, materials.wood, x, 2.29, 2.1, 0.14, 0.14, 0.045, 8)
  }
  registerCollider(64, -31.2, 2.9, 'structure', 3.2, 4.0)
  settleFoundation(root, house, 0, house.name)

  for (let plank = 0; plank < 13; plank++) {
    addBox(root, materials.wood, 64, 0.09 + Math.sin(plank / 12 * Math.PI) * 0.1, -23.8 - plank * 0.32, 2.3, 0.09, 0.3)
  }
  for (const side of [-1, 1]) {
    for (const z of [-24.1, -25.0, -25.9, -26.8]) addBox(root, materials.wood, 64 + side * 1.12, 0.56, z, 0.08, 0.92, 0.08)
    for (const y of [0.48, 0.88]) {
      const points = Array.from({ length: 9 }, (_, index) => {
        const z = -23.8 - index / 8 * 3.9
        return V3(64 + side * 1.12, y + Math.sin(index / 8 * Math.PI) * 0.12, z)
      })
      addMesh(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, 0.035, 6, false), materials.wood, V3(0, 0, 0))
    }
  }

  for (const [x, z, scale, withLight] of [[60.5, -28.25, 0.85, false], [68.0, -27.2, 0.78, false]] as const) {
    addCylinder(root, build.stoneMaterial, x, 0.16, z, 0.42, 0.48, 0.3, 8)
    addCylinder(root, build.stoneMaterial, x, 0.58, z, 0.16, 0.2, 0.5, 8)
    addCylinder(root, warm, x, 0.98, z, 0.26, 0.24, 0.32, 6)
    addMesh(root, new THREE.ConeGeometry(0.52, 0.28, 6), roof, V3(x, 1.27, z), V3(scale, 1, scale))
    if (withLight) {
      const light = new THREE.PointLight('#ffc07b', 0.7, 6, 1.7)
      light.position.set(x, 1.0, z)
      root.add(light)
      materials.lampLights.push(light)
    }
    registerCollider(x, z, 0.42 * scale, 'structure', 0.5 * scale, 1.65 * scale)
  }

  for (let rock = 0; rock < 14; rock++) {
    const t = rock / 13
    const x = 57.5 + t * 13.5
    const z = -25.5 - Math.sin(t * Math.PI) * 0.55
    const side = rock % 2 ? 1 : -1
    if (Math.abs(x - 64) < 2.0) continue
    makeRock(root, x, z + side * 1.85, 0.32 + (rock % 3) * 0.06, 0.24, 0.3, rock * 0.7, 6100 + rock)
  }

  makeBench(root, 60.2, -22.1, Math.PI, false, true)
  makeBench(root, 66.5, -22.6, Math.PI, false, true)
  makeSign(root, 'SAKURA WATERSIDE', 59.0, -19.1, -Math.PI / 2)

  const groundPositions = new Float32Array(160 * 3)
  for (let index = 0; index < 160; index++) {
    const angle = pseudoRandom(index + 6301) * Math.PI * 2
    const radius = 1.2 + Math.sqrt(pseudoRandom(index + 6401)) * 7.4
    groundPositions[index * 3] = centerX + Math.cos(angle) * radius
    groundPositions[index * 3 + 1] = 0.055 + pseudoRandom(index + 6501) * 0.015
    groundPositions[index * 3 + 2] = centerZ + Math.sin(angle) * radius * 0.78
  }
  const petalTexture = createWinterSoftTexture()
  const groundGeometry = new THREE.BufferGeometry()
  groundGeometry.setAttribute('position', new THREE.BufferAttribute(groundPositions, 3))
  const groundPetals = new THREE.Points(groundGeometry, new THREE.PointsMaterial({
    color: '#f1aec1',
    map: petalTexture,
    size: 0.085,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    alphaTest: 0.02,
  }))
  groundPetals.name = 'sakura-ground-petals'
  root.add(groundPetals)

  const fallingPositions = new Float32Array(80 * 3)
  for (let index = 0; index < 80; index++) {
    fallingPositions[index * 3] = centerX + (pseudoRandom(index + 6601) - 0.5) * 14
    fallingPositions[index * 3 + 1] = 0.4 + pseudoRandom(index + 6701) * 5.5
    fallingPositions[index * 3 + 2] = centerZ + (pseudoRandom(index + 6801) - 0.5) * 11
  }
  const fallingGeometry = new THREE.BufferGeometry()
  fallingGeometry.setAttribute('position', new THREE.BufferAttribute(fallingPositions, 3))
  const fallingPetals = new THREE.Points(fallingGeometry, new THREE.PointsMaterial({
    color: '#f5bed0',
    map: petalTexture,
    size: 0.14,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    alphaTest: 0.02,
  }))
  fallingPetals.name = 'sakura-falling-petals'
  root.add(fallingPetals)

  let streamColliders = 0
  const streamCurve = new THREE.CatmullRomCurve3(streamPoints.map(([x, z]) => V3(x, 0, z)), false, 'centripetal')
  for (let index = 0; index <= 16; index++) {
    const point = streamCurve.getPoint(index / 16)
    if (Math.abs(point.x - 64) < 1.8) continue
    registerCollider(point.x, point.z, 1.55, 'water', 1.7, 0.25)
    streamColliders++
  }

  return {
    audit: {
      house: 1,
      sakuraTrees: treeData.length,
      blossomInstances: blossomMatrices.length,
      groundPetals: 160,
      fallingPetals: 80,
      streamColliders,
      lanterns: 2,
    },
    water,
    petals: fallingPetals,
  }
}

export function buildWorldEnvironment(scene: THREE.Scene, options?: { skipZoneMerge?: boolean }): WorldEnvironment {
  const skipZoneMerge = Boolean(options?.skipZoneMerge)
  const root = new THREE.Group()
  root.name = 'world-environment'
  scene.add(root)

  const textures = getWorldTextures()
  const windUniforms: WindUniforms[] = []
  const leafMaterials = ['#b7db8a', '#9ecc76', '#c8e094'].map((color, index) => {
    const material = new THREE.MeshStandardMaterial({
      map: textures.leaves,
      color,
      roughness: 0.88,
      alphaTest: 0.24,
      alphaToCoverage: false,
      side: THREE.DoubleSide,
      transparent: false,
      emissive: '#344c2c',
      emissiveIntensity: 0.2,
    })
    withSurfaceDetail(material, 'granular', [3, 3], 0.16, 75 + index)
    addFoliageWind(material, 0.022, windUniforms)
    return material
  })
  const leafCoreMaterials = ['#476b43', '#50754a', '#5d7b4b'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }))
  const grassTuftMaterial = withSurfaceDetail(new THREE.MeshStandardMaterial({
    map: textures.grassBlades,
    color: '#f1f7dc',
    roughness: 0.98,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    emissive: '#637f43',
    emissiveIntensity: 0.28,
  }), 'granular', [8, 8], 0.18, 71)
  addFoliageWind(grassTuftMaterial, 0.035, windUniforms)
  const grass = new THREE.MeshStandardMaterial({
    map: textures.grass,
    bumpMap: textures.grass,
    bumpScale: 0.055,
    normalMap: getSurfaceNormalTexture('granular', [72, 72], 43),
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: '#e3eccb',
    roughness: 1,
  })
  const grassDark = grass.clone()
  grassDark.color.set('#d0ddb7')
  const path = new THREE.MeshStandardMaterial({
    map: textures.path,
    bumpMap: textures.path,
    bumpScale: 0.045,
    normalMap: getSurfaceNormalTexture('granular', [34, 34], 47),
    normalScale: new THREE.Vector2(0.3, 0.3),
    color: '#f0e4cf',
    roughness: 1,
  })
  const stone = new THREE.MeshStandardMaterial({
    map: textures.stone,
    bumpMap: textures.stone,
    bumpScale: 0.09,
    normalMap: getSurfaceNormalTexture('stone', [18, 18], 53),
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: '#d8d6cb',
    roughness: 0.94,
  })
  const cream = standardMaterial('#f0e2c5', 0.92)
  const wood = new THREE.MeshStandardMaterial({
    map: textures.wood,
    bumpMap: textures.wood,
    bumpScale: 0.05,
    normalMap: getSurfaceNormalTexture('wood', [12, 12], 59),
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: '#d6b99a',
    roughness: 0.91,
  })
  const barkMaterial = new THREE.MeshStandardMaterial({
    map: textures.bark,
    bumpMap: textures.bark,
    bumpScale: 0.14,
    normalMap: getSurfaceNormalTexture('bark', [14, 14], 61),
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: '#c3a080',
    roughness: 1,
  })
  grass.userData.surfaceDetail = 'granular'
  grass.userData.surfaceSlot = 'grass'
  path.userData.surfaceDetail = 'granular'
  path.userData.surfaceSlot = 'path'
  stone.userData.surfaceDetail = 'stone'
  stone.userData.surfaceSlot = 'stone'
  wood.userData.surfaceDetail = 'wood'
  wood.userData.surfaceSlot = 'wood'
  barkMaterial.userData.surfaceDetail = 'bark'
  barkMaterial.userData.surfaceSlot = 'bark'
  const fountainStone = stone
  const darkLeaf = standardMaterial('#547b5d', 0.95)
  const pink = standardMaterial('#d2a69c', 0.9)
  const gold = standardMaterial('#d7b26e', 0.75, 0.08)
  const waterMat = new THREE.MeshStandardMaterial({
    name: 'water-surface',
    color: '#4f9ca6',
    roughness: 0.18,
    metalness: 0.02,
    bumpMap: textures.waterBump,
    bumpScale: 0.095,
    roughnessMap: textures.waterBump,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  applyStorybookWater(waterMat, { tint: '#4f9ca6', highlight: '#e1fff7', detailRepeat: [2.9, 4.1] })
  waterMat.userData.preservePbr = true
  waterMat.userData.waterDepthLayer = true
  const shoreFoamMaterial = new THREE.MeshBasicMaterial({
    color: '#e9ffff',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const shoreFoam: THREE.Mesh[] = []
  const waterRipples: THREE.Mesh[] = []
  const ambientTreeRoot = new THREE.Group()
  ambientTreeRoot.name = 'ambient-tree-procedural-fallback'
  root.add(ambientTreeRoot)
  const build: WorldBuildContext = {
    textures,
    colliders: [],
    surfaces: [],
    treeAudits: [],
    ambientTreeAnchors: [],
    foundationAudits: [],
    architectureDetails: { roofTiles: 0, roofTileBands: 0, footingBlocks: 0, windowPlanters: 0, framedSigns: 0 },
    seats: [],
    leafBuckets: [[], [], []],
    ambientLeafBuckets: [[], [], []],
    ambientTreeRoot,
    windUniforms,
    barkMaterial,
    stoneMaterial: stone,
    woodMaterial: wood,
    leafMaterials,
    leafCoreMaterials,
    grassTuftMaterial,
    benchMetalMaterial: standardMaterial('#3f504b', 0.55, 0.15),
    benchCushionMaterial: withSurfaceDetail(standardMaterial('#708878', 0.94), 'fabric', [3, 3], 0.24, 89),
    grassMaterial: grass,
    grassDarkMaterial: grassDark,
  }
  activeBuild = build

  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color('#6ca8c4') },
      horizonColor: { value: new THREE.Color('#eef2dd') },
      sunColor: { value: new THREE.Color('#fff2c6') },
    },
    vertexShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      varying vec3 vSkyColor;
      void main() {
        vec3 direction = normalize(position);
        float h = clamp(direction.y, 0.0, 1.0);
        float blend = smoothstep(-0.04, 0.68, direction.y);
        vec3 midSky = mix(horizonColor, topColor, 0.42);
        vec3 baseSky = mix(horizonColor, midSky, smoothstep(0.0, 0.24, h));
        baseSky = mix(baseSky, topColor, smoothstep(0.18, 0.78, h));
        vec3 sunDir = normalize(vec3(-0.42, 0.32, 0.62));
        float sunDot = max(0.0, dot(direction, sunDir));
        float halo = pow(sunDot, 7.0) * 0.24 + pow(sunDot, 48.0) * 0.42;
        float warmBand = exp(-abs(direction.y - 0.03) * 14.0) * 0.14;
        vSkyColor = mix(baseSky, mix(horizonColor, topColor, blend), 0.2) + sunColor * (halo + warmBand);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vSkyColor;
      void main() {
        gl_FragColor = vec4(vSkyColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const sky = addMesh(root, new THREE.SphereGeometry(198, 42, 26), skyMaterial, V3(0, 0, 0))
  sky.castShadow = false
  sky.receiveShadow = false
  sky.renderOrder = -20

  addCircle(root, grass, 0, 0, 0, WORLD_BOUNDS + 48, 256)
  addCircle(root, grassDark, -15, 0.008, 10, 7, 48)
  addCircle(root, grassDark, 14, 0.008, 8, 6, 48)
  addCircle(root, grassDark, -10.7, 0.009, -2.2, 6, 48)
  addCircle(root, flatMaterial('#d9bac7', 0.26), -21, 0.012, 20, 6.2, 48)
  addCircle(root, flatMaterial('#d9bb88', 0.22), 21, 0.012, -17, 6.1, 48)
  addCircle(root, flatMaterial('#c3d2b5', 0.28), 20, 0.012, 19, 6.2, 48)
  addCircle(root, flatMaterial('#b5d7d7', 0.3), -21, 0.012, -18, 6.2, 48)
  addCircle(root, flatMaterial('#d7dda9', 0.24), 2, 0.01, 56, 9.5, 64)
  addCircle(root, flatMaterial('#cbb8d4', 0.25), -56, 0.01, 4, 9.2, 64)
  addCircle(root, flatMaterial('#d9c7a7', 0.25), 56, 0.01, 8, 9.1, 64)
  addCircle(root, flatMaterial('#b6d9dc', 0.24), 24, 0.01, -58, 9.7, 64)

  // Wider, curved paths replace the old rectangular block layout.
  addPathRibbon(root, path, [[0, 14], [0, 10], [0, 6], [0, 0], [0, -8], [0, -14]], 4.2)
  addPathRibbon(root, path, [[0, 4], [-5, 3], [-11, -2], [-16, -8], [-21, -18]], 3.3)
  addPathRibbon(root, path, [[0, 3], [6, 1], [12, -3], [17, -10], [21, -17]], 3.3)
  addPathRibbon(root, path, [[6, 6], [10, 7], [15, 9], [20, 19]], 3.1)
  addPathRibbon(root, path, [[-6, 8], [-11, 9], [-15, 10], [-21, 20]], 3.1)
  addPathRibbon(root, path, [[0, 11], [0, 14]], 3.5)
  addPathRibbon(root, path, [[0, -14], [0, -26], [0, -43]], 3.7)
  addPathRibbon(root, path, [[-15, 10], [-25, 20], [-38, 36]], 3.2)
  addPathRibbon(root, path, [[15, 9], [25, 20], [39, 35]], 3.2)
  addPathRibbon(root, path, [[-21, -18], [-28, -27], [-38, -36]], 3.2)
  addPathRibbon(root, path, [[0, 14], [0, 28], [2, 43], [2, 56]], 3.8)
  addPathRibbon(root, path, [[-21, 20], [-34, 16], [-47, 9], [-56, 4]], 3.4)
  addPathRibbon(root, path, [[20, 19], [33, 18], [46, 13], [56, 8]], 3.4)
  addPathRibbon(root, path, [[0, -43], [8, -48], [17, -54], [24, -58]], 3.5)
  addPathRibbon(root, path, [[-38, 36], [-44, 24], [-52, 12], [-56, 4]], 3.1)
  addPathRibbon(root, path, [[39, 35], [48, 25], [54, 16], [56, 8]], 3.1)
  addPathRibbon(root, path, [[-38, -36], [-15, -45], [5, -51], [24, -58]], 3.0)
  addPathRibbon(root, path, [[2, 56], [18, 48], [30, 40], [39, 35]], 3.0)
  addPathRibbon(root, path, [[2, 56], [-16, 61], [-38, 64], [-58, 65], [-68, 65]], 3.2)
  addPathRibbon(root, path, [[24, -58], [40, -62], [56, -64], [67, -64]], 3.2)
  addGroundDensity(root)

  // Welcome plaza with warm stone medallion paving & lantern bollards.
  addCircle(root, stone, 0, 0.035, 6.5, 6.5, 64)
  addCircle(root, flatMaterial('#ede0c8', 0.78), 0, 0.046, 6.5, 5.65, 64)
  addMesh(
    root,
    new THREE.RingGeometry(4.65, 4.95, 64),
    flatMaterial('#d9c4a2', 0.72),
    V3(0, 0.05, 6.5),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  ).castShadow = false
  addMesh(
    root,
    new THREE.RingGeometry(2.92, 3.25, 64),
    flatMaterial('#e2d2b5', 0.7),
    V3(0, 0.052, 0),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  ).castShadow = false
  const plazaLanternGlow = new THREE.MeshStandardMaterial({
    color: '#fff6d8',
    emissive: '#ffd584',
    emissiveIntensity: 0.95,
    roughness: 0.25,
  })
  const plazaBrass = standardMaterial('#cfa862', 0.42, 0.45)
  const plazaBlossomPink = standardMaterial('#f0a8b4', 0.88)
  const plazaBlossomCream = standardMaterial('#f9e7b8', 0.88)
  const plazaVineLeaf = standardMaterial('#628a54', 0.88)

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 + Math.PI / 12
    const bx = Math.cos(angle) * 6.05
    const bz = 6.5 + Math.sin(angle) * 6.05
    // Keep the north/south walking lanes completely clear
    if (Math.abs(bx) < 2.2) continue
    addCylinder(root, stone, bx, 0.22, bz, 0.14, 0.19, 0.44, 10)
    addCylinder(root, plazaBrass, bx, 0.47, bz, 0.16, 0.14, 0.06, 10)
    addCylinder(root, plazaLanternGlow, bx, 0.57, bz, 0.1, 0.11, 0.16, 10).castShadow = false
    addMesh(root, new THREE.ConeGeometry(0.17, 0.13, 8), plazaBrass, V3(bx, 0.71, bz))
  }

  // Storybook floral pergola archways framing the main paths radiating from the central fountain.
  const addFloralPergolaArch = (ax: number, az: number, yaw: number) => {
    const archGroup = new THREE.Group()
    archGroup.position.set(ax, 0, az)
    archGroup.rotation.y = yaw
    const span = 2.35 // 4.7m total clear width for effortless walking
    const postH = 2.75
    const archR = span
    const ivyLeafGeometry = new THREE.DodecahedronGeometry(0.13, 1)
    const blossomGeometry = new THREE.SphereGeometry(0.06, 8, 6)
    for (const side of [-1, 1]) {
      const px = side * span
      // Stone plinth base + twin timber posts + trellis bars
      addBox(archGroup, stone, px, 0.22, 0, 0.52, 0.44, 0.72)
      addBox(archGroup, wood, px, postH / 2 + 0.2, -0.22, 0.16, postH, 0.16)
      addBox(archGroup, wood, px, postH / 2 + 0.2, 0.22, 0.16, postH, 0.16)
      for (let rung = 0; rung < 4; rung++) {
        addBox(archGroup, wood, px, 0.75 + rung * 0.55, 0, 0.08, 0.07, 0.44)
      }
      // Lush climbing ivy & pastel blooms around the pillar base
      for (let c = 0; c < 4; c++) {
        const ly = 0.7 + c * 0.58
        addMesh(
          archGroup,
          ivyLeafGeometry,
          plazaVineLeaf,
          V3(px + side * 0.08, ly, (c % 2 ? 1 : -1) * 0.18),
          V3(1.35, 0.8, 1.15),
        )
        addMesh(
          archGroup,
          blossomGeometry,
          c % 2 ? plazaBlossomPink : plazaBlossomCream,
          V3(px - side * 0.06, ly + 0.08, (c % 2 ? -1 : 1) * 0.22),
        )
      }
      const worldX = ax + Math.cos(yaw) * px
      const worldZ = az - Math.sin(yaw) * px
      registerCollider(worldX, worldZ, 0.28, 'structure', 0.38, postH + 0.7)
    }
    // Dual curved wooden arch ribs + cross-rafters overhead
    for (const rz of [-0.22, 0.22]) {
      const archCurve = new THREE.CatmullRomCurve3([
        V3(-span, postH + 0.18, rz),
        V3(-span * 0.72, postH + 1.12, rz),
        V3(0, postH + 1.48, rz),
        V3(span * 0.72, postH + 1.12, rz),
        V3(span, postH + 0.18, rz),
      ])
      addMesh(archGroup, new THREE.TubeGeometry(archCurve, 28, 0.065, 10, false), wood, V3(0, 0, 0))
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 8
      const theta = Math.PI * (1 - t)
      const rx = Math.cos(theta) * archR * 0.96
      const ry = postH + 0.22 + Math.sin(theta) * 1.32
      addBox(archGroup, wood, rx, ry, 0, 0.09, 0.07, 0.78, 0)
      if (i > 0 && i < 8) {
        addMesh(
          archGroup,
          ivyLeafGeometry,
          plazaVineLeaf,
          V3(rx, ry + 0.14, (i % 2 ? 0.24 : -0.24)),
          V3(1.35, 0.8, 1.1),
        )
        addMesh(
          archGroup,
          blossomGeometry,
          i % 2 ? plazaBlossomPink : plazaBlossomCream,
          V3(rx, ry + 0.22, (i % 2 ? -0.2 : 0.2)),
        )
      }
    }
    // Hanging warm fairy lantern bulbs draped along the inner arch
    for (let i = 1; i <= 5; i++) {
      const t = i / 6
      const theta = Math.PI * (1 - t)
      const lx = Math.cos(theta) * (archR * 0.86)
      const ly = postH + 0.08 + Math.sin(theta) * 1.12
      const bulb = addMesh(archGroup, new THREE.SphereGeometry(0.075, 10, 8), plazaLanternGlow, V3(lx, ly, 0))
      bulb.castShadow = false
    }
    root.add(archGroup)
  }

  addFloralPergolaArch(0, -8.8, 0)
  addFloralPergolaArch(-8.8, -0.4, Math.PI / 2)
  addFloralPergolaArch(8.8, -0.4, Math.PI / 2)

  // Sculpted central fountain with stepped plinth, urn finials, lotus pool & silky water arcs.
  addCylinder(root, stone, 0, 0.055, 0, 3.08, 3.16, 0.11, 32)
  addCircle(root, fountainStone, 0, 0.112, 0, 2.86, 64)
  addCylinder(root, fountainStone, 0, 0.27, 0, 2.74, 2.82, 0.34, 64)
  addMesh(
    root,
    new THREE.TorusGeometry(2.74, 0.075, 10, 48),
    fountainStone,
    V3(0, 0.44, 0),
    undefined,
    new THREE.Euler(Math.PI / 2, 0, 0),
  )
  addMesh(
    root,
    new THREE.CylinderGeometry(2.24, 2.24, 0.28, 64, 1, true),
    fountainStone,
    V3(0, 0.31, 0),
  )
  addMesh(
    root,
    new THREE.RingGeometry(2.22, 2.74, 64),
    fountainStone,
    V3(0, 0.445, 0),
    undefined,
    new THREE.Euler(-Math.PI / 2, 0, 0),
  )
  // 8 decorative carved stone urn finials with brass spouts around the outer fountain coping
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const ux = Math.cos(a) * 2.52
    const uz = Math.sin(a) * 2.52
    addCylinder(root, fountainStone, ux, 0.54, uz, 0.13, 0.16, 0.18, 12)
    addMesh(root, new THREE.SphereGeometry(0.11, 12, 8), fountainStone, V3(ux, 0.68, uz), V3(1, 0.82, 1))
    addMesh(root, new THREE.SphereGeometry(0.05, 10, 8), plazaBrass, V3(ux, 0.78, uz))
  }
  addCircle(root, waterMat, 0, 0.448, 0, 2.22, 64)
  shoreFoam.push(addShoreFoamRing(root, shoreFoamMaterial, 0, 0.452, 0, 2.18, 0.28))
  // Floating lily pads & pastel lotus blooms inside the fountain pool
  for (const [lx, lz, lr, hasFlower] of [
    [1.38, 0.62, 0.22, true],
    [1.62, 0.32, 0.16, false],
    [-1.44, -0.58, 0.21, true],
    [-1.18, -0.92, 0.15, false],
    [0.52, -1.52, 0.19, true],
    [-0.78, 1.38, 0.18, false],
  ] as const) {
    const pad = addCircle(root, plazaVineLeaf, lx, 0.458, lz, lr, 18)
    pad.castShadow = false
    if (hasFlower) {
      addMesh(root, new THREE.SphereGeometry(0.075, 10, 8), plazaBlossomPink, V3(lx, 0.495, lz), V3(1.15, 0.72, 1.15))
      addMesh(root, new THREE.SphereGeometry(0.036, 8, 6), plazaBlossomCream, V3(lx, 0.535, lz))
    }
  }

  registerCollider(0, 0, 2.72, 'water')
  const pedestal = [
    new THREE.Vector2(0.84, 0.12),
    new THREE.Vector2(0.76, 0.26),
    new THREE.Vector2(0.54, 0.42),
    new THREE.Vector2(0.36, 0.62),
    new THREE.Vector2(0.31, 0.84),
    new THREE.Vector2(0.46, 1.02),
    new THREE.Vector2(0.74, 1.12),
  ]
  addMesh(root, new THREE.LatheGeometry(pedestal, 48), fountainStone, V3(0, 0.34, 0))
  const upperBowl = [
    new THREE.Vector2(0.14, 1.08),
    new THREE.Vector2(0.46, 1.11),
    new THREE.Vector2(0.76, 1.2),
    new THREE.Vector2(0.86, 1.28),
    new THREE.Vector2(0.74, 1.34),
    new THREE.Vector2(0.56, 1.3),
  ]
  addMesh(root, new THREE.LatheGeometry(upperBowl, 48), fountainStone, V3(0, 0.12, 0))
  addCircle(root, waterMat, 0, 1.44, 0, 0.66, 48)
  addMesh(
    root,
    new THREE.TorusGeometry(0.83, 0.068, 12, 48),
    fountainStone,
    V3(0, 1.42, 0),
    undefined,
    new THREE.Euler(Math.PI / 2, 0, 0),
  )
  // Upper sculpted lotus finial spire
  addCylinder(root, fountainStone, 0, 1.72, 0, 0.11, 0.22, 0.56, 20)
  addMesh(root, new THREE.SphereGeometry(0.16, 16, 12), fountainStone, V3(0, 1.98, 0), V3(1, 0.72, 1))
  addCylinder(root, plazaBrass, 0, 2.15, 0, 0.055, 0.085, 0.24, 16)

  // Soft translucent multi-tier water streams & mist crown (smooth 24-segment arcs)
  const fountainStreamMaterial = new THREE.MeshBasicMaterial({
    color: '#d4f6fa',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const water = addMesh(
    root,
    new THREE.CylinderGeometry(0.025, 0.065, 0.52, 20, 6, true),
    fountainStreamMaterial,
    V3(0, 2.48, 0),
  )
  water.castShadow = false
  const jetGeometries: THREE.BufferGeometry[] = []
  // Upper crown arcs spilling into upper bowl
  for (let jetIndex = 0; jetIndex < 8; jetIndex++) {
    const angle = (jetIndex * Math.PI * 2) / 8 + 0.18
    const reach = 0.58 + (jetIndex % 2) * 0.05
    const curve = new THREE.CatmullRomCurve3([
      V3(0, 2.62, 0),
      V3(Math.cos(angle) * reach * 0.42, 2.82, Math.sin(angle) * reach * 0.42),
      V3(Math.cos(angle) * reach * 0.82, 2.15, Math.sin(angle) * reach * 0.82),
      V3(Math.cos(angle) * reach, 1.44, Math.sin(angle) * reach),
    ])
    jetGeometries.push(new THREE.TubeGeometry(curve, 22, 0.014, 6, false))
  }
  // Lower cascading arcs spilling gracefully from upper bowl rim into main pool
  for (let jetIndex = 0; jetIndex < 8; jetIndex++) {
    const angle = (jetIndex * Math.PI * 2) / 8 + Math.PI / 8
    const startR = 0.82
    const endR = 1.56
    const curve = new THREE.CatmullRomCurve3([
      V3(Math.cos(angle) * startR, 1.41, Math.sin(angle) * startR),
      V3(Math.cos(angle) * 1.18, 1.36, Math.sin(angle) * 1.18),
      V3(Math.cos(angle) * 1.45, 0.94, Math.sin(angle) * 1.45),
      V3(Math.cos(angle) * endR, 0.42, Math.sin(angle) * endR),
    ])
    jetGeometries.push(new THREE.TubeGeometry(curve, 20, 0.016, 6, false))
  }
  const fountainJetsGeometry = mergeGeometries(jetGeometries, false)
  jetGeometries.forEach(geometry => geometry.dispose())
  if (fountainJetsGeometry) {
    const jets = new THREE.Mesh(fountainJetsGeometry, fountainStreamMaterial)
    jets.castShadow = false
    jets.receiveShadow = false
    root.add(jets)
  }
  // Soft splash ripple rings on both lower water surface and upper basin
  for (const [radius, y, opacity] of [
    [1.48, 0.456, 0.26],
    [1.68, 0.456, 0.16],
    [0.52, 1.448, 0.22],
  ] as const) {
    addMesh(
      root,
      new THREE.RingGeometry(radius, radius + 0.045, 48),
      new THREE.MeshBasicMaterial({ color: '#e6fcfc', transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }),
      V3(0, y, 0),
      undefined,
      new THREE.Euler(-Math.PI / 2, 0, 0),
    ).castShadow = false
  }
  for (const [x, z, radius] of [
    [-8.5, 11.5, 1.15], [8.2, 12.2, 1.3], [-26.5, 29, 1.35], [27.5, 30, 1.25],
    [-46, -40, 1.2], [45.5, -41, 1.35], [59, 19, 1.3], [-59, 18.5, 1.25],
    [-7, -49, 1.2], [13, -55, 1.35],
  ] as const) makeRaisedPlanter(root, x, z, radius)
  for (const [x, z, radius, height] of [
    [-15, 34, 2.2, 0.52], [16, 35, 2.4, 0.58], [-35, -10, 2.1, 0.46], [35, -9, 2.3, 0.54],
    [-44, 46, 2.6, 0.62], [44, 45, 2.4, 0.56], [-61, -14, 2.2, 0.5], [61, -13, 2.5, 0.6],
  ] as const) makeMeadowMound(root, x, z, radius, height)

  // Play garden: agility hoops, tunnel and fence.
  addCircle(root, flatMaterial('#d8ad7c', 0.32), -11, 0.045, -2, 4.8, 48)
  for (const [x, z, yaw] of [[-13.1, -2.8, 0.3], [-11.3, -1.2, -0.4], [-8.9, -2.8, 0.6]]) {
    const hoop = addMesh(
      root,
      new THREE.TorusGeometry(0.82, 0.07, 12, 40),
      gold,
      V3(x, 0.9, z),
      undefined,
      new THREE.Euler(0, yaw, 0),
    )
    hoop.castShadow = true
    addBox(root, wood, x - 0.7, 0.12, z, 0.12, 0.24, 0.12)
    addBox(root, wood, x + 0.7, 0.12, z, 0.12, 0.24, 0.12)
  }
  const tunnel = addMesh(
    root,
    new THREE.CylinderGeometry(0.78, 0.95, 2.6, 24, 1, true, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#d58d68', roughness: 0.9, side: THREE.DoubleSide }),
    V3(-9, 0.9, -0.6),
    undefined,
    new THREE.Euler(0, 0.7, Math.PI / 2),
  )
  tunnel.rotation.z = Math.PI / 2
  for (const x of [-15.6, -6.3]) {
    addBox(root, wood, x, 0.42, -2, 0.12, 0.84, 6.8)
    registerLinearCollider(x, -2, 6.8, 0.22, Math.PI / 2, 'structure', 0.84)
  }
  for (const z of [-5.5, 1.3]) {
    for (const [x, length] of [[-13.9, 3.6], [-8.1, 3.6]] as const) {
      addBox(root, wood, x, 0.42, z, length, 0.84, 0.12)
      registerLinearCollider(x, z, length, 0.22, 0, 'structure', 0.84)
    }
    for (const x of [-12.1, -9.9]) {
      addBox(root, wood, x, 0.52, z, 0.16, 1.04, 0.16)
      registerCollider(x, z, 0.12, 'structure', 0.2, 1.04)
    }
  }

  // Quiet rest: canopy, beds and cushions.
  addCircle(root, flatMaterial('#c5d7b0', 0.36), 11, 0.047, -3, 4.7, 48)
  for (const x of [8.4, 10.4, 12.4]) {
    addBox(root, wood, x, 0.16, -5.6, 1.1, 0.16, 2.2)
    addMesh(root, new THREE.CapsuleGeometry(0.28, 0.9, 8, 18), pink, V3(x, 0.46, -5.6), undefined, new THREE.Euler(Math.PI / 2, 0, 0))
  }
  for (const x of [8.8, 13.2]) addCylinder(root, wood, x, 1.25, -0.7, 0.07, 0.09, 2.3, 10)
  const canopy = addMesh(
    root,
    new THREE.ConeGeometry(2.4, 1.2, 4),
    new THREE.MeshStandardMaterial({ color: '#c7a98d', roughness: 0.95, side: THREE.DoubleSide }),
    V3(11, 2.35, -2.4),
    undefined,
    new THREE.Euler(0, Math.PI / 4, 0),
  )
  canopy.rotation.y = Math.PI / 4
  for (const x of [9.1, 11, 12.9]) makeBench(root, x, -1.4, Math.PI, x === 11)

  // Pond.
  addCircle(root, stone, 0, 0.03, -13, 5.2, 64)
  const pond = addCircle(root, waterMat, 0, 0.055, -13, 4.45, 64)
  shoreFoam.push(addShoreFoamRing(root, shoreFoamMaterial, 0, 0.064, -13, 4.28, 1.2))
  for (let index = 0; index < 4; index++) {
    const angle = index * 2.4
    waterRipples.push(addWaterRipple(root, Math.cos(angle) * (1.1 + index * 0.45), 0.071, -13 + Math.sin(angle) * (0.9 + index * 0.35), index / 4))
  }
  registerCollider(0, -13, 4.55, 'water')
  for (let i = 0; i < 18; i++) {
    const angle = i * 1.73
    const radius = 4.45 + (i % 3) * 0.22
    const size = 0.24 + (i % 4) * 0.04
    makeRock(root, Math.cos(angle) * radius, -13 + Math.sin(angle) * radius, size, size * (0.7 + (i % 3) * 0.15), size * (0.85 + (i % 2) * 0.2), angle, 600 + i)
  }
  makeRock(root, -5.7, -13, 0.52, 0.42, 0.58, 0.4, 651, true)
  makeRock(root, 5.7, -13, 0.5, 0.38, 0.55, -0.3, 652, true)
  for (const [x, z] of [[-1.8, -12.4], [1.7, -14.2], [0.5, -10.9]]) {
    addCircle(root, standardMaterial('#82a76f', 0.9), x, 0.075, z, 0.4 + Math.abs(x) * 0.06, 24)
    addMesh(root, new THREE.IcosahedronGeometry(0.08, 0), pink, V3(x + 0.08, 0.1, z)).castShadow = false
  }
  for (const [x, z] of [[-4.9, -8.8], [4.8, -9.2], [-4.2, -16.5]]) addCylinder(root, darkLeaf, x, 0.52, z, 0.11, 0.18, 1.04, 8)

  // Little stage.
  addCircle(root, flatMaterial('#d7b5ae', 0.35), 0, 0.047, 11, 5.2, 48)
  const stageWood = standardMaterial('#b88d69', 0.95)
  const stageEdge = standardMaterial('#9e6f58', 0.95)
  const curtain = standardMaterial('#7d3f47', 0.9)
  const curtainFold = standardMaterial('#5f3038', 0.92)
  const stageGlow = new THREE.MeshStandardMaterial({ color: '#ffe1aa', emissive: '#ffb24f', emissiveIntensity: 0.75, roughness: 0.34 })
  addBox(root, stageWood, 0, 0.2, 11, 7.2, 0.4, 4.6)
  addBox(root, stageEdge, 0, 0.22, 8.9, 7.4, 0.46, 0.34)
  for (let plank = 0; plank < 11; plank++) {
    addBox(root, stageEdge, 0, 0.405, 9.25 + plank * 0.31, 7.05, 0.018, 0.026)
  }
  for (const side of [-1, 1]) {
    addBox(root, curtain, side * 2.92, 1.48, 9.22, 1.16, 2.08, 0.08)
    for (let fold = -1; fold <= 1; fold++) {
      addBox(root, curtainFold, side * 2.92 + fold * 0.31, 1.48, 9.27, 0.09, 1.9, 0.025)
    }
    addBox(root, stageEdge, side * 3.48, 0.85, 8.82, 0.38, 0.72, 0.42)
    addMesh(root, new THREE.CircleGeometry(0.12, 16), stageGlow, V3(side * 3.48, 0.85, 8.6), undefined, new THREE.Euler(0, Math.PI, 0))
  }
  addBox(root, curtain, 0, 2.47, 9.2, 6.72, 0.38, 0.1)
  for (let swag = 0; swag < 6; swag++) {
    addMesh(root, new THREE.CircleGeometry(0.5, 18, 0, Math.PI), curtainFold, V3(-2.5 + swag, 2.27, 9.26), V3(1, 0.5, 1), new THREE.Euler(0, 0, Math.PI))
  }
  for (const x of [-2.55, 0, 2.55]) {
    addCylinder(root, stageEdge, x, 0.48, 8.78, 0.1, 0.12, 0.12, 10)
    addMesh(root, new THREE.SphereGeometry(0.08, 12, 8), stageGlow, V3(x, 0.59, 8.78)).castShadow = false
  }
  for (const x of [-3.8, -2.3, 2.3, 3.8]) addBox(root, wood, x, 0.55, 9.1, 0.12, 1.1, 0.12)
  for (const x of [-2.8, 0, 2.8]) {
    const light = new THREE.PointLight('#ffc97a', 0.42, 5, 2)
    light.position.set(x, 2.1, 10.2)
    root.add(light)
  }
  addBox(root, standardMaterial('#35645d', 0.8), 0, 2.3, 8.95, 7.2, 0.22, 0.22)
  const banner = addMesh(
    root,
    new THREE.PlaneGeometry(4.6, 0.78),
    new THREE.MeshStandardMaterial({ color: '#f2d8c9', roughness: 0.9, side: THREE.DoubleSide }),
    V3(0, 2.72, 9.02),
  )
  banner.rotation.y = Math.PI
  const stageLabel = createLabelSprite('LITTLE STAGE', '#8d5e5b')
  stageLabel.position.set(0, 2.72, 8.97)
  stageLabel.scale.set(1.75, 0.44, 1)
  stageLabel.rotation.y = Math.PI
  root.add(stageLabel)

  // Photo corner.
  addCircle(root, flatMaterial('#e4c3d5', 0.34), 14, 0.047, 8, 4.2, 48)
  addBox(root, standardMaterial('#f0e4d3', 0.95), 14, 1.35, 10.8, 7.2, 2.7, 0.18)
  addBox(root, wood, 14, 0.85, 10.65, 7.4, 0.18, 0.38)
  addBox(root, wood, 14, 2.78, 10.65, 7.4, 0.18, 0.38)
  for (const x of [10.8, 14, 17.2]) {
    const light = new THREE.PointLight('#ffd8be', 0.35, 5, 2)
    light.position.set(x, 2.5, 9.8)
    root.add(light)
  }
  const photoFrame = createLabelSprite('A LITTLE MOMENT', '#7c5268')
  photoFrame.position.set(14, 2.3, 10.68)
  photoFrame.scale.set(1.55, 0.39, 1)
  root.add(photoFrame)

  // Wildflower Rise: layered beds, a small pergola and butterfly habitat.
  for (let bed = 0; bed < 7; bed++) {
    const angle = bed * Math.PI * 2 / 7
    const bx = -21 + Math.cos(angle) * 3.4
    const bz = 20 + Math.sin(angle) * 3.1
    const bedMesh = addMesh(root, new THREE.CylinderGeometry(0.8, 0.95, 0.13, 24), standardMaterial('#8b6650', 0.95), V3(bx, 0.08, bz))
    bedMesh.scale.z = 0.72
    for (let f = 0; f < 9; f++) {
      const a = f * 2.39996
      const r = 0.15 + (f % 4) * 0.14
      const bloom = addMesh(root, new THREE.IcosahedronGeometry(0.08 + (f % 3) * 0.018, 0), f % 2 ? pink : gold, V3(bx + Math.cos(a) * r, 0.2 + (f % 2) * 0.06, bz + Math.sin(a) * r))
      bloom.castShadow = false
    }
  }
  const pergolaMat = standardMaterial('#e9d9bd', 0.95)
  for (const [x, z] of [[-24.2, 23.3], [-17.8, 23.3], [-24.2, 16.7], [-17.8, 16.7]]) addBox(root, pergolaMat, x, 1.45, z, 0.16, 2.9, 0.16)
  addBox(root, pergolaMat, -21, 2.9, 23.3, 6.6, 0.16, 0.18)
  addBox(root, pergolaMat, -21, 2.9, 16.7, 6.6, 0.16, 0.18)
  for (let i = 0; i < 7; i++) addBox(root, pergolaMat, -24 + i, 3.02, 20, 0.08, 0.1, 6.7)
  makeBench(root, -24.6, 19.4, Math.PI / 2)
  makeBench(root, -17.4, 20.4, -Math.PI / 2)

  // Sunset Orchard: fruit trees, picnic benches and a warm lantern deck.
  for (const [x, z, scale] of [[18.2, -20.5, 1.1], [23.4, -19.1, 1.2], [17.5, -14.2, 0.95], [24.1, -14.8, 1.05]] as const) {
    makeTree(root, x, z, scale, 1)
    for (let f = 0; f < 5; f++) {
      const a = f * 1.7 + x
      addMesh(root, new THREE.SphereGeometry(0.09, 10, 8), f % 2 ? standardMaterial('#d58454', 0.75) : gold, V3(x + Math.cos(a) * scale * 0.72, 1.7 * scale + Math.sin(a) * 0.3, z + Math.sin(a) * scale * 0.55)).castShadow = false
    }
  }
  addBox(root, wood, 21, 0.38, -17, 4.8, 0.16, 3.1)
  addBox(root, wood, 21, 0.75, -18.15, 4.8, 0.55, 0.12)
  for (const x of [19.1, 22.9]) addBox(root, standardMaterial('#48564f', 0.7), x, 0.16, -15.9, 0.12, 0.32, 0.12)
  addBox(root, standardMaterial('#d6b46f', 0.8), 21, 0.51, -17, 1.2, 0.08, 0.7)
  makeBench(root, 17.9, -16.4, 0.2)
  makeBench(root, 24.1, -17.5, -0.2)

  // Great Oak: authored high-detail tree with a ring of stone and timber seats.
  makeHeroTreeFallback(root, 20, 19, 0.35, 9.8, 1.15)
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI * 2 / 10
    makeBench(root, 20 + Math.cos(angle) * 4.6, 19 + Math.sin(angle) * 4.6, -angle + Math.PI / 2, i === 0 || i === 4 || i === 8)
  }
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.3
    const size = 0.22 + (i % 3) * 0.05
    makeRock(root, 20 + Math.cos(angle) * 3.8, 19 + Math.sin(angle) * 3.8, size, size * 0.72, size, angle, 700 + i)
  }

  // Willow Creek: a curved stream crossed by a small timber bridge.
  const creekMat = new THREE.MeshStandardMaterial({ color: '#72adb4', roughness: 0.16, metalness: 0.02 })
  applyStorybookWater(creekMat, { tint: '#72adb4', highlight: '#d9f7f5' })
  addPathRibbon(root, creekMat, [[-31, -11], [-28, -14], [-25, -15.5], [-21, -18], [-17, -20.5], [-13, -22], [-10, -23]], 2.5, 0.042)
  const bridge = new THREE.Group()
  bridge.position.set(-21, 0, -18)
  registerWalkableSurface('willow-bridge', 'bridge', -21, -18, 2.12, 4.55, 0.42, 0.23)
  bridge.rotation.y = 0.42
  root.add(bridge)
  for (let i = 0; i < 11; i++) {
    const plank = addBox(bridge, wood, 0, 0.16 + Math.sin((i / 10) * Math.PI) * 0.035, -2.1 + i * 0.42, 2.15, 0.1, 0.34)
    plank.castShadow = true
  }
  for (const side of [-1, 1]) {
    for (const z of [-2, 0, 2]) addBox(bridge, wood, side * 1.03, 0.45 + Math.sin(((z + 2) / 4) * Math.PI) * 0.12, z, 0.09, 0.72, 0.09)
    const rail = addBox(bridge, wood, side * 1.03, 0.8, 0, 0.08, 0.08, 4.25)
    rail.castShadow = true
  }
  for (const [x, z, scale] of [[-27.8, -18.8, 1.3], [-15.6, -20.7, 1.2], [-25.6, -12.5, 1.0], [-13.2, -17.7, 0.95]] as const) {
    makeWillowTree(root, x, z, scale, Math.abs(Math.round(x + z)) % 3)
  }
  for (let i = 0; i < 25; i++) {
    const x = -28 + (i % 10) * 1.2
    const z = -16.2 + Math.floor(i / 10) * 1.7 + (i % 2) * 0.2
    addCylinder(root, standardMaterial(i % 3 ? '#7ea16c' : '#a8b786', 1), x, 0.5, z, 0.018, 0.035, 1, 5)
  }
  makeBench(root, -24.8, -20.8, 0.3)
  makeBench(root, -16.6, -15.7, -0.4)

  const lampLights: THREE.PointLight[] = []
  const signs: THREE.Sprite[] = []
  const interactiveProps: WorldInteractiveProps = {
    springDoorPivot: null,
    jacarandaTramDoors: [],
    autumnLanternGlow: null,
    autumnLanternLights: [],
    winterShojiDoors: [],
    winterGlowMaterial: null,
    sakuraShojiDoors: [],
    sakuraGlowMaterial: null,
  }

  // Jacaranda Station: a blossom-lined stop with a platform, tram and canopy.
  const jacarandaGroup = new THREE.Group()
  addCircle(jacarandaGroup, flatMaterial('#d8cde8', 0.28), 64, 0.014, 36, 8.1, 64)
  addPathRibbon(jacarandaGroup, path, [[45, 35], [50, 34.6], [55, 35.1], [60, 35.8]], 3.2)
  const jacarandaA = standardMaterial('#7868b7', 0.93)
  const jacarandaB = standardMaterial('#9b86cf', 0.9)
  const stationCream = facadeMaterial('#f3e9d7', 301, 0.88)
  stationCream.name = 'jacaranda-station-cream-stone'
  const stationPurple = facadeMaterial('#6e5e9f', 303, 0.84)
  stationPurple.name = 'jacaranda-station-painted-wood'
  const stationMetal = standardMaterial('#49545b', 0.58, 0.18)
  const stationGlass = new THREE.MeshStandardMaterial({ color: '#d9e7e2', roughness: 0.28, metalness: 0.05, emissive: '#8eb9ba', emissiveIntensity: 0.06 })
  const stationGlow = new THREE.MeshStandardMaterial({ color: '#ffe1ae', emissive: '#ffae56', emissiveIntensity: 0.7, roughness: 0.36 })
  const platformZ = 36
  addBox(jacarandaGroup, stone, 64, 0.14, platformZ, 10.2, 0.28, 3.8)
  for (let index = 0; index < 16; index++) {
    const x = 59.15 + index * 0.64
    for (const side of [-1, 1]) addBox(jacarandaGroup, stone, x, 0.11, platformZ + side * 1.9, 0.58, 0.24, 0.22, (pseudoRandom(12201 + index) - 0.5) * 0.04)
  }
  registerWalkableSurface('jacaranda-platform', 'platform', 64, platformZ, 10.2, 3.8, 0, 0.29)
  addBox(jacarandaGroup, stationCream, 64, 0.31, platformZ - 1.72, 10.2, 0.08, 0.18)
  addBox(jacarandaGroup, stationPurple, 64, 0.31, platformZ + 1.72, 10.2, 0.08, 0.18)
  for (const x of [59.4, 63.4, 67.4, 70.2]) {
    addBox(jacarandaGroup, stationMetal, x, 0.18, 39.05, 0.14, 0.36, 0.14)
    addBox(jacarandaGroup, stationMetal, x, 0.18, 40.35, 0.14, 0.36, 0.14)
  }
  for (const z of [39.1, 40.3]) addBox(jacarandaGroup, stationMetal, 64, 0.35, z, 18, 0.08, 0.08)
  for (let x = 56; x <= 72; x += 1.2) addBox(jacarandaGroup, wood, x, 0.2, 39.7, 0.16, 0.08, 2.1)
  addBox(jacarandaGroup, stationPurple, 64, 1.28, 40.45, 8.4, 2.3, 2.15)
  const trainRoof = addMesh(jacarandaGroup, new THREE.CylinderGeometry(1.18, 1.18, 8.5, 16, 1, false, 0, Math.PI), stationCream, V3(64, 2.36, 40.45), V3(1, 1, 1), new THREE.Euler(0, 0, Math.PI / 2))
  trainRoof.castShadow = true
  for (let index = 0; index < 11; index++) {
    const x = 59.9 + index * 0.82
    const rib = addMesh(
      jacarandaGroup,
      new THREE.CylinderGeometry(1.2, 1.2, 0.055, 16, 1, true, 0, Math.PI),
      stationMetal,
      V3(x, 2.36, 40.45),
      undefined,
      new THREE.Euler(0, 0, Math.PI / 2),
    )
    rib.castShadow = false
  }
  for (const x of [60.6, 62.3, 65.7, 67.4]) {
    addBox(jacarandaGroup, stationGlass, x, 1.68, 39.32, 1.15, 0.62, 0.03)
    addBox(jacarandaGroup, stationPurple, x, 1.02, 39.31, 1.34, 0.1, 0.08)
    addBox(jacarandaGroup, stationMetal, x, 1.68, 39.36, 0.035, 0.7, 0.05)
    addBox(jacarandaGroup, stationMetal, x, 1.72, 39.36, 1.2, 0.035, 0.05)
    addBox(jacarandaGroup, stationMetal, x, 1.32, 39.36, 1.28, 0.055, 0.14)
  }
  for (const x of [58.5, 69.5]) {
    const tramDoor = new THREE.Group()
    tramDoor.name = `jacaranda-tram-door-${x}`
    tramDoor.userData.keepDynamic = true
    tramDoor.position.set(x, 0, 0)
    addBox(tramDoor, stationPurple, 0, 0.86, 39.3, 0.7, 1.35, 0.06)
    addBox(tramDoor, gold, 0, 0.98, 39.25, 0.08, 0.08, 0.05)
    jacarandaGroup.add(tramDoor)
    interactiveProps.jacarandaTramDoors.push(tramDoor)
  }
  registerCollider(64, 40.45, 3.5, 'structure', 4.1, 2.7)
  addBox(jacarandaGroup, stationPurple, 64, 3.0, platformZ - 0.25, 10.4, 0.18, 3.0)
  for (const side of [-1, 1]) addBox(jacarandaGroup, stationCream, 64, 2.91, platformZ - 0.25 + side * 1.45, 10.55, 0.1, 0.1)
  for (const x of [59.2, 61.6, 64, 66.4, 68.8]) {
    addBox(jacarandaGroup, stationMetal, x, 2.84, platformZ - 0.25, 0.07, 0.1, 2.78)
    addCylinder(jacarandaGroup, stationMetal, x, 2.68, 34.35, 0.018, 0.018, 0.23, 6)
    addCylinder(jacarandaGroup, stationGlow, x, 2.5, 34.35, 0.09, 0.13, 0.2, 8)
    addCylinder(jacarandaGroup, stationMetal, x, 2.37, 34.35, 0.13, 0.13, 0.04, 8)
  }
  for (const x of [59.2, 63.2, 67.2, 70.0]) addCylinder(jacarandaGroup, stationMetal, x, 1.52, platformZ - 0.3, 0.055, 0.055, 2.8, 8)
  for (let index = 0; index < 9; index++) {
    addBox(jacarandaGroup, stationCream, 60 + index * 1, 0.3, 34.55, 0.72, 0.025, 0.24)
  }
  for (const x of [58.0, 64.0, 70.0]) addWindowPlanter(jacarandaGroup, wood, darkLeaf, pink, x, 0.55, 33.55, 1.65, 12301 + x)
  for (const x of [60.5, 67.5]) makeBench(jacarandaGroup, x, 34.4, Math.PI)
  makeBench(jacarandaGroup, 64, 34.2, Math.PI, true)
  for (const [x, z, scale] of [[54.8, 38.0, 1.05], [71.8, 32.4, 1.1], [54.8, 43.8, 0.95], [72.2, 42.1, 1.0]] as const) {
    makeJacarandaTree(jacarandaGroup, x, z, scale, jacarandaA, jacarandaB)
  }
  for (const [x, z] of [[59.5, 33.3], [68.5, 33.3]]) {
    addCylinder(jacarandaGroup, wood, x, 0.34, z, 0.24, 0.2, 0.68, 12)
    addMesh(jacarandaGroup, new THREE.SphereGeometry(0.38, 14, 10), jacarandaB, V3(x, 0.78, z), V3(1, 0.75, 1)).castShadow = true
  }
  lampLights.push(makeLamp(jacarandaGroup, 64, 36.6))
  signs.push(makeSign(jacarandaGroup, 'JACARANDA STATION', 56.7, 34.0, Math.PI / 2))
  const jacarandaChunk = packZoneChunk('jacaranda-station', jacarandaGroup, [64, 34], skipZoneMerge)
  root.add(jacarandaGroup)

  const springGroup = new THREE.Group()
  const springStudio = makeSpringArtStudio(springGroup, {
    path,
    stone,
    wood,
    water: waterMat,
    shoreFoam: shoreFoamMaterial,
    shoreFoamMeshes: shoreFoam,
    waterRipples,
    lampLights,
    interactive: interactiveProps,
  })
  const springChunk = packZoneChunk('spring-art-studio', springGroup, [-64, 34], skipZoneMerge)
  root.add(springGroup)

  const autumnGroup = new THREE.Group()
  const autumnMaple = makeAutumnMapleIsland(autumnGroup, {
    path,
    wood,
    lampLights,
    waterRipples,
    interactive: interactiveProps,
  })
  const autumnDynamic = new Set<THREE.Material>()
  if (interactiveProps.autumnLanternGlow) autumnDynamic.add(interactiveProps.autumnLanternGlow)
  const autumnChunk = packZoneChunk('autumn-maple-island', autumnGroup, [-64, -26], skipZoneMerge, autumnDynamic)
  root.add(autumnGroup)

  const winterGroup = new THREE.Group()
  const winterHotSpring = makeWinterHotSpring(winterGroup, {
    path,
    wood,
    lampLights,
    interactive: interactiveProps,
  })
  const winterDynamic = new Set<THREE.Material>()
  if (interactiveProps.winterGlowMaterial) winterDynamic.add(interactiveProps.winterGlowMaterial)
  const winterChunk = packZoneChunk('winter-hot-spring', winterGroup, [-66, -64], skipZoneMerge, winterDynamic)
  root.add(winterGroup)

  const sakuraGroup = new THREE.Group()
  const sakuraWaterside = makeSakuraWatersideRoom(sakuraGroup, {
    path,
    wood,
    lampLights,
    interactive: interactiveProps,
  })
  const sakuraDynamic = new Set<THREE.Material>()
  if (interactiveProps.sakuraGlowMaterial) sakuraDynamic.add(interactiveProps.sakuraGlowMaterial)
  const sakuraChunk = packZoneChunk('sakura-waterside-room', sakuraGroup, [64, -28], skipZoneMerge, sakuraDynamic)
  root.add(sakuraGroup)

  const zoneChunks: Record<InteractiveZoneId, WorldZoneChunk> = {
    'spring-art-studio': springChunk,
    'jacaranda-station': jacarandaChunk,
    'autumn-maple-island': autumnChunk,
    'winter-hot-spring': winterChunk,
    'sakura-waterside-room': sakuraChunk,
  }

  // Moon Lake: a broad lake, timber dock and lantern reflections.
  addCircle(root, waterMat, 0, 0.055, -43, 10.2, 96)
  shoreFoam.push(addShoreFoamRing(root, shoreFoamMaterial, 0, 0.064, -43, 9.82, 2.4))
  for (let index = 0; index < 6; index++) {
    const angle = index * 1.7 + 0.3
    const radius = 2.4 + (index % 3) * 2.1
    waterRipples.push(addWaterRipple(root, Math.cos(angle) * radius, 0.071, -43 + Math.sin(angle) * radius, index / 6))
  }
  registerCollider(0, -43, 10.3, 'water')
  for (let i = 0; i < 26; i++) {
    const angle = i * 1.73
    const radius = 10.3 + (i % 4) * 0.34
    const size = 0.28 + (i % 4) * 0.05
    makeRock(root, Math.cos(angle) * radius, -43 + Math.sin(angle) * radius, size, size * (0.62 + (i % 3) * 0.12), size * 0.9, angle, 800 + i)
  }
  makeRock(root, -11.7, -43, 0.62, 0.48, 0.68, 0.5, 851, true)
  makeRock(root, 11.7, -43, 0.58, 0.44, 0.64, -0.4, 852, true)
  registerWalkableSurface('moon-lake-dock', 'dock', 0, -36.8, 2.75, 4.65, 0, 0.22)
  for (let i = 0; i < 12; i++) {
    const x = -1.1 + (i % 4) * 0.72
    const z = -34.7 - Math.floor(i / 4) * 2.1
    addBox(root, wood, x, 0.16, z, 2.6, 0.1, 0.2)
  }
  for (const side of [-1, 1]) {
    for (const z of [-35.2, -38, -40.8]) addBox(root, wood, side * 1.25, 0.55, z, 0.11, 0.9, 0.12)
    addBox(root, wood, side * 1.25, 0.98, -38, 0.1, 0.1, 6.9)
    registerLinearCollider(side * 1.25, -38, 6.9, 0.2, Math.PI / 2, 'structure', 0.98)
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39996
    addCircle(root, standardMaterial('#81a56f', 0.9), Math.cos(angle) * 7.6, 0.075, -43 + Math.sin(angle) * 8.2, 0.5, 18)
    addMesh(root, new THREE.IcosahedronGeometry(0.07, 0), pink, V3(Math.cos(angle) * 7.6, 0.11, -43 + Math.sin(angle) * 8.2)).castShadow = false
  }
  for (const [x, z] of [[-9.1, -39.5], [9.4, -42], [-7.7, -49], [8.4, -49.7]]) makeTree(root, x, z, 0.85, 2)
  const moonRing = addMesh(root, new THREE.RingGeometry(1.13, 1.24, 48), flatMaterial('#ffe9a9', 0.65), V3(0, 0.09, -48.4), undefined, new THREE.Euler(-Math.PI / 2, 0, 0))
  moonRing.castShadow = false

  // Sunset Hill: layered terrace, pergola and westward overlook.
  addCircle(root, flatMaterial('#c8a38c', 0.36), -38, 0.05, 36, 8.4, 64)
  addCircle(root, stone, -38, 0.065, 36, 6.6, 64)
  addCircle(root, flatMaterial('#ecd9c4', 0.5), -38, 0.08, 36, 5.1, 64)
  const sunsetPergola = standardMaterial('#d7bca1', 0.95)
  for (const [x, z] of [[-42.7, 39.7], [-33.3, 39.7], [-42.7, 32.3], [-33.3, 32.3]]) addBox(root, sunsetPergola, x, 1.65, z, 0.16, 3.3, 0.16)
  addBox(root, sunsetPergola, -38, 3.3, 39.7, 9.6, 0.16, 0.18)
  addBox(root, sunsetPergola, -38, 3.3, 32.3, 9.6, 0.16, 0.18)
  for (const x of [-43, -41, -39, -37, -35, -33]) addBox(root, sunsetPergola, x, 3.44, 36, 0.08, 0.1, 7.5)
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    makeBench(root, -38 + Math.cos(angle) * 5.4, 36 + Math.sin(angle) * 5.4, -angle + Math.PI / 2)
  }
  for (const [x, z] of [[-43, 34.5], [-33, 34.5], [-43, 38.5], [-33, 38.5]]) lampLights.push(makeLamp(root, x, z))
  for (let i = 0; i < 12; i++) {
    const a = i * 2.15
    addMesh(root, new THREE.IcosahedronGeometry(0.07, 0), i % 2 ? pink : gold, V3(-38 + Math.cos(a) * 7.1, 0.15, 36 + Math.sin(a) * 7.1)).castShadow = false
  }

  // Market Lane: three open pavilions, string lights and social seating.
  addCircle(root, flatMaterial('#d6b1a1', 0.34), 39, 0.05, 35, 8.4, 64)
  addBox(root, path, 39, 0.07, 35, 16, 0.04, 7.8)
  const marketCream = facadeMaterial('#e7d6b6', 411, 0.9)
  const marketRed = facadeMaterial('#d6a59c', 413, 0.9)
  const marketCloth = standardMaterial('#c7a878', 0.94)
  const marketFruit = standardMaterial('#e5ad4e', 0.82)
  for (const x of [34.5, 39, 43.5]) {
    addBox(root, wood, x, 0.78, 38, 4.2, 0.12, 2.8)
    registerWalkableSurface(`market-pavilion-${x}`, 'platform', x, 38, 4.2, 2.8, 0, 0.84)
    for (const px of [-1.7, 1.7]) for (const pz of [-1.1, 1.1]) addBox(root, wood, x + px, 1.15, 38 + pz, 0.12, 2.3, 0.12)
    for (const pz of [-1.1, 1.1]) addBox(root, wood, x, 2.22, 38 + pz, 3.64, 0.12, 0.12)
    for (const px of [-1.7, 1.7]) addBox(root, wood, x + px, 2.22, 38, 0.12, 0.12, 2.34)
    const canopy = addMesh(root, new THREE.ConeGeometry(2.75, 1.35, 8), x === 39 ? marketRed : marketCream, V3(x, 2.55, 38), undefined, new THREE.Euler(0, Math.PI / 8, 0))
    canopy.rotation.y = Math.PI / 4
    addCylinder(root, marketCloth, x, 2.01, 38, 2.68, 2.68, 0.13, 8)
    addBox(root, wood, x, 0.93, 36.78, 3.5, 0.78, 0.56)
    addBox(root, marketCloth, x, 1.34, 36.78, 3.62, 0.08, 0.68)
    for (const basketX of [-1.08, 0, 1.08]) {
      addCylinder(root, marketCloth, x + basketX, 1.47, 36.78, 0.24, 0.2, 0.17, 12)
      for (let fruit = 0; fruit < 4; fruit++) {
        const produce = addMesh(root, new THREE.IcosahedronGeometry(0.075, 1), marketFruit, V3(x + basketX + (fruit % 2 - 0.5) * 0.14, 1.56 + Math.floor(fruit / 2) * 0.08, 36.78 + (fruit % 2 ? 0.08 : -0.08)))
        produce.castShadow = false
      }
    }
  }
  for (const x of [31.5, 46.5]) {
    addCylinder(root, wood, x, 1.2, 36, 0.06, 0.08, 2.4, 10)
  }
  for (let i = 0; i < 12; i++) {
    const x = 31.5 + i * 1.36
    addMesh(root, new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffe3a2', emissive: '#ffc66d', emissiveIntensity: 0.8 }), V3(x, 2.2 - Math.sin((i / 11) * Math.PI) * 0.18, 36)).castShadow = false
  }
  for (const [x, z] of [[34, 31.5], [39, 31.5], [44, 31.5]]) makeBench(root, x, z, 0)
  makeLamp(root, 30.8, 38.8)
  makeLamp(root, 47.2, 38.8)

  // Moss Gate: stone arch, moss, bamboo and a quiet woodland clearing.
  addCircle(root, flatMaterial('#b9cbb1', 0.32), -38, 0.05, -36, 8.2, 64)
  addCircle(root, stone, -38, 0.065, -36, 5.2, 48)
  for (const x of [-41.4, -34.6]) {
    addBox(root, stone, x, 1.15, -36, 1.25, 2.3, 1.45)
    addMesh(root, new THREE.IcosahedronGeometry(0.62, 1), standardMaterial('#6d8a64', 1), V3(x, 2.2, -36))
  }
  const arch = addMesh(root, new THREE.TorusGeometry(3.35, 0.58, 12, 40, Math.PI), stone, V3(-38, 2.15, -36))
  arch.castShadow = true
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 9
    addMesh(root, new THREE.IcosahedronGeometry(0.16, 0), standardMaterial('#5f825a', 1), V3(-38 + Math.cos(angle) * 3.35, 2.15 + Math.sin(angle) * 3.35, -35.35)).castShadow = false
  }
  for (const [x, z] of [[-43.5, -33], [-32.5, -39], [-42.6, -40.5], [-33.8, -30.5]]) makeTree(root, x, z, 1.05, 1)
  for (let i = 0; i < 18; i++) {
    const x = -45 + (i % 6) * 2.2
    const z = -42 + Math.floor(i / 6) * 2.8
    addCylinder(root, standardMaterial('#819a68', 1), x, 1.5, z, 0.035, 0.055, 3, 6)
    addMesh(root, new THREE.IcosahedronGeometry(0.16, 0), standardMaterial('#6f9466', 1), V3(x, 2.1, z)).castShadow = false
  }
  makeBench(root, -35.5, -33.2, 0.4)
  makeBench(root, -40.5, -38.8, -0.6)

  // Festival Green: a softer, more authored social lawn at the northern edge.
  addCircle(root, flatMaterial('#dbe4ad', 0.32), 2, 0.045, 56, 9.7, 72)
  addCircle(root, path, 2, 0.058, 56, 6.9, 72)
  addBox(root, standardMaterial('#d8c09b', 0.9), 2, 0.13, 56, 5.4, 0.2, 3.4)
  const picnicCream = flatMaterial('#f1e6ce', 0.94)
  const picnicRose = flatMaterial('#d9b3aa', 0.94)
  const picnicSage = flatMaterial('#b8c7a5', 0.94)
  for (const [x, z, tone, turn] of [
    [-3.2, 51.2, picnicRose, 0.12], [7.2, 52.8, picnicSage, -0.28], [-2.1, 61.7, picnicCream, 0.4], [8.1, 60.1, picnicRose, -0.1],
  ] as const) {
    addBox(root, tone as THREE.Material, x, 0.09, z, 2.6, 0.045, 1.8, turn)
    addBox(root, standardMaterial('#9a7456', 0.9), x + 0.72, 0.24, z - 0.45, 0.54, 0.3, 0.38, turn)
    addMesh(root, new THREE.TorusGeometry(0.24, 0.055, 8, 18, Math.PI), standardMaterial('#a8815e', 0.9), V3(x + 0.72, 0.45, z - 0.45), undefined, new THREE.Euler(0, turn, 0)).castShadow = true
    addMesh(root, new THREE.SphereGeometry(0.18, 10, 8), standardMaterial('#d7aa72', 0.9), V3(x - 0.86, 0.2, z + 0.52)).castShadow = true
  }
  addCylinder(root, standardMaterial('#d7c88f', 0.9), 2, 2.25, 56, 0.09, 0.12, 4.5, 14)
  registerCollider(2, 56, 0.18, 'structure', 0.28, 5.0)
  for (let i = 0; i < 8; i++) {
    const angle = i / 8 * Math.PI * 2
    const ribbon = addBox(root, standardMaterial(i % 2 ? '#c98783' : '#8da079', 0.92), 2 + Math.cos(angle) * 1.85, 2.1, 56 + Math.sin(angle) * 1.85, 0.055, 3.2, 0.018, -angle)
    ribbon.rotation.z = Math.cos(angle) * 0.22
  }
  addMesh(root, new THREE.TorusGeometry(0.48, 0.055, 8, 24), gold, V3(2, 4.5, 56), undefined, new THREE.Euler(Math.PI / 2, 0, 0)).castShadow = true
  for (const [x, z] of [[-6.2, 53.5], [10.4, 53.2], [-6.2, 59.5], [10.4, 59.7]]) {
    addCylinder(root, wood, x, 1.5, z, 0.045, 0.065, 3, 10)
    addMesh(root, new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffe1a0', emissive: '#ffbe64', emissiveIntensity: 0.9 }), V3(x, 2.98, z)).castShadow = false
  }
  for (const [a, b] of [
    [[-6.2, 3, 53.5], [10.4, 2.7, 53.2]],
    [[-6.2, 2.7, 59.5], [10.4, 3, 59.7]],
    [[-6.2, 3, 53.5], [-6.2, 2.7, 59.5]],
    [[10.4, 2.7, 53.2], [10.4, 3, 59.7]],
  ] as const) {
    addBeamBetween(root, standardMaterial('#66564b', 0.7), V3(a[0], a[1], a[2]), V3(b[0], b[1], b[2]), 0.018, 6).castShadow = false
    for (let i = 1; i < 12; i++) {
      const t = i / 12
      const x = a[0] + (b[0] - a[0]) * t
      const y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.18
      const z = a[2] + (b[2] - a[2]) * t
      addMesh(root, new THREE.ConeGeometry(0.075, 0.18, 4), i % 3 === 0 ? pink : i % 2 ? gold : cream, V3(x, y - 0.08, z)).castShadow = false
    }
  }
  makeBench(root, -5.7, 56.1, Math.PI / 2)
  makeBench(root, 9.8, 56.1, -Math.PI / 2)
  for (const [x, z] of [[-5.4, 49.1], [9.1, 49.4], [-5.5, 63.2], [9.5, 63.4]]) lampLights.push(makeLamp(root, x, z))
  for (const [x, z, scale] of [[-12, 51, 1.05], [16, 62, 1.1], [-12, 64, 1.0], [15, 48, 0.95]] as const) makeTree(root, x, z, scale, Math.abs(x + z) % 3 | 0)

  // Lavender Farm: tilled rows, greenhouse and a working windmill silhouette.
  addCircle(root, flatMaterial('#c6bed0', 0.3), -56, 0.045, 4, 9.4, 64)
  addCircle(root, path, -56, 0.057, 4, 3.4, 56)
  const soil = standardMaterial('#826b55', 1)
  const lavenderStem = standardMaterial('#778f66', 1)
  const lavenderBloom = standardMaterial('#8d6da4', 0.95)
  for (let row = -2; row <= 2; row++) {
    const z = 5.1 + row * 1.65
    addBox(root, soil, -55.2, 0.075, z, 6.7, 0.08, 0.78)
    for (let i = 0; i < 9; i++) {
      const x = -58.1 + i * 0.73
      addCylinder(root, lavenderStem, x, 0.33, z + Math.sin(i * 1.7) * 0.12, 0.018, 0.025, 0.58, 5)
      addMesh(root, new THREE.ConeGeometry(0.13, 0.34, 7), lavenderBloom, V3(x, 0.75, z + Math.sin(i * 1.7) * 0.12)).castShadow = false
    }
  }
  const glass = new THREE.MeshStandardMaterial({ color: '#cde3df', roughness: 0.18, metalness: 0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  for (const x of [-61.5, -56.5]) for (const z of [0.5, 5.8]) addBox(root, wood, x, 1.15, z, 0.1, 2.3, 0.1)
  addBox(root, glass, -59, 1.1, 0.5, 5.2, 1.85, 0.04)
  addBox(root, glass, -59, 1.1, 5.8, 5.2, 1.85, 0.04)
  addBox(root, glass, -61.5, 1.1, 3.15, 0.04, 1.85, 5.3)
  addBox(root, glass, -56.5, 1.1, 3.15, 0.04, 1.85, 5.3)
  const greenhouseRoof = addMesh(root, new THREE.ConeGeometry(3.65, 1.3, 4), glass, V3(-59, 2.62, 3.15), undefined, new THREE.Euler(0, Math.PI / 4, 0))
  greenhouseRoof.rotation.z = 0
  makeBench(root, -59, 7.4, 0)
  addCylinder(root, standardMaterial('#e5d8bf', 1), -63.4, 2.1, 8.4, 0.9, 1.35, 4.2, 24)
  addMesh(root, new THREE.ConeGeometry(1.48, 1.15, 24), standardMaterial('#8f6f5a', 0.95), V3(-63.4, 4.75, 8.4)).castShadow = true
  const windHub = addCylinder(root, gold, -63.4, 4.45, 7.6, 0.12, 0.12, 0.35, 12)
  windHub.rotation.x = Math.PI / 2
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group()
    blade.position.set(-63.4, 4.45, 7.38)
    blade.rotation.z = i * Math.PI / 2 + 0.25
    addBox(blade, standardMaterial('#efe2c9', 0.85), 0, 1.05, 0, 0.16, 2.05, 0.055)
    addBox(blade, standardMaterial('#b58e69', 0.9), 0.27, 0.75, 0, 0.12, 1.35, 0.06)
    root.add(blade)
  }
  for (let i = 0; i < 30; i++) {
    const angle = i * 2.39996
    const radius = 8.2 + (i % 3) * 0.35
    addMesh(root, new THREE.IcosahedronGeometry(0.07 + (i % 4) * 0.01, 0), i % 2 ? lavenderBloom : cream, V3(-56 + Math.cos(angle) * radius, 0.14, 4 + Math.sin(angle) * radius)).castShadow = false
  }
  for (const [x, z] of [[-49, 0.3], [-48.8, 9.2], [-62.5, -1]]) lampLights.push(makeLamp(root, x, z))
  for (const [x, z, scale] of [[-66, -5, 1.25], [-48, -3, 1.1], [-66, 15, 1.15], [-48, 14, 1.2]] as const) makeTree(root, x, z, scale, Math.abs(x + z) % 3 | 0)

  // Sunrise Terrace: layered stone lookout, sundial and brass telescope.
  addCircle(root, flatMaterial('#ddcdb1', 0.32), 56, 0.045, 8, 9.4, 64)
  addCylinder(root, stone, 56, 0.18, 8, 7.6, 8.5, 0.28, 64)
  addCylinder(root, flatMaterial('#eadbc2', 0.7), 56, 0.34, 8, 5.7, 6.3, 0.12, 64)
  addCircle(root, path, 56, 0.43, 8, 4.9, 64)
  for (let i = 0; i < 12; i++) {
    const angle = i / 12 * Math.PI * 2
    addCylinder(root, stone, 56 + Math.cos(angle) * 6.6, 0.75, 8 + Math.sin(angle) * 6.6, 0.16, 0.22, 1.1, 8)
  }
  const brass = standardMaterial('#b89552', 0.38, 0.55)
  for (let i = 0; i < 3; i++) {
    const angle = i / 3 * Math.PI * 2
    addBeamBetween(root, brass, V3(56, 0.55, 8), V3(56 + Math.cos(angle) * 0.72, 1.45, 8 + Math.sin(angle) * 0.72), 0.045, 8)
  }
  const telescope = addCylinder(root, brass, 56, 1.75, 8, 0.11, 0.18, 2.5, 16)
  telescope.rotation.z = Math.PI / 2.7
  telescope.rotation.y = -0.55
  addMesh(root, new THREE.TorusGeometry(0.2, 0.035, 8, 22), gold, V3(56.95, 2.35, 8.65), undefined, new THREE.Euler(0, -0.55, 0.65)).castShadow = true
  addCylinder(root, stone, 56, 0.82, 8, 0.22, 0.35, 0.7, 16)
  addBox(root, brass, 56, 1.25, 8, 0.12, 0.5, 0.12)
  addCylinder(root, stone, 52.1, 0.8, 7.2, 0.42, 0.53, 0.74, 20)
  addMesh(root, new THREE.TorusGeometry(0.42, 0.035, 8, 28), gold, V3(52.1, 1.17, 7.2), undefined, new THREE.Euler(-Math.PI / 2, 0, 0)).castShadow = false
  addBeamBetween(root, brass, V3(52.1, 1.2, 7.2), V3(52.72, 1.75, 7.5), 0.03, 7)
  for (const [x, z, yaw] of [[51.8, 12, 0.4], [60.1, 11.4, -0.5], [60.4, 4.2, -2.2]]) makeBench(root, x, z, yaw)
  for (const [x, z] of [[50.5, 4.2], [61.2, 4.4], [50.5, 11.8], [61.4, 11.8]]) lampLights.push(makeLamp(root, x, z))
  for (const [x, z, scale] of [[64, 1, 1.2], [64, 17, 1.15], [47, 1, 1.05], [46.5, 16, 1.15]] as const) makeTree(root, x, z, scale, Math.abs(x + z) % 3 | 0)

  // Crystal Falls: layered cliffs, animated-looking cascades and a clear pool.
  addCircle(root, flatMaterial('#b9d1cc', 0.3), 24, 0.045, -58, 9.8, 64)
  addCircle(root, stone, 24, 0.06, -58, 5.4, 64)
  addCircle(root, waterMat, 23.6, 0.08, -57.4, 4.1, 64)
  shoreFoam.push(addShoreFoamRing(root, shoreFoamMaterial, 23.6, 0.089, -57.4, 3.94, 3.1))
  registerCollider(23.6, -57.4, 4.18, 'water')
  for (let i = 0; i < 15; i++) {
    const angle = i * 1.73
    const radius = 4.3 + (i % 4) * 0.24
    const size = 0.28 + (i % 4) * 0.06
    const rockZ = -57.4 + Math.sin(angle) * radius
    makeRock(root, 23.6 + Math.cos(angle) * radius, rockZ, size, size * (0.7 + (i % 3) * 0.16), size, angle, 900 + i, false, rockZ > -60.2)
  }
  makeRock(root, 18.2, -57.4, 0.54, 0.42, 0.6, 0.3, 951, true)
  makeRock(root, 29, -57.4, 0.56, 0.45, 0.62, -0.25, 952, true)
  const cliffRock = stone.clone()
  cliffRock.color.set('#98968b')
  cliffRock.roughness = 1
  for (let index = 0; index < 12; index++) {
    const x = 14.9 + index * 1.58
    const z = -62.35 - (index % 2) * 0.22
    addCliffMass(
      root,
      x,
      z,
      1.28 + vertexNoise(101, x, 0, z) * 0.24,
      1.28 + vertexNoise(117, x, 0, z) * 0.34,
      1.55 + vertexNoise(129, x, 0, z) * 0.22,
      131 + index,
      cliffRock,
    )
  }
  // One continuous physics wall covers the overlapping cliff meshes without creating
  // a pile of intersecting colliders that can trap the player or companion.
  registerLinearCollider(23.6, -62.35, 18.2, 1, 0, 'structure', 3.6)
  const cliffFace = stone.clone()
  cliffFace.color.set('#b0aa98')
  cliffFace.roughness = 1
  for (let row = 0; row < 4; row++) {
    const count = 10 - row
    for (let column = 0; column < count; column++) {
      const x = 15.8 + column * (17.2 / Math.max(1, count - 1)) + (row % 2) * 0.22
      const y = 0.48 + row * 0.68
      const z = -60.9 - (row % 2) * 0.24
      const sx = 0.82 + vertexNoise(310 + row, x, y, z) * 0.5
      const sy = 0.56 + vertexNoise(330 + row, x, y, z) * 0.38
      const sz = 0.58 + vertexNoise(350 + row, x, y, z) * 0.3
      const boulder = addMesh(
        root,
        new THREE.DodecahedronGeometry(1, 1),
        cliffFace,
        V3(x, y, z),
        V3(sx, sy, sz),
        new THREE.Euler(0, vertexNoise(370 + row, x, y, z) * Math.PI, (vertexNoise(390 + row, x, y, z) - 0.5) * 0.22),
      )
      boulder.castShadow = true
      boulder.receiveShadow = true
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = 20.5 + (i % 6) * 1.2
    const z = -61.7 + Math.floor(i / 6) * 0.35
    const moss = addMesh(root, new THREE.IcosahedronGeometry(0.32 + (i % 3) * 0.08, 1), standardMaterial(i % 2 ? '#789d78' : '#8daa7d', 1), V3(x, 3.08 + (i % 2) * 0.22, z))
    moss.castShadow = false
  }
  for (const [x, y, z, tone, seed] of [
    [16.5, 3.1, -62.4, 0, 171], [19.4, 3.45, -62.7, 2, 181], [22.4, 3.55, -62.8, 1, 191],
    [25.6, 3.5, -62.7, 0, 201], [28.7, 3.3, -62.5, 2, 211], [30.4, 2.95, -62.3, 1, 221],
  ] as const) addLeafBurst(V3(x, y, z), 0.82, tone, 18, seed)
  const waterfallMaterial = createWaterfallMaterial()
  const waterfall = addCascadeRibbon(root, 23.4, 0.1, -59.55, 1.92, 2.74, waterfallMaterial, 1.7)
  waterfall.renderOrder = 3
  const mistPositions = new Float32Array(110 * 3)
  for (let i = 0; i < 110; i++) {
    mistPositions[i * 3] = 23.4 + (pseudoRandom(i + 401) - 0.5) * 2.55
    mistPositions[i * 3 + 1] = 0.12 + pseudoRandom(i + 439) * 1.15
    mistPositions[i * 3 + 2] = -59.3 + (pseudoRandom(i + 473) - 0.5) * 0.82
  }
  const mistGeometry = new THREE.BufferGeometry()
  mistGeometry.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3))
  const waterfallMist = new THREE.Points(
    mistGeometry,
    new THREE.PointsMaterial({
      map: createMistTexture(),
      color: '#e7ffff',
      size: 0.24,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
    }),
  )
  waterfallMist.renderOrder = 4
  root.add(waterfallMist)
  for (let i = 0; i < 5; i++) {
    addMesh(root, new THREE.RingGeometry(0.2 + i * 0.13, 0.23 + i * 0.13, 32), flatMaterial('#e5fbfa', 0.28 - i * 0.04), V3(23.4, 0.095, -59.16 + i * 0.12), undefined, new THREE.Euler(-Math.PI / 2, 0, 0)).castShadow = false
  }
  for (const [x, z] of [[15.7, -53.2], [16.6, -61.1], [32.0, -54.0], [31.0, -60.4], [14.4, -58.0]]) {
    makeTree(root, x, z, 0.88, Math.abs(x + z) % 3 | 0)
    for (let i = 0; i < 5; i++) {
      addCylinder(root, standardMaterial('#547b5d', 1), x + (i - 2) * 0.22, 0.45, z + 0.8 + (i % 2) * 0.18, 0.018, 0.03, 0.9, 5)
    }
  }
  for (const [x, z] of [[17.6, -47.2], [30.4, -48.8], [16.2, -64.2]]) lampLights.push(makeLamp(root, x, z))
  makeBench(root, 30.6, -56.8, -1.2)
  makeBench(root, 18.4, -50.4, 0.8)

  // Starfall Ridge: a wind-swept overlook with a stone beacon and night flowers.
  const beaconStone = standardMaterial('#8b8579', 0.86)
  addCircle(root, stone, -68, 0.07, 65, 3.4, 48)
  addCylinder(root, beaconStone, -68, 0.72, 65, 0.68, 0.92, 1.44, 12)
  addMesh(root, new THREE.OctahedronGeometry(0.58, 0), gold, V3(-68, 1.82, 65)).castShadow = true
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4
    const radius = 4.2 + (index % 2) * 0.65
    const standing = addMesh(root, new THREE.ConeGeometry(0.34 + (index % 3) * 0.08, 1.5 + (index % 2) * 0.45, 6), beaconStone, V3(-68 + Math.cos(angle) * radius, 0.72, 65 + Math.sin(angle) * radius))
    standing.rotation.y = -angle
    standing.castShadow = true
  }
  const starflower = standardMaterial('#c7b6dc', 0.9)
  for (let index = 0; index < 28; index++) {
    const angle = index * 2.39996
    const radius = 2.1 + (index % 10) * 0.72
    addMesh(root, new THREE.IcosahedronGeometry(0.065 + (index % 3) * 0.014, 0), index % 2 ? starflower : cream, V3(-68 + Math.cos(angle) * radius, 0.13, 65 + Math.sin(angle) * radius)).castShadow = false
  }
  makeBench(root, -64.5, 60.2, -0.65)
  makeBench(root, -72.6, 69.2, 2.35)
  lampLights.push(makeLamp(root, -75.4, 65.4))
  for (const [x, z, scale] of [[-76, 59, 1.08], [-61, 69.5, 1.02], [-73, 73, 0.94]] as const) makeTree(root, x, z, scale, 2)

  // Cedar Pass: a taller, cooler forest trail with logs and lantern stones.
  const cedarBark = standardMaterial('#725844', 0.98)
  for (const [x, z, length, yaw] of [[63.5, -59.5, 3.8, 0.5], [74.2, -68.7, 3.2, -0.7], [60.8, -66.4, 2.7, 1.1]] as const) {
    const log = addCylinder(root, cedarBark, x, 0.25, z, 0.22, 0.28, length, 10)
    log.rotation.z = Math.PI / 2
    log.rotation.y = yaw
    registerLinearCollider(x, z, length, 0.56, yaw, 'structure', 0.62)
  }
  for (const [x, z] of [[73.4, -59.3], [66.7, -69.1], [75.9, -66.2]] as const) {
    addBox(root, stone, x, 0.32, z, 0.7, 0.64, 0.7)
    addMesh(root, new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe6a1' }), V3(x, 0.71, z)).castShadow = false
  }
  makeBench(root, 63.2, -70.2, 0.35)
  makeBench(root, 75.4, -58.1, -2.15)
  lampLights.push(makeLamp(root, 60.2, -63.8))
  for (const [x, z, scale] of [[62, -57.5, 1.15], [75, -71.5, 1.2], [78, -61, 1.08], [57.5, -68.5, 1.12], [70, -54.8, 0.98]] as const) makeTree(root, x, z, scale, 0)

  // Grove and background trees.
  addCircle(root, flatMaterial('#adc59d', 0.4), -15, 0.048, 10, 4.8, 48)
  makeHeroTreeFallback(root, -17, 12, 0.4, 8.4, 0.72)
  for (const [x, z, scale, tone] of [
    [-12, 12.5, 0.92, 1], [-16, 6.5, 0.85, 2], [-10.5, 7.8, 1.1, 0], [-19, 16.5, 1.2, 1],
    [-20, 2, 1.2, 0], [-18, -5, 0.9, 2], [-16, -11, 1.2, 1], [-10, -16, 1.0, 0],
    [19, -14, 1.1, 2], [16, -17, 1.0, 0], [20, 1, 1.2, 1], [18, 15, 1.0, 0],
    [6, 17, 1.1, 2], [-5, 18, 1.0, 1], [7, -19, 1.0, 0], [-7, -18, 1.1, 2], [21, 9, 1.1, 1], [-21, 11, 1, 0],
    [-29, 18, 1.35, 1], [-25, 25, 1.1, 2], [-17, 27, 1.2, 0], [-30, 3, 1.25, 2], [-31, -5, 1.15, 0],
    [28, 15, 1.25, 1], [27, 23, 1.2, 0], [30, -7, 1.3, 2], [29, -20, 1.1, 0], [9, 26, 1.1, 1], [-8, 27, 1.2, 2],
    [-48, 19, 1.35, 1], [-49, 42, 1.2, 2], [-33, 47, 1.15, 0], [-49, -18, 1.25, 2], [-44, -44, 1.1, 0], [-27, -48, 1.3, 1],
    [48, 20, 1.2, 1], [48, 43, 1.3, 0], [32, 47, 1.1, 2], [49, -17, 1.35, 1], [45, -44, 1.15, 2], [23, -49, 1.25, 0], [0, 49, 1.2, 1],
    [-70, 2, 1.35, 2], [-68, 24, 1.25, 0], [-58, -20, 1.2, 1], [-45, 58, 1.3, 2], [-21, 66, 1.2, 0],
    [7, 69, 1.25, 1], [28, 64, 1.2, 2], [50, 53, 1.3, 0], [76, 29, 1.25, 1], [70, -8, 1.2, 2],
    [62, -43, 1.3, 0], [38, -68, 1.25, 1], [5, -67, 1.2, 2], [-23, -65, 1.3, 0], [-55, -51, 1.2, 1],
  ] as const) makeTree(root, x, z, scale, tone)

  // Benches, lamps and signage.
  makeBench(root, -3, 7.8, 0, true)
  makeBench(root, 3, 4.7, Math.PI, true)
  makeBench(root, -4, 2.7, Math.PI)
  makeBench(root, 4.8, 0.8, 0)
  makeSeatingSetFallback(root, 12.5, 16.5, Math.PI)
  makeSeatingSetFallback(root, 44.5, 29.2, Math.PI / 2)
  makeSeatingSetFallback(root, -63.2, 68.2, 0.8)
  makeSeatingSetFallback(root, 64.8, -68.2, -0.7)
  makeFernFallback(root, 5.9, -15.2, 0.4)
  makeHeroTreeFallback(root, -79, 70, 0.4, 6.8)
  makeHeroTreeFallback(root, 78, -72, -0.6, 6.2)
  makeHeroTreeFallback(root, -57, 69, 1.1, 7.2)
  for (const [x, z] of [[-6, 8], [6.2, 7.8], [-8.5, -6], [8.7, -6.7], [-14, 12.8], [15.5, 8.3], [0, -7.7], [0, 14.8], [-18, 16.8], [25, 22], [-17, -21], [25, -21], [-24, 15], [-31.5, -31.5], [31, -31.5], [-31, 31], [31, 31], [0, -35.8], [0, -51]]) {
    lampLights.push(makeLamp(root, x, z))
  }
  for (const [label, x, z, yaw] of [
    ['WELCOME PLAZA', -4.8, 9.3, 0],
    ['PLAY GARDEN', -15.8, -5, 0],
    ['QUIET REST', 15.5, -5.4, 0],
    ['RIPPLE POND', 4.9, -9.4, 0],
    ['MEMORY CORNER', 18.1, 6.5, 0],
    ['WHISPER GROVE', -18.2, 5.4, 0],
    ['WILDFLOWER RISE', -15.8, 18.2, 0],
    ['SUNSET ORCHARD', 16.1, -19.2, 0],
    ['GREAT OAK', 15.4, 21.8, 0],
    ['WILLOW CREEK', -25.5, -14.7, 0],
    ['MOON LAKE', 4.8, -34.7, 0],
    ['SUNSET HILL', -29.4, 38.2, 0],
    ['MARKET LANE', 29.2, 38.2, 0],
    ['MOSS GATE', -28.8, -33.1, 0],
    ['FESTIVAL GREEN', -5.3, 49.2, 0],
    ['LAVENDER FARM', -48.1, 7.9, 0],
    ['SUNRISE TERRACE', 47.9, 12.3, 0],
    ['CRYSTAL FALLS', 16.1, -50.8, 0],
    ['STARFALL RIDGE', -61.5, 62.2, 0.72],
    ['CEDAR PASS', 61.7, -60.8, -0.65],
  ] as const) signs.push(makeSign(root, label, x, z, yaw))

  // POI rings are intentionally subtle; they are mostly guide markers for the map and demo.
  const poiRings = new Map<string, THREE.Mesh>()
  const poiRingMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff2c4').lerp(new THREE.Color('#bfd0a8'), 0.58),
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const staticPoiRingGeometries: THREE.BufferGeometry[] = []
  const staticPoiIds: string[] = []
  for (const poi of WORLD_POIS) {
    if (poi.id !== 'fetch-field') {
      const geometry = new THREE.RingGeometry(0.66, 0.78, 36)
      geometry.rotateX(-Math.PI / 2)
      geometry.translate(poi.position.x, 0.075, poi.position.z)
      staticPoiRingGeometries.push(geometry)
      staticPoiIds.push(poi.id)
      continue
    }
    const ring = addMesh(
      root,
      new THREE.RingGeometry(0.66, 0.78, 36),
      poiRingMaterial,
      V3(poi.position.x, 0.075, poi.position.z),
      undefined,
      new THREE.Euler(-Math.PI / 2, 0, 0),
    )
    ring.castShadow = false
    poiRings.set(poi.id, ring)
  }
  const mergedPoiRings = mergeGeometries(staticPoiRingGeometries, false)
  staticPoiRingGeometries.forEach(geometry => geometry.dispose())
  if (mergedPoiRings) {
    const staticRings = new THREE.Mesh(mergedPoiRings, poiRingMaterial)
    staticRings.name = 'static-poi-rings'
    staticRings.castShadow = false
    staticRings.receiveShadow = false
    root.add(staticRings)
    for (const id of staticPoiIds) poiRings.set(id, staticRings)
  }

  // Small decorative flowers and stones.
  for (let i = 0; i < 190; i++) {
    const angle = i * 2.39996
    const radius = 6 + (i % 30) * 0.93
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius - 1
    if (Math.abs(x) < 3.2 || Math.abs(z) < 3.1) continue
    const flower = addMesh(
      root,
      new THREE.IcosahedronGeometry(0.065 + (i % 4) * 0.012, 0),
      i % 3 === 0 ? gold : i % 4 === 0 ? pink : cream,
      V3(x, 0.08, z),
    )
    flower.castShadow = false
  }

  // Shared fetch ball.
  const ball = addMesh(root, new THREE.SphereGeometry(0.22, 20, 14), standardMaterial('#d76d55', 0.5), V3(-11, 0.24, -2))
  ball.castShadow = false
  ball.receiveShadow = false

  // Rain particles and night fireflies are hidden unless the weather mode asks for them.
  const rainPositions = new Float32Array(840 * 3)
  for (let i = 0; i < 840; i++) {
    const t = i / 840
    rainPositions[i * 3] = Math.sin(i * 7.31) * 68
    rainPositions[i * 3 + 1] = 4 + (i % 24) * 0.72
    rainPositions[i * 3 + 2] = Math.cos(i * 5.17) * 68 + (t - 0.5) * 2
  }
  const rainGeometry = new THREE.BufferGeometry()
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3))
  const rain = new THREE.Points(
    rainGeometry,
    new THREE.PointsMaterial({
      color: '#dce8eb',
      map: createRainTexture(),
      size: 0.14,
      transparent: true,
      opacity: 0.36,
      alphaTest: 0.02,
      depthWrite: false,
    }),
  )
  rain.visible = false
  root.add(rain)

  const splashPositions = new Float32Array(360 * 3)
  for (let i = 0; i < 360; i++) {
    splashPositions[i * 3] = (pseudoRandom(i + 1701) - 0.5) * 46
    splashPositions[i * 3 + 1] = 0.02 + pseudoRandom(i + 1801) * 0.42
    splashPositions[i * 3 + 2] = (pseudoRandom(i + 1901) - 0.5) * 46
  }
  const splashGeometry = new THREE.BufferGeometry()
  splashGeometry.setAttribute('position', new THREE.BufferAttribute(splashPositions, 3))
  const rainSplashes = new THREE.Points(
    splashGeometry,
    new THREE.PointsMaterial({
      color: '#d9eef2',
      map: createSplashTexture(),
      size: 0.13,
      transparent: true,
      opacity: 0.5,
      alphaTest: 0.02,
      depthWrite: false,
    }),
  )
  rainSplashes.visible = false
  root.add(rainSplashes)

  const fireflyPositions = new Float32Array(84 * 3)
  for (let i = 0; i < 84; i++) {
    const angle = i * 2.37
    const radius = 8 + (i % 52) * 1.25
    fireflyPositions[i * 3] = Math.cos(angle) * radius
    fireflyPositions[i * 3 + 1] = 0.7 + (i % 7) * 0.16
    fireflyPositions[i * 3 + 2] = Math.sin(angle) * radius - 2
  }
  const fireflyGeometry = new THREE.BufferGeometry()
  fireflyGeometry.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3))
  const fireflies = new THREE.Points(
    fireflyGeometry,
    new THREE.PointsMaterial({ color: '#ffe492', size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }),
  )
  fireflies.visible = false
  root.add(fireflies)

  const hemi = new THREE.HemisphereLight('#f7f3dd', '#638560', 2.1)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff4d2', 2.3)
  sun.position.set(-14, 22, 10)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = -44
  sun.shadow.camera.right = 44
  sun.shadow.camera.top = 44
  sun.shadow.camera.bottom = -44
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 105
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.025
  sun.shadow.radius = 2.4
  scene.add(sun)
  scene.add(sun.target)
  const fill = new THREE.DirectionalLight('#dce9ff', 0.4)
  fill.position.set(12, 12, -12)
  scene.add(fill)
  const rim = new THREE.DirectionalLight('#e8f2ff', 0.62)
  rim.position.set(-10, 8, -16)
  scene.add(rim)
  const lightning = new THREE.DirectionalLight('#dbeaff', 0)
  lightning.position.set(-18, 32, -12)
  scene.add(lightning)

  // Two atmospheric rings of sculpted distant foothills & alpine peaks framing the meadow valley.
  const mountainMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, vertexColors: true, flatShading: true })
  const innerHillMatA = mountainMaterial
  const innerHillMatB = mountainMaterial
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + 0.14
    const dist = 126 + (i % 3) * 10
    const radius = 16 + (i % 4) * 3.5
    const hill = addMesh(
      root,
      makeMountainGeometry(radius * 1.35, radius * 0.68, 5100 + i, i % 2 === 0 ? '#a9bea8' : '#b8c9b2', 1, 32, 7),
      mountainMaterial,
      V3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist),
      V3(1.4, 1, 1.1),
      new THREE.Euler(0, angle + i * 0.7, 0),
    )
    hill.name = `inner-foothill-${i}`
    hill.castShadow = false
    hill.receiveShadow = false
  }
  // Far misty mountain range ring (Sky: Children of the Light style atmospheric depth)
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + 0.05
    const dist = 154 + (i % 3) * 12
    const height = 28 + (i % 5) * 6.5
    const width = 26 + (i % 4) * 5
    const px = Math.cos(angle) * dist
    const pz = Math.sin(angle) * dist
    const peak = addMesh(
      root,
      makeMountainGeometry(width, height, 6100 + i, i % 2 === 0 ? '#88a8a8' : '#99b7b2', 0.62, 28, 9),
      mountainMaterial,
      V3(px, 0, pz),
      V3(1.25, 1, 0.95),
      new THREE.Euler(0, angle + i * 1.1, 0),
    )
    peak.name = `far-alpine-peak-${i}`
    peak.castShadow = false
    peak.receiveShadow = false
  }

  // Two distant hilltop storybook landmarks on the far horizon ridges (purely visual).
  const landmarkWall = standardMaterial('#f4ede0', 0.92)
  const landmarkRoof = standardMaterial('#c97a63', 0.88)
  const landmarkTimber = standardMaterial('#8b6242', 0.88)
  const addLandmarkCrag = (x: number, z: number, topY: number, topRadius: number, seed: number) => {
    const height = topY + 0.18
    const geometry = new THREE.CylinderGeometry(topRadius, topRadius * 2.8, height, 14, 4)
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    for (let index = 0; index < positions.count; index++) {
      const px = positions.getX(index)
      const py = positions.getY(index)
      const pz = positions.getZ(index)
      const radius = Math.hypot(px, pz)
      if (radius < 0.01 || Math.abs(py) > height * 0.48) continue
      const angle = Math.atan2(pz, px)
      const ripple = 1 + Math.sin(angle * 5 + py * 0.9 + seed) * 0.09 + (vertexNoise(seed, px, py, pz) - 0.5) * 0.12
      positions.setX(index, px * ripple)
      positions.setZ(index, pz * ripple)
    }
    positions.needsUpdate = true
    geometry.computeVertexNormals()
    const crag = addMesh(root, geometry, innerHillMatA, V3(x, (topY - 0.18) * 0.5, z))
    crag.name = `landmark-crag-${seed}`
    crag.castShadow = false
    crag.receiveShadow = false
    const shelf = addMesh(root, new THREE.CircleGeometry(topRadius * 0.96, 24), innerHillMatB, V3(x, topY + 0.006, z), undefined, new THREE.Euler(-Math.PI / 2, 0, 0))
    shelf.castShadow = false
    shelf.receiveShadow = false
  }
  // 1) North-West hilltop windmill
  addLandmarkCrag(-78, -76, 9.5, 5.4, 701)
  const millGroup = new THREE.Group()
  millGroup.name = 'northwest-hilltop-windmill'
  millGroup.position.set(-78, 9.5, -76)
  millGroup.rotation.y = Math.PI / 4
  addCylinder(millGroup, landmarkWall, 0, 5.2, 0, 1.9, 2.8, 10.4, 12).castShadow = false
  addMesh(millGroup, new THREE.ConeGeometry(2.35, 3.2, 12), landmarkRoof, V3(0, 11.8, 0)).castShadow = false
  for (let b = 0; b < 4; b++) {
    const sail = addBox(millGroup, landmarkTimber, 0, 9.4, 2.25, 0.36, 7.6, 0.14)
    sail.rotation.z = (b * Math.PI) / 2 + 0.35
    sail.castShadow = false
  }
  root.add(millGroup)
  settleFoundation(root, millGroup, 9.506, millGroup.name)

  // 2) North-East sunlit lookout bell tower
  addLandmarkCrag(74, -82, 8.5, 4.8, 709)
  const towerGroup = new THREE.Group()
  towerGroup.name = 'northeast-hilltop-bell-tower'
  towerGroup.position.set(74, 8.5, -82)
  addBox(towerGroup, landmarkWall, 0, 5.5, 0, 3.2, 11, 3.2).castShadow = false
  addBox(towerGroup, landmarkRoof, 0, 11.4, 0, 3.8, 0.6, 3.8).castShadow = false
  addMesh(towerGroup, new THREE.ConeGeometry(2.7, 4.4, 4), landmarkRoof, V3(0, 15.6, 0), undefined, new THREE.Euler(0, Math.PI / 4, 0)).castShadow = false
  const beacon = addMesh(towerGroup, new THREE.SphereGeometry(0.65, 10, 8), plazaLanternGlow, V3(0, 12.6, 0))
  beacon.castShadow = false
  root.add(towerGroup)
  settleFoundation(root, towerGroup, 8.506, towerGroup.name)

  const clouds: THREE.Group[] = []
  for (const [x, y, z, scale, phase] of [
    [-62, 24, -20, 2.1, 0.1], [8, 28, -64, 2.5, 1.2], [66, 23, 6, 2.0, 2.4],
    [-12, 28, 65, 2.2, 3.2], [62, 25, -42, 2.0, 4.7], [-68, 26, 32, 2.2, 5.4],
    [28, 27, 17, 1.9, 6.1], [-30, 30, -31, 2.0, 2.8],
    [-44, 34, -82, 3.1, 0.8], [46, 36, -86, 3.3, 1.9], [-88, 32, -52, 2.9, 3.5],
    [92, 33, -46, 2.8, 4.2], [-84, 34, 62, 3.0, 5.1], [84, 35, 68, 3.1, 6.4],
    [0, 38, -104, 3.6, 2.1], [-14, 34, 96, 3.0, 0.5],
  ] as const) clouds.push(makeCloud(root, x, y, z, scale, phase))

  const butterflyColors = ['#f1c76f', '#d987a2', '#8ac4ca', '#e5a36b', '#c0a6d7']
  const butterflies: THREE.Group[] = []
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.39996
    const radius = 1.4 + (i % 5) * 0.65
    butterflies.push(makeButterfly(
      root,
      -21 + Math.cos(angle) * radius,
      20 + Math.sin(angle) * radius,
      butterflyColors[i % butterflyColors.length],
      i * 0.73,
    ))
  }

  ball.userData.keepDynamic = true
  const fetchRing = poiRings.get('fetch-field')
  if (fetchRing) fetchRing.userData.keepDynamic = true
  addStorybookGroundDetails(root)
  const ambientResidents = addAmbientLife(root)
  const foliage = addLeafCardInstances(root, build)
  mergeStaticWorldGeometry(ambientTreeRoot)
  ambientTreeRoot.userData.keepDynamic = true
  simplifyStaticEnvironmentMaterials(root)
  mergeStaticWorldGeometry(root)
  const bakedGroundAo = makeBakedGroundAo(root, build.colliders)
  activeBuild = null
  return {
    root,
    zoneChunks,
    surfaceTextures: {
      wood: textures.wood,
      stone: textures.stone,
      path: textures.path,
      bark: textures.bark,
      grass: textures.grass,
    },
    sun,
    hemi,
    rim,
    lightning,
    water: pond,
    waterBump: textures.waterBump,
    shoreFoam,
    waterRipples,
    waterfallMaterial,
    waterfallMist,
    rain,
    rainSplashes,
    fireflies,
    lampLights,
    poiRings,
    ball,
    skyMaterial,
    clouds,
    butterflies,
    signs,
    ambientResidents,
    springStudio,
    autumnMaple,
    winterHotSpring: winterHotSpring.audit,
    winterWater: winterHotSpring.water,
    winterSteam: winterHotSpring.steam,
    winterSnow: winterHotSpring.snow,
    sakuraWaterside: sakuraWaterside.audit,
    sakuraWater: sakuraWaterside.water,
    sakuraPetals: sakuraWaterside.petals,
    colliders: build.colliders,
    surfaces: build.surfaces,
    treeAudits: build.treeAudits,
    seats: build.seats,
    ambientTreeAnchors: build.ambientTreeAnchors,
    ambientTreeFallbackRoot: ambientTreeRoot,
    ambientTreeLeafMeshes: foliage.ambientTreeLeafMeshes,
    foundationAudits: build.foundationAudits,
    architectureDetails: build.architectureDetails,
    foliage,
    bakedGroundAo,
    textureResolution: TEXTURE_SIZE,
    shadowMapSize: sun.shadow.mapSize.x,
    windUniforms: build.windUniforms,
    interactiveProps,
  }
}

export interface LimbRig {
  upper: THREE.Group
  lower: THREE.Group
  end: THREE.Object3D
}

export interface PlayerAvatarParts {
  group: THREE.Group
  legs: LimbRig[]
  arms: LimbRig[]
  torso: THREE.Group
  body: THREE.Mesh
  head: THREE.Group
  headMesh: THREE.Mesh
  eyes: THREE.Group[]
  mouth: THREE.Mesh
  shadow: THREE.Mesh
  accent: string
}

function hashString(value: string) {
  let hash = 0
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return hash
}

function makeSoftShadow(width = 1.45, depth = 0.82, opacity = 0.26) {
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(80, 48, 4, 80, 48, 76)
  gradient.addColorStop(0, `rgba(33,48,39,${opacity})`)
  gradient.addColorStop(0.55, `rgba(33,48,39,${opacity * 0.55})`)
  gradient.addColorStop(1, 'rgba(33,48,39,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 160, 96)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.85 }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.018
  mesh.renderOrder = 1
  return mesh
}

export function createPlayerAvatar(color: string, seed = color): PlayerAvatarParts {
  const group = new THREE.Group()
  group.position.y = 0.075
  const hash = hashString(seed)
  const skinTones = ['#f1c6a6', '#dca784', '#b87b58', '#8c5b43', '#e6b18d']
  const hairTones = ['#2f2928', '#49342c', '#6d4a31', '#b17a45', '#202b33', '#7d4b63']
  const pantsTones = ['#344d58', '#48584d', '#6a5e53', '#33393f', '#6f7864']
  const shoeTones = ['#2d302f', '#493d36', '#5c534b', '#1f2930']
  const skin = standardMaterial(skinTones[hash % skinTones.length], 0.95)
  const hair = standardMaterial(hairTones[(hash >>> 3) % hairTones.length], 0.95)
  const cloth = standardMaterial(color, 0.82)
  const trousers = standardMaterial(pantsTones[(hash >>> 6) % pantsTones.length], 0.92)
  const shoes = standardMaterial(shoeTones[(hash >>> 8) % shoeTones.length], 0.88)
  const accentColor = '#' + new THREE.Color(color).offsetHSL(((hash % 9) - 4) * 0.012, -0.06, 0.22).getHexString()
  const accent = standardMaterial(accentColor, 0.78)
  const dark = standardMaterial('#332a27', 0.7)
  const white = new THREE.MeshBasicMaterial({ color: '#fffaf2' })

  const shadow = makeSoftShadow(1.55, 0.92, 0.25)
  group.add(shadow)

  const torso = new THREE.Group()
  torso.position.y = 0.88
  group.add(torso)
  const body = addMesh(torso, new THREE.CapsuleGeometry(0.31, 0.45, 12, 20), cloth, V3(0, 0.33, 0), V3(1.08, 1, 0.82))
  body.castShadow = true
  addMesh(torso, new THREE.CylinderGeometry(0.16, 0.2, 0.16, 16), cloth, V3(0, 0.68, 0))
  addBox(torso, accent, 0, 0.12, 0.245, 0.36, 0.08, 0.05)
  addBox(torso, dark, 0, -0.02, 0.245, 0.1, 0.1, 0.04)
  addBox(torso, white, 0, 0.56, 0.245, 0.18, 0.12, 0.035)
  addMesh(torso, new THREE.TorusGeometry(0.22, 0.018, 8, 28), accent, V3(0, 0.56, 0.14), V3(1, 1.2, 1), new THREE.Euler(0.25, 0, 0))
  if (hash % 3 === 0) {
    addBox(torso, accent, 0, 0.25, -0.27, 0.42, 0.42, 0.14)
    addMesh(torso, new THREE.TorusGeometry(0.28, 0.025, 8, 28, Math.PI), dark, V3(0, 0.46, 0.03), V3(1, 1, 1), new THREE.Euler(0, 0.3, Math.PI))
  }

  const head = new THREE.Group()
  head.position.y = 1.67
  group.add(head)
  addCylinder(head, skin, 0, -0.2, 0, 0.11, 0.13, 0.22, 12)
  const headMesh = addMesh(head, new THREE.SphereGeometry(0.28, 28, 20), skin, V3(0, 0.02, 0), V3(0.94, 1.04, 0.9))
  headMesh.castShadow = true
  for (const side of [-1, 1]) {
    const ear = addMesh(head, new THREE.SphereGeometry(0.055, 12, 8), skin, V3(side * 0.27, 0.02, 0), V3(0.45, 1, 0.5))
    ear.castShadow = false
  }
  addMesh(head, new THREE.SphereGeometry(0.032, 12, 8), dark, V3(0, -0.04, 0.28), V3(0.72, 0.72, 0.55))

  const eyes: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(side * 0.095, 0.07, 0.253)
    addMesh(eye, new THREE.SphereGeometry(0.052, 16, 10), white, V3(0, 0, 0), V3(0.9, 1.15, 0.35)).castShadow = false
    addMesh(eye, new THREE.SphereGeometry(0.026, 12, 8), dark, V3(side * 0.006, -0.004, 0.028), V3(0.75, 1, 0.35)).castShadow = false
    addMesh(eye, new THREE.SphereGeometry(0.008, 8, 6), white, V3(0.012, 0.013, 0.05)).castShadow = false
    head.add(eye)
    eyes.push(eye)
    addMesh(head, new THREE.CapsuleGeometry(0.009, 0.07, 3, 6), dark, V3(side * 0.095, 0.18, 0.25), V3(1, 1, 0.5), new THREE.Euler(0, 0, side * 0.08)).castShadow = false
  }
  const mouth = addMesh(head, new THREE.CapsuleGeometry(0.012, 0.075, 4, 8), dark, V3(0, -0.13, 0.255), V3(1, 0.5, 0.45), new THREE.Euler(0, 0, Math.PI / 2))
  mouth.castShadow = false

  // Hair style varies by player identity, while keeping the same low-poly language.
  const hairStyle = (hash >>> 11) % 4
  const hairCap = addMesh(head, new THREE.SphereGeometry(0.292, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, V3(0, 0.045, -0.006), V3(0.98, 1, 1.02))
  hairCap.rotation.x = 0.04
  if (hairStyle === 0 || hairStyle === 2) {
    for (const side of [-1, 1]) addMesh(head, new THREE.SphereGeometry(0.13, 14, 10), hair, V3(side * 0.21, -0.04, -0.04), V3(0.52, 1.15, 0.7))
  }
  if (hairStyle === 1) {
    addMesh(head, new THREE.SphereGeometry(0.16, 16, 10), hair, V3(0, 0.15, -0.23), V3(1.1, 0.9, 0.8))
  } else if (hairStyle === 2) {
    for (const side of [-1, 1]) addMesh(head, new THREE.SphereGeometry(0.12, 14, 10), hair, V3(side * 0.18, 0.23, -0.12), V3(0.9, 1, 0.9))
  } else if (hairStyle === 3) {
    addMesh(head, new THREE.ConeGeometry(0.15, 0.5, 10), hair, V3(0, 0.03, -0.27), undefined, new THREE.Euler(-0.75, 0, 0))
  }

  const legs: LimbRig[] = []
  const arms: LimbRig[] = []
  for (const side of [-1, 1]) {
    const upperLeg = new THREE.Group()
    upperLeg.position.set(side * 0.15, 0.84, 0)
    addCylinder(upperLeg, trousers, 0, -0.22, 0, 0.095, 0.12, 0.46, 12)
    const knee = new THREE.Group()
    knee.position.y = -0.44
    upperLeg.add(knee)
    addCylinder(knee, trousers, 0, -0.18, 0, 0.075, 0.095, 0.38, 12)
    const ankle = new THREE.Group()
    ankle.position.y = -0.38
    knee.add(ankle)
    addBox(ankle, shoes, 0, -0.045, 0.075, 0.2, 0.12, 0.34)
    group.add(upperLeg)
    legs.push({ upper: upperLeg, lower: knee, end: ankle })

    const upperArm = new THREE.Group()
    upperArm.position.set(side * 0.37, 1.25, 0)
    addCylinder(upperArm, cloth, 0, -0.18, 0, 0.075, 0.095, 0.36, 10)
    const elbow = new THREE.Group()
    elbow.position.y = -0.35
    upperArm.add(elbow)
    addCylinder(elbow, skin, 0, -0.17, 0, 0.055, 0.072, 0.32, 10)
    const hand = new THREE.Group()
    hand.position.y = -0.35
    elbow.add(hand)
    addMesh(hand, new THREE.SphereGeometry(0.07, 12, 8), skin, V3(0, 0, 0), V3(0.8, 1.15, 0.7))
    upperArm.rotation.z = side * -0.06
    group.add(upperArm)
    arms.push({ upper: upperArm, lower: elbow, end: hand })
  }

  group.userData.avatarParts = { group, legs, arms, torso, body, head, headMesh, eyes, mouth, shadow, accent: accentColor }
  return { group, legs, arms, torso, body, head, headMesh, eyes, mouth, shadow, accent: accentColor }
}

const softParticleTextures = new Map<string, THREE.CanvasTexture>()
const windLeafTextures = new Map<string, THREE.CanvasTexture>()
let heartTexture: THREE.CanvasTexture | null = null

export function createSoftParticleSprite(color: string) {
  let texture = softParticleTextures.get(color)
  if (!texture) {
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(48, 48, 2, 48, 48, 44)
    gradient.addColorStop(0, color)
    gradient.addColorStop(0.42, color)
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(48, 48, 44, 0, Math.PI * 2)
    ctx.fill()
    texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.userData.shared = true
    softParticleTextures.set(color, texture)
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
}

export function createWindLeafSprite(color: string) {
  let texture = windLeafTextures.get(color)
  if (!texture) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.translate(48, 48)
    ctx.rotate(-0.38)
    ctx.fillStyle = color
    ctx.strokeStyle = 'rgba(57,78,40,.48)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -38)
    ctx.bezierCurveTo(28, -24, 30, 18, 0, 39)
    ctx.bezierCurveTo(-30, 18, -28, -24, 0, -38)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, -31)
    ctx.lineTo(0, 33)
    ctx.stroke()
    texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.userData.shared = true
    windLeafTextures.set(color, texture)
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  sprite.renderOrder = 6
  return sprite
}

export function createSpeechBubbleSprite(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 260
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 640, 260)
  ctx.fillStyle = 'rgba(255,250,240,.96)'
  ctx.strokeStyle = 'rgba(54,78,67,.25)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(14, 12, 612, 208, 38)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(294, 218)
  ctx.lineTo(322, 252)
  ctx.lineTo(350, 218)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (next.length > 38 && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  ctx.fillStyle = '#29493f'
  ctx.font = '600 27px system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.slice(0, 4).forEach((value, index) => {
    ctx.fillText(value, 320, 94 + index * 40 - (Math.min(lines.length, 4) - 1) * 20)
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }))
  sprite.scale.set(2.4, 0.98, 1)
  sprite.renderOrder = 30
  return sprite
}

export function createHeartSprite() {
  if (!heartTexture) {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ef8c80'
    ctx.beginPath()
    ctx.moveTo(64, 108)
    ctx.bezierCurveTo(44, 88, 18, 70, 18, 42)
    ctx.bezierCurveTo(18, 18, 46, 10, 64, 30)
    ctx.bezierCurveTo(82, 10, 110, 18, 110, 42)
    ctx.bezierCurveTo(110, 70, 84, 88, 64, 108)
    ctx.fill()
    heartTexture = new THREE.CanvasTexture(canvas)
    heartTexture.colorSpace = THREE.SRGBColorSpace
    heartTexture.userData.shared = true
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture, transparent: true, depthWrite: false }))
}

export { addBox, addCircle, addCylinder, addMesh, flatMaterial, makeSoftShadow, makeTree, makeWillowTree }
