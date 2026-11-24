import * as THREE from 'three'
import { WORLD_POIS } from '../world/worldData'

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export function standardMaterial(color: string, roughness = 0.9, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function flatMaterial(color: string, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })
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

export function createLabelSprite(text: string, background = '#163b36') {
  const material = new THREE.SpriteMaterial({
    map: textTexture(text, background),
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
  const wood = standardMaterial('#b0865f', 0.95)
  const post = addCylinder(root, wood, x, 0.64, z, 0.045, 0.06, 1.22, 12)
  post.castShadow = true
  const sprite = createLabelSprite(label, '#29554c')
  sprite.position.set(x, 1.38, z + 0.02)
  sprite.scale.set(1.55, 0.39, 1)
  root.add(sprite)
  addBox(root, standardMaterial('#d4b787', 0.9), x, 1.08, z, 1.42, 0.44, 0.08, rotationY)
  return sprite
}

function makeTree(root: THREE.Group, x: number, z: number, scale = 1, tone = 0) {
  const trunkMat = standardMaterial('#7d6046', 1)
  const leafColors = ['#5f8d61', '#6f9b69', '#7aa472']
  const leafMat = standardMaterial(leafColors[tone % leafColors.length], 1)
  const trunk = addCylinder(root, trunkMat, x, 0.74 * scale, z, 0.14 * scale, 0.22 * scale, 1.48 * scale, 10)
  trunk.castShadow = true
  const offsets = [
    [0, 1.72, 0, 0.8],
    [-0.45, 1.58, 0.08, 0.56],
    [0.48, 1.56, -0.1, 0.6],
    [0.07, 2.04, 0.18, 0.52],
  ] as const
  for (const [ox, oy, oz, radius] of offsets) {
    const leaf = addMesh(
      root,
      new THREE.IcosahedronGeometry(radius * scale, 1),
      leafMat,
      V3(x + ox * scale, oy * scale, z + oz * scale),
    )
    leaf.rotation.set(ox + tone, oy, oz)
  }
}

function makeBench(root: THREE.Group, x: number, z: number, rotationY = 0) {
  const wood = standardMaterial('#a47851', 0.95)
  const metal = standardMaterial('#3f504b', 0.55, 0.15)
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.rotation.y = rotationY
  addBox(group, wood, 0, 0.48, 0, 1.55, 0.12, 0.45)
  addBox(group, wood, 0, 0.82, -0.2, 1.55, 0.55, 0.1)
  for (const sx of [-0.58, 0.58]) {
    for (const sz of [-0.17, 0.17]) addBox(group, metal, sx, 0.25, sz, 0.08, 0.5, 0.08)
  }
  root.add(group)
  return group
}

function makeLamp(root: THREE.Group, x: number, z: number) {
  const metal = standardMaterial('#344b47', 0.5, 0.2)
  addCylinder(root, metal, x, 1.15, z, 0.045, 0.07, 2.3, 10)
  const cap = addMesh(
    root,
    new THREE.ConeGeometry(0.24, 0.28, 18, 1, true),
    standardMaterial('#d9b77b', 0.55, 0.12),
    V3(x, 2.3, z),
  )
  cap.castShadow = true
  const globe = addMesh(
    root,
    new THREE.SphereGeometry(0.16, 18, 12),
    new THREE.MeshStandardMaterial({ color: '#fff1bf', emissive: '#ffca6b', emissiveIntensity: 0.4, roughness: 0.3 }),
    V3(x, 2.13, z),
  )
  globe.castShadow = false
  const light = new THREE.PointLight('#ffd98f', 0.65, 7, 2)
  light.position.set(x, 2.12, z)
  root.add(light)
  return light
}

export interface WorldEnvironment {
  root: THREE.Group
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  water: THREE.Mesh
  rain: THREE.Points
  fireflies: THREE.Points
  lampLights: THREE.PointLight[]
  poiRings: Map<string, THREE.Mesh>
  ball: THREE.Mesh
}

export function buildWorldEnvironment(scene: THREE.Scene): WorldEnvironment {
  const root = new THREE.Group()
  root.name = 'world-environment'
  scene.add(root)

  const grass = standardMaterial('#a9c88c', 1)
  const grassDark = standardMaterial('#88ad79', 1)
  const path = standardMaterial('#d8c3a2', 1)
  const stone = standardMaterial('#c8c4b6', 0.95)
  const cream = standardMaterial('#f0e2c5', 0.92)
  const wood = standardMaterial('#a97c58', 0.95)
  const darkLeaf = standardMaterial('#547b5d', 0.95)
  const pink = standardMaterial('#d2a69c', 0.9)
  const gold = standardMaterial('#d7b26e', 0.75, 0.08)
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#76b7be',
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
    transmission: 0.08,
    clearcoat: 0.8,
  })

  addCircle(root, grass, 0, 0, 0, 25, 96)
  addCircle(root, grassDark, -14, 0.008, 9, 6.5, 48)
  addCircle(root, grassDark, 14, 0.008, 8, 5.2, 48)
  addCircle(root, grassDark, -10.7, 0.009, -2.2, 5.5, 48)

  // Paths form a simple loop around the meadow, with small connectors to every zone.
  addBox(root, path, 0, 0.025, 7.8, 4.1, 0.04, 16, 0)
  addBox(root, path, 0, 0.026, -7.8, 4.1, 0.04, 12, 0)
  addBox(root, path, -6.3, 0.026, -2.2, 10.2, 0.04, 2.5, 0)
  addBox(root, path, 6.3, 0.026, -3.2, 10.2, 0.04, 2.5, 0)
  addBox(root, path, 5.9, 0.027, 6.7, 8.8, 0.04, 2.2, -0.55)
  addBox(root, path, -5.9, 0.027, 6.8, 8.8, 0.04, 2.2, 0.55)
  addBox(root, path, 7.5, 0.028, 9.3, 9.4, 0.04, 2.1, -0.7)
  addBox(root, path, -8.5, 0.028, 10.1, 9.4, 0.04, 2.1, 0.55)

  // Welcome plaza.
  addCircle(root, stone, 0, 0.035, 6.5, 6.3, 64)
  addCircle(root, flatMaterial('#ead9be', 0.7), 0, 0.047, 6.5, 5.5, 64)
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2
    addCylinder(root, stone, Math.cos(angle) * 5.9, 0.11, 6.5 + Math.sin(angle) * 5.9, 0.16, 0.22, 0.22, 10)
  }

  // Central fountain and meeting ring.
  addCircle(root, stone, 0, 0.055, 0, 2.8, 64)
  addCircle(root, waterMat, 0, 0.07, 0, 2.25, 64)
  addCylinder(root, stone, 0, 0.36, 0, 0.42, 0.62, 0.56, 32)
  addCylinder(root, stone, 0, 0.72, 0, 0.62, 0.28, 0.2, 40)
  addCylinder(root, waterMat, 0, 0.82, 0, 0.43, 0.43, 0.035, 40)
  const water = addMesh(
    root,
    new THREE.CylinderGeometry(0.035, 0.07, 1.45, 20),
    new THREE.MeshBasicMaterial({ color: '#bde9ef', transparent: true, opacity: 0.7 }),
    V3(0, 1.2, 0),
  )
  water.castShadow = false
  addMesh(root, new THREE.SphereGeometry(0.09, 14, 10), flatMaterial('#dff8f7'), V3(0, 1.92, 0)).castShadow = false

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
  for (const x of [-15.6, -6.3]) addBox(root, wood, x, 0.42, -2, 0.12, 0.84, 6.8)
  for (const z of [-5.5, 1.3]) addBox(root, wood, -11, 0.42, z, 9.4, 0.84, 0.12)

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
  for (const x of [9.1, 11, 12.9]) makeBench(root, x, -1.4, Math.PI)

  // Pond.
  addCircle(root, stone, 0, 0.03, -13, 5.2, 64)
  const pond = addCircle(root, waterMat, 0, 0.055, -13, 4.45, 64)
  for (let i = 0; i < 18; i++) {
    const angle = i * 1.73
    const radius = 4.45 + (i % 3) * 0.22
    addMesh(root, new THREE.IcosahedronGeometry(0.24 + (i % 4) * 0.04, 0), stone, V3(Math.cos(angle) * radius, 0.18, -13 + Math.sin(angle) * radius))
  }
  for (const [x, z] of [[-1.8, -12.4], [1.7, -14.2], [0.5, -10.9]]) {
    addCircle(root, standardMaterial('#82a76f', 0.9), x, 0.075, z, 0.4 + Math.abs(x) * 0.06, 24)
    addMesh(root, new THREE.IcosahedronGeometry(0.08, 0), pink, V3(x + 0.08, 0.1, z)).castShadow = false
  }
  for (const [x, z] of [[-4.9, -8.8], [4.8, -9.2], [-4.2, -16.5]]) addCylinder(root, darkLeaf, x, 0.52, z, 0.11, 0.18, 1.04, 8)

  // Little stage.
  addCircle(root, flatMaterial('#d7b5ae', 0.35), 0, 0.047, 11, 5.2, 48)
  addBox(root, standardMaterial('#b88d69', 0.95), 0, 0.2, 11, 7.2, 0.4, 4.6)
  addBox(root, standardMaterial('#9e6f58', 0.95), 0, 0.22, 8.9, 7.4, 0.46, 0.34)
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

  // Grove and background trees.
  addCircle(root, flatMaterial('#adc59d', 0.4), -14, 0.048, 9, 4.8, 48)
  for (const [x, z, scale, tone] of [
    [-17, 12, 1.05, 0], [-12, 12.5, 0.92, 1], [-16, 6.5, 0.85, 2], [-10.5, 7.8, 1.1, 0], [-19, 16.5, 1.2, 1],
    [-20, 2, 1.2, 0], [-18, -5, 0.9, 2], [-16, -11, 1.2, 1], [-10, -16, 1.0, 0],
    [19, -14, 1.1, 2], [16, -17, 1.0, 0], [20, 1, 1.2, 1], [18, 15, 1.0, 0],
    [6, 17, 1.1, 2], [-5, 18, 1.0, 1], [7, -19, 1.0, 0], [-7, -18, 1.1, 2], [21, 9, 1.1, 1], [-21, 11, 1, 0],
  ] as const) makeTree(root, x, z, scale, tone)

  // Benches, lamps and signage.
  for (const [x, z, yaw] of [[-3, 7.8, 0], [3, 4.7, Math.PI], [-4, 2.7, Math.PI], [4.8, 0.8, 0]]) makeBench(root, x, z, yaw)
  const lampLights: THREE.PointLight[] = []
  for (const [x, z] of [[-6, 8], [6.2, 7.8], [-8.5, -6], [8.7, -6.7], [-14, 12.8], [15.5, 8.3], [0, -7.7], [0, 14.8]]) {
    lampLights.push(makeLamp(root, x, z))
  }
  for (const [label, x, z, yaw] of [
    ['WELCOME PLAZA', -4.8, 9.3, 0],
    ['PLAY GARDEN', -15.8, -5, 0],
    ['QUIET REST', 15.5, -5.4, 0],
    ['RIPPLE POND', 4.9, -9.4, 0],
    ['LITTLE STAGE', 4.8, 13.2, 0],
    ['MEMORY CORNER', 18.1, 6.5, 0],
    ['WHISPER GROVE', -18.2, 5.4, 0],
  ] as const) makeSign(root, label, x, z, yaw)

  // POI rings are intentionally subtle; they are mostly guide markers for the map and demo.
  const poiRings = new Map<string, THREE.Mesh>()
  for (const poi of WORLD_POIS) {
    const ring = addMesh(
      root,
      new THREE.RingGeometry(0.66, 0.78, 36),
      new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
      V3(poi.position.x, 0.075, poi.position.z),
      undefined,
      new THREE.Euler(-Math.PI / 2, 0, 0),
    )
    ring.castShadow = false
    poiRings.set(poi.id, ring)
  }

  // Small decorative flowers and stones.
  for (let i = 0; i < 90; i++) {
    const angle = i * 2.39996
    const radius = 6 + (i % 17) * 0.92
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
  ball.castShadow = true
  ball.receiveShadow = false

  // Rain particles and night fireflies are hidden unless the weather mode asks for them.
  const rainPositions = new Float32Array(840 * 3)
  for (let i = 0; i < 840; i++) {
    const t = i / 840
    rainPositions[i * 3] = Math.sin(i * 7.31) * 25
    rainPositions[i * 3 + 1] = 4 + (i % 24) * 0.72
    rainPositions[i * 3 + 2] = Math.cos(i * 5.17) * 25 + (t - 0.5) * 2
  }
  const rainGeometry = new THREE.BufferGeometry()
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3))
  const rain = new THREE.Points(
    rainGeometry,
    new THREE.PointsMaterial({ color: '#dce8eb', size: 0.045, transparent: true, opacity: 0.72, depthWrite: false }),
  )
  rain.visible = false
  root.add(rain)

  const fireflyPositions = new Float32Array(52 * 3)
  for (let i = 0; i < 52; i++) {
    const angle = i * 2.37
    const radius = 6 + (i % 12) * 1.1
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
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -24
  sun.shadow.camera.right = 24
  sun.shadow.camera.top = 24
  sun.shadow.camera.bottom = -24
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 70
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#dce9ff', 0.45)
  fill.position.set(12, 12, -12)
  scene.add(fill)

  // Faint backdrop hills keep the horizon from feeling like an empty plane.
  for (const [x, z, scale, color] of [
    [-28, -22, 5.8, '#8eaa85'], [0, -29, 7.2, '#9ab58e'], [27, -21, 5.8, '#87a57f'],
    [-30, 6, 5.2, '#9ab48a'], [30, 8, 5.2, '#8eaa85'],
  ] as const) {
    const hill = addMesh(
      root,
      new THREE.SphereGeometry(scale, 20, 12),
      standardMaterial(color, 1),
      V3(x, -scale * 0.45, z),
      V3(1, 0.55, 1),
    )
    hill.castShadow = false
    hill.receiveShadow = false
  }

  return { root, sun, hemi, water: pond, rain, fireflies, lampLights, poiRings, ball }
}

export interface PlayerAvatarParts {
  group: THREE.Group
  legs: THREE.Group[]
  arms: THREE.Group[]
  body: THREE.Mesh
  head: THREE.Mesh
}

export function createPlayerAvatar(color: string): PlayerAvatarParts {
  const group = new THREE.Group()
  const skin = standardMaterial('#d7a884', 0.9)
  const cloth = standardMaterial(color, 0.85)
  const hair = standardMaterial('#44362f', 0.95)
  const shoe = standardMaterial('#3c3a36', 0.9)

  const body = addMesh(group, new THREE.CapsuleGeometry(0.3, 0.5, 10, 20), cloth, V3(0, 1.0, 0))
  const head = addMesh(group, new THREE.SphereGeometry(0.27, 24, 18), skin, V3(0, 1.62, 0))
  const hairCap = addMesh(
    group,
    new THREE.SphereGeometry(0.285, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hair,
    V3(0, 1.68, 0),
  )
  hairCap.rotation.x = 0.02
  addMesh(group, new THREE.SphereGeometry(0.025, 10, 8), standardMaterial('#2c2522', 0.5), V3(-0.09, 1.64, 0.24))
  addMesh(group, new THREE.SphereGeometry(0.025, 10, 8), standardMaterial('#2c2522', 0.5), V3(0.09, 1.64, 0.24))
  addMesh(group, new THREE.SphereGeometry(0.02, 10, 8), standardMaterial('#a16e62', 0.6), V3(0, 1.58, 0.255))

  const legs: THREE.Group[] = []
  const arms: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const leg = new THREE.Group()
    leg.position.set(side * 0.14, 0.62, 0)
    const legMesh = addCylinder(leg, cloth, 0, -0.26, 0, 0.09, 0.11, 0.52, 12)
    legMesh.castShadow = true
    addBox(leg, shoe, 0, -0.54, 0.05, 0.2, 0.12, 0.32)
    group.add(leg)
    legs.push(leg)

    const arm = new THREE.Group()
    arm.position.set(side * 0.36, 1.2, 0)
    const armMesh = addCylinder(arm, skin, 0, -0.23, 0, 0.07, 0.08, 0.44, 12)
    armMesh.castShadow = true
    arm.rotation.z = side * -0.08
    group.add(arm)
    arms.push(arm)
  }
  group.userData.avatarParts = { group, legs, arms, body, head }
  return { group, legs, arms, body, head }
}

export function createHeartSprite() {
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
}

export { addBox, addCircle, addCylinder, addMesh, flatMaterial, makeTree }
