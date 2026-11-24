import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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

function pseudoRandom(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function addGroundDensity(root: THREE.Group) {
  const grassGeometry = new THREE.ConeGeometry(0.045, 0.17, 4)
  const grassMaterial = new THREE.MeshLambertMaterial({ color: '#a0bd84' })
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 900)
  grass.castShadow = false
  grass.receiveShadow = false
  const dummy = new THREE.Object3D()
  const colors = [new THREE.Color('#9dbc82'), new THREE.Color('#b0c993'), new THREE.Color('#86aa75'), new THREE.Color('#c2d4a3')]
  for (let i = 0; i < 900; i++) {
    const angle = pseudoRandom(i + 1) * Math.PI * 2
    const radius = 7 + Math.sqrt(pseudoRandom(i + 19)) * 64
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    dummy.position.set(x, 0.105, z)
    dummy.rotation.y = pseudoRandom(i + 41) * Math.PI
    const scale = 0.4 + pseudoRandom(i + 73) * 0.7
    dummy.scale.set(0.75 + pseudoRandom(i + 97) * 0.5, scale, 0.75 + pseudoRandom(i + 113) * 0.5)
    dummy.updateMatrix()
    grass.setMatrixAt(i, dummy.matrix)
    grass.setColorAt(i, colors[i % colors.length])
  }
  grass.instanceMatrix.needsUpdate = true
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true
  root.add(grass)

  const flowerGeometry = new THREE.IcosahedronGeometry(0.055, 0)
  const flowerMaterial = new THREE.MeshStandardMaterial({ color: '#f1d58f', roughness: 0.9 })
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, 420)
  const flowerColors = [new THREE.Color('#f1d58f'), new THREE.Color('#dda0b4'), new THREE.Color('#f4ebd4'), new THREE.Color('#c5a4d3')]
  for (let i = 0; i < 420; i++) {
    const angle = pseudoRandom(i + 211) * Math.PI * 2
    const radius = 8 + Math.sqrt(pseudoRandom(i + 233)) * 63
    dummy.position.set(Math.cos(angle) * radius, 0.16 + pseudoRandom(i + 251) * 0.08, Math.sin(angle) * radius)
    dummy.rotation.set(0, pseudoRandom(i + 271) * Math.PI, 0)
    dummy.scale.setScalar(0.65 + pseudoRandom(i + 293) * 0.8)
    dummy.updateMatrix()
    flowers.setMatrixAt(i, dummy.matrix)
    flowers.setColorAt(i, flowerColors[i % flowerColors.length])
  }
  flowers.instanceMatrix.needsUpdate = true
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true
  flowers.castShadow = false
  root.add(flowers)
}

function makeCloud(root: THREE.Group, x: number, y: number, z: number, scale: number, phase: number) {
  const cloud = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.42, depthWrite: false })
  const offsets = [[0, 0, 0, 1], [-1.1, -0.1, 0.15, 0.72], [1.15, -0.05, -0.1, 0.78], [-2.1, -0.2, 0.05, 0.55], [2.1, -0.22, 0, 0.58]] as const
  for (const [ox, oy, oz, size] of offsets) {
    const puff = addMesh(cloud, new THREE.SphereGeometry(1.2 * size, 16, 10), material, V3(ox, oy, oz), V3(1.55, 0.62, 0.9))
    puff.castShadow = false
    puff.receiveShadow = false
  }
  cloud.position.set(x, y, z)
  cloud.scale.setScalar(scale)
  cloud.userData.phase = phase
  cloud.userData.homeX = x
  cloud.userData.keepDynamic = true
  root.add(cloud)
  return cloud
}

function makeButterfly(root: THREE.Group, x: number, z: number, color: string, phase: number) {
  const butterfly = new THREE.Group()
  const wingMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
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

function makeGroundTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#a8c78b'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 6200; i++) {
    const x = pseudoRandom(i + 7) * 512
    const y = pseudoRandom(i + 19) * 512
    const length = 1 + pseudoRandom(i + 37) * 5
    const light = i % 5 === 0
    ctx.strokeStyle = light ? 'rgba(226,236,196,.18)' : 'rgba(74,119,70,.12)'
    ctx.lineWidth = 0.7 + pseudoRandom(i + 53) * 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + length, y - length * 0.55)
    ctx.stroke()
  }
  for (let i = 0; i < 80; i++) {
    const x = pseudoRandom(i + 83) * 512
    const y = pseudoRandom(i + 101) * 512
    ctx.fillStyle = i % 2 ? 'rgba(226,213,155,.22)' : 'rgba(223,166,177,.14)'
    ctx.beginPath()
    ctx.arc(x, y, 1.2 + pseudoRandom(i + 131) * 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 10)
  texture.anisotropy = 4
  return texture
}

function makePathTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#d8c3a2'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 2800; i++) {
    const x = pseudoRandom(i + 191) * 512
    const y = pseudoRandom(i + 211) * 512
    const radius = 0.8 + pseudoRandom(i + 233) * 2.1
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,248,224,.22)' : 'rgba(120,100,78,.09)'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(14, 14)
  texture.anisotropy = 4
  return texture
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
  const highlightColors = ['#82a878', '#8db37f', '#96bd8b']
  const leafMat = standardMaterial(leafColors[tone % leafColors.length], 1)
  const highlightMat = standardMaterial(highlightColors[tone % highlightColors.length], 1)
  const trunk = addCylinder(root, trunkMat, x, 0.74 * scale, z, 0.14 * scale, 0.22 * scale, 1.48 * scale, 10)
  trunk.castShadow = true
  addBeamBetween(root, trunkMat, V3(x, 0.8 * scale, z), V3(x - 0.35 * scale, 1.72 * scale, z + 0.1 * scale), 0.065 * scale, 7)
  addBeamBetween(root, trunkMat, V3(x, 0.95 * scale, z), V3(x + 0.38 * scale, 1.75 * scale, z - 0.08 * scale), 0.055 * scale, 7)
  const offsets = [
    [0, 1.78, 0, 0.82, 0],
    [-0.48, 1.61, 0.08, 0.56, 0],
    [0.5, 1.59, -0.1, 0.61, 0],
    [0.07, 2.16, 0.16, 0.54, 1],
    [-0.18, 1.92, -0.36, 0.47, 1],
    [0.42, 1.92, 0.25, 0.42, 1],
  ] as const
  for (const [ox, oy, oz, radius, highlight] of offsets) {
    const leaf = addMesh(
      root,
      new THREE.IcosahedronGeometry(radius * scale, 1),
      highlight ? highlightMat : leafMat,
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
  rim: THREE.DirectionalLight
  water: THREE.Mesh
  rain: THREE.Points
  fireflies: THREE.Points
  lampLights: THREE.PointLight[]
  poiRings: Map<string, THREE.Mesh>
  ball: THREE.Mesh
  skyMaterial: THREE.ShaderMaterial
  clouds: THREE.Group[]
  butterflies: THREE.Group[]
  signs: THREE.Sprite[]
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

function mergeStaticWorldGeometry(root: THREE.Group) {
  root.updateMatrixWorld(true)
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
    const attributes = Object.keys(object.geometry.attributes)
      .sort()
      .map(name => `${name}:${object.geometry.getAttribute(name).itemSize}`)
      .join(',')
    const key = [
      materialBatchKey(object.material),
      object.geometry.index ? 'indexed' : 'plain',
      attributes,
      object.castShadow ? 1 : 0,
      object.receiveShadow ? 1 : 0,
    ].join('::')
    let batch = batches.get(key)
    if (!batch) {
      batch = {
        material: object.material,
        geometries: [],
        meshes: [],
        castShadow: object.castShadow,
        receiveShadow: object.receiveShadow,
      }
      batches.set(key, batch)
    }
    const geometry = object.geometry.clone()
    geometry.applyMatrix4(object.matrixWorld)
    batch.geometries.push(geometry)
    batch.meshes.push(object)
  })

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

export function buildWorldEnvironment(scene: THREE.Scene): WorldEnvironment {
  const root = new THREE.Group()
  root.name = 'world-environment'
  scene.add(root)

  const grass = new THREE.MeshStandardMaterial({ map: makeGroundTexture(), color: '#c4d6a7', roughness: 1 })
  const grassDark = standardMaterial('#88ad79', 1)
  const path = new THREE.MeshStandardMaterial({ map: makePathTexture(), color: '#ead9ba', roughness: 1 })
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

  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color('#89b8bd') },
      horizonColor: { value: new THREE.Color('#e3ead4') },
      sunColor: { value: new THREE.Color('#fff1c5') },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        float blend = smoothstep(-0.08, 0.72, h);
        vec3 color = mix(horizonColor, topColor, blend);
        float glow = pow(max(0.0, dot(normalize(vWorldPosition), normalize(vec3(-0.45, 0.35, 0.6)))), 12.0);
        color += sunColor * glow * 0.22;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const sky = addMesh(root, new THREE.SphereGeometry(198, 42, 26), skyMaterial, V3(0, 0, 0))
  sky.castShadow = false
  sky.receiveShadow = false
  sky.renderOrder = -20

  addCircle(root, grass, 0, 0, 0, 72, 192)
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
  addGroundDensity(root)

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

  // Great Oak: a large old tree with a ring of stone and timber seats.
  const oakTrunk = addCylinder(root, standardMaterial('#73533c', 1), 20, 3.1, 19, 1.35, 1.9, 6.2, 18)
  oakTrunk.castShadow = true
  for (const [angle, length] of [[0.2, 3.2], [1.7, 2.8], [3.1, 3.4], [4.5, 2.7], [5.7, 3.0]] as const) {
    const branch = addMesh(root, new THREE.CylinderGeometry(0.28, 0.55, length, 12), standardMaterial('#75563f', 1), V3(20 + Math.cos(angle) * length * 0.25, 5.2 + Math.sin(angle) * 0.35, 19 + Math.sin(angle) * length * 0.25))
    branch.rotation.z = Math.cos(angle) * 0.85
    branch.rotation.x = Math.sin(angle) * 0.7
  }
  for (const [x, y, z, s] of [[18.5, 7.6, 19.6, 2.9], [21.8, 7.9, 18.4, 3.3], [20.1, 8.2, 21.3, 2.8], [22.7, 7.3, 20.8, 2.5], [17.4, 7.2, 17.9, 2.4]] as const) {
    const crown = addMesh(root, new THREE.IcosahedronGeometry(s, 2), standardMaterial('#5f8a5d', 1), V3(x, y, z))
    crown.scale.set(1.1, 0.8, 1)
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI * 2 / 10
    makeBench(root, 20 + Math.cos(angle) * 4.6, 19 + Math.sin(angle) * 4.6, -angle + Math.PI / 2)
  }
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.3
    addMesh(root, new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.06, 0), stone, V3(20 + Math.cos(angle) * 3.8, 0.12, 19 + Math.sin(angle) * 3.8)).castShadow = false
  }

  // Willow Creek: a curved stream crossed by a small timber bridge.
  const creekMat = new THREE.MeshPhysicalMaterial({ color: '#72adb4', roughness: 0.12, metalness: 0.04, transparent: true, opacity: 0.83, clearcoat: 1 })
  addPathRibbon(root, creekMat, [[-31, -11], [-28, -14], [-25, -15.5], [-21, -18], [-17, -20.5], [-13, -22], [-10, -23]], 2.5, 0.042)
  const bridge = new THREE.Group()
  bridge.position.set(-21, 0, -18)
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
    const trunk = addCylinder(root, standardMaterial('#6f5a45', 1), x, 1.5 * scale, z, 0.16 * scale, 0.28 * scale, 3 * scale, 10)
    trunk.rotation.z = 0.08
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.39996
      const stem = addCylinder(root, darkLeaf, x + Math.cos(angle) * (1 + i * 0.05), (2.9 + (i % 3) * 0.4) * scale, z + Math.sin(angle) * (0.8 + i * 0.04), 0.025, 0.04, 2.2 * scale, 6)
      stem.rotation.z = Math.cos(angle) * 0.18
    }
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

  // Moon Lake: a broad lake, timber dock and lantern reflections.
  addCircle(root, waterMat, 0, 0.055, -43, 10.2, 96)
  for (let i = 0; i < 26; i++) {
    const angle = i * 1.73
    const radius = 10.3 + (i % 4) * 0.34
    addMesh(root, new THREE.IcosahedronGeometry(0.28 + (i % 4) * 0.05, 0), stone, V3(Math.cos(angle) * radius, 0.18, -43 + Math.sin(angle) * radius))
  }
  for (let i = 0; i < 12; i++) {
    const x = -1.1 + (i % 4) * 0.72
    const z = -34.7 - Math.floor(i / 4) * 2.1
    addBox(root, wood, x, 0.16, z, 2.6, 0.1, 0.2)
  }
  for (const side of [-1, 1]) {
    for (const z of [-35.2, -38, -40.8]) addBox(root, wood, side * 1.25, 0.55, z, 0.11, 0.9, 0.12)
    addBox(root, wood, side * 1.25, 0.98, -38, 0.1, 0.1, 6.9)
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
  for (const x of [34.5, 39, 43.5]) {
    addBox(root, wood, x, 0.78, 38, 4.2, 0.12, 2.8)
    for (const px of [-1.7, 1.7]) for (const pz of [-1.1, 1.1]) addBox(root, wood, x + px, 1.15, 38 + pz, 0.12, 2.3, 0.12)
    const canopy = addMesh(root, new THREE.ConeGeometry(2.75, 1.35, 4), new THREE.MeshStandardMaterial({ color: x === 39 ? '#d6a59c' : '#d3bc98', roughness: 0.95, side: THREE.DoubleSide }), V3(x, 2.55, 38), undefined, new THREE.Euler(0, Math.PI / 4, 0))
    canopy.rotation.y = Math.PI / 4
    addBox(root, wood, x, 0.72, 36.3, 3.5, 0.9, 0.2)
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
  const glass = new THREE.MeshPhysicalMaterial({ color: '#cde3df', roughness: 0.16, metalness: 0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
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
  for (let i = 0; i < 15; i++) {
    const angle = i * 1.73
    const radius = 4.3 + (i % 4) * 0.24
    addMesh(root, new THREE.IcosahedronGeometry(0.28 + (i % 4) * 0.06, 1), stone, V3(23.6 + Math.cos(angle) * radius, 0.2, -57.4 + Math.sin(angle) * radius))
  }
  const cliffRock = standardMaterial('#948e7d', 1)
  for (const [x, z, sx, sy, sz] of [
    [23.4, -63.6, 8.8, 3.2, 2.2], [18.2, -62.7, 3.4, 2.4, 1.8], [28.8, -62.5, 3.6, 2.7, 1.9],
  ] as const) addBox(root, cliffRock, x, sy / 2, z, sx, sy, sz)
  for (const [x, y, z, sx, sy, sz, turn] of [
    [17.2, 1.3, -62.1, 1.2, 1.35, .72, .3], [19.9, 2.6, -62.25, .9, .8, .62, -.2],
    [22.2, 2.9, -62.1, .7, .62, .55, .4], [25.1, 2.5, -62.15, .95, .9, .6, -.3],
    [27.1, 1.5, -62.05, 1.15, 1.25, .7, .25], [29.4, 2.3, -62.25, .85, .9, .58, -.4],
  ] as const) {
    const boulder = addMesh(root, new THREE.DodecahedronGeometry(1, 1), cliffRock, V3(x, y, z), V3(sx, sy, sz), new THREE.Euler(0, turn, .08))
    boulder.castShadow = true
  }
  for (let i = 0; i < 12; i++) {
    const x = 20.5 + (i % 6) * 1.2
    const z = -62.25 + Math.floor(i / 6) * 0.35
    addMesh(root, new THREE.IcosahedronGeometry(0.32 + (i % 3) * 0.08, 1), standardMaterial(i % 2 ? '#789d78' : '#8daa7d', 1), V3(x, 2.9 + (i % 2) * 0.25, z))
  }
  const waterSheet = new THREE.MeshBasicMaterial({ color: '#bce9ed', transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false })
  addMesh(root, new THREE.PlaneGeometry(2.3, 3.35), waterSheet, V3(23.4, 1.7, -62.15)).castShadow = false
  addMesh(root, new THREE.PlaneGeometry(1.3, 2.8), waterSheet, V3(25.1, 1.45, -62.05)).castShadow = false
  for (let i = 0; i < 6; i++) {
    addMesh(root, new THREE.RingGeometry(0.34 + i * 0.2, 0.38 + i * 0.2, 32), flatMaterial('#e5fbfa', 0.34 - i * 0.035), V3(23.6, 0.095, -56.2 + i * 0.12), undefined, new THREE.Euler(-Math.PI / 2, 0, 0)).castShadow = false
  }
  for (const [x, z] of [[18.6, -54.2], [19.1, -59.6], [28.8, -54.6], [29.1, -60.2], [16.4, -56.9]]) {
    makeTree(root, x, z, 0.92, Math.abs(x + z) % 3 | 0)
    for (let i = 0; i < 5; i++) {
      addCylinder(root, standardMaterial('#547b5d', 1), x + (i - 2) * 0.22, 0.45, z + 0.8 + (i % 2) * 0.18, 0.018, 0.03, 0.9, 5)
    }
  }
  for (const [x, z] of [[17.6, -47.2], [30.4, -48.8], [16.2, -64.2]]) lampLights.push(makeLamp(root, x, z))
  makeBench(root, 30.6, -56.8, -1.2)
  makeBench(root, 18.4, -50.4, 0.8)

  // Grove and background trees.
  addCircle(root, flatMaterial('#adc59d', 0.4), -15, 0.048, 10, 4.8, 48)
  for (const [x, z, scale, tone] of [
    [-17, 12, 1.05, 0], [-12, 12.5, 0.92, 1], [-16, 6.5, 0.85, 2], [-10.5, 7.8, 1.1, 0], [-19, 16.5, 1.2, 1],
    [-20, 2, 1.2, 0], [-18, -5, 0.9, 2], [-16, -11, 1.2, 1], [-10, -16, 1.0, 0],
    [19, -14, 1.1, 2], [16, -17, 1.0, 0], [20, 1, 1.2, 1], [18, 15, 1.0, 0],
    [6, 17, 1.1, 2], [-5, 18, 1.0, 1], [7, -19, 1.0, 0], [-7, -18, 1.1, 2], [21, 9, 1.1, 1], [-21, 11, 1, 0],
    [-29, 18, 1.35, 1], [-25, 25, 1.1, 2], [-17, 27, 1.2, 0], [-30, 3, 1.25, 2], [-31, -5, 1.15, 0],
    [28, 15, 1.25, 1], [27, 23, 1.2, 0], [30, -7, 1.3, 2], [29, -20, 1.1, 0], [9, 26, 1.1, 1], [-8, 27, 1.2, 2],
    [-48, 19, 1.35, 1], [-49, 42, 1.2, 2], [-33, 47, 1.15, 0], [-49, -18, 1.25, 2], [-44, -44, 1.1, 0], [-27, -48, 1.3, 1],
    [48, 20, 1.2, 1], [48, 43, 1.3, 0], [32, 47, 1.1, 2], [49, -17, 1.35, 1], [45, -44, 1.15, 2], [23, -49, 1.25, 0], [0, 49, 1.2, 1],
    [-70, 2, 1.35, 2], [-68, 24, 1.25, 0], [-58, -20, 1.2, 1], [-45, 58, 1.3, 2], [-21, 66, 1.2, 0],
    [7, 69, 1.25, 1], [28, 64, 1.2, 2], [50, 53, 1.3, 0], [69, 32, 1.25, 1], [70, -8, 1.2, 2],
    [62, -43, 1.3, 0], [38, -68, 1.25, 1], [5, -67, 1.2, 2], [-23, -65, 1.3, 0], [-55, -51, 1.2, 1],
  ] as const) makeTree(root, x, z, scale, tone)

  // Benches, lamps and signage.
  for (const [x, z, yaw] of [[-3, 7.8, 0], [3, 4.7, Math.PI], [-4, 2.7, Math.PI], [4.8, 0.8, 0]]) makeBench(root, x, z, yaw)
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
  ] as const) signs.push(makeSign(root, label, x, z, yaw))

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
  ball.castShadow = true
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
    new THREE.PointsMaterial({ color: '#dce8eb', size: 0.045, transparent: true, opacity: 0.42, depthWrite: false }),
  )
  rain.visible = false
  root.add(rain)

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
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -44
  sun.shadow.camera.right = 44
  sun.shadow.camera.top = 44
  sun.shadow.camera.bottom = -44
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 105
  sun.shadow.bias = -0.0004
  scene.add(sun)
  scene.add(sun.target)
  const fill = new THREE.DirectionalLight('#dce9ff', 0.4)
  fill.position.set(12, 12, -12)
  scene.add(fill)
  const rim = new THREE.DirectionalLight('#e8f2ff', 0.62)
  rim.position.set(-10, 8, -16)
  scene.add(rim)

  // Faint backdrop hills keep the horizon from feeling like an empty plane.
  for (const [x, z, scale, color] of [
    [-84, -56, 15.5, '#8eaa85'], [-34, -82, 17.2, '#9ab58e'], [24, -86, 16.2, '#87a57f'], [82, -54, 15.4, '#8eaa85'],
    [-88, 10, 15.2, '#9ab48a'], [87, 14, 15.4, '#8eaa85'], [-64, 74, 15.8, '#8faa86'], [63, 77, 16.1, '#91ad87'], [0, 88, 16.5, '#8fa88a'],
    [-45, -78, 11.8, '#a4ba94'], [62, -72, 12.2, '#9ab28c'], [72, 43, 12.5, '#9eb691'],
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

  const clouds: THREE.Group[] = []
  for (const [x, y, z, scale, phase] of [
    [-62, 24, -20, 1.9, 0.1], [8, 28, -64, 2.2, 1.2], [66, 23, 6, 1.8, 2.4],
    [-12, 28, 65, 2.0, 3.2], [62, 25, -42, 1.8, 4.7], [-68, 26, 32, 2.0, 5.4],
    [28, 27, 17, 1.7, 6.1], [-30, 30, -31, 1.8, 2.8],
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
  poiRings.forEach(ring => { ring.userData.keepDynamic = true })
  mergeStaticWorldGeometry(root)
  return { root, sun, hemi, rim, water: pond, rain, fireflies, lampLights, poiRings, ball, skyMaterial, clouds, butterflies, signs }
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

export function createSoftParticleSprite(color: string) {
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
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

export { addBox, addCircle, addCylinder, addMesh, flatMaterial, makeSoftShadow, makeTree }
