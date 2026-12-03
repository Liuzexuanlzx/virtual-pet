import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { ModelLayer } from './doodleResidents'

const size = 12
const edge = size / 2
const divisions = 116
const lake = { x: 2.05, z: 4.03, rx: 3.42, rz: 2.48, y: 0.08 }
const lakeDistance = (x: number, z: number) =>
  Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) + Math.sin(x * 1.5 + z * 1.2) * 0.045

const peaks = [
  [-2.2, -4.35, 6.45, 3.05, 3.7], [-0.68, -4.77, 6.0, 2.65, 3.15],
  [-3.9, -4.88, 4.25, 2.62, 3.21], [1.05, -4.04, 4.5, 2.7, 3.3],
  [2.67, -4.7, 3.7, 2.45, 3.4], [4.2, -4.45, 3.19, 2.36, 2.92],
  [5.67, -3.72, 2.48, 2.7, 2.8],
]

function ground(x: number, z: number) {
  const foothill = 0.3 + 1.12 * Math.exp(-((x + 0.6) ** 2 / 42 + (z + 1.72) ** 2 / 8))
  let ridge = 0
  for (const [cx, cz, height, rx, rz] of peaks) {
    const dx = (x - cx) / rx
    const dz = (z - cz) / rz
    const angle = Math.atan2(dz, dx)
    const distance = Math.hypot(dx, dz) * (1 + Math.sin(angle * 5 + cx) * 0.18 + Math.cos(angle * 3) * 0.1)
    const slope = height * Math.max(0, 1 - distance) ** 1.17
    ridge = Math.max(ridge, slope)
  }
  const ridges = (Math.sin(x * 3.8 + z * 1.16) * 0.16 + Math.cos(x * 7.65 - z * 1.25) * 0.092)
    * T.MathUtils.smoothstep(ridge, 0.6, 2.9)
  return T.MathUtils.lerp(-0.32, foothill + ridge + ridges, T.MathUtils.smoothstep(lakeDistance(x, z), 0.7, 1.12))
}

export function mountAlpineModel(canvas: HTMLCanvasElement, still: boolean, onLoss: () => void, populate?: ModelLayer) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-9, 9, 8, -8, 0.1, 70)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.85
  controls.maxZoom = 2.3
  controls.minPolarAngle = 0.39
  controls.maxPolarAngle = 1.4
  const reset = () => {
    controls.target.set(0, 2.02, -0.26)
    camera.position.set(13.5, 12.15, 17.2)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
  }
  reset()
  scene.add(new T.HemisphereLight('#f5e5d3', '#8a8290', 1.52))
  const sun = new T.DirectionalLight('#ffce9b', 2.45)
  sun.position.set(-8, 11, 3.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, far: 36 })
  sun.shadow.normalBias = 0.038
  scene.add(sun)

  let seed = 8679
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mat = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.96 })
  const cube = new T.BoxGeometry()
  const rock = new T.IcosahedronGeometry(1, 0)
  const prism = new T.CylinderGeometry(0.68, 1, 1, 7)
  const add = (geo: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const land = new T.PlaneGeometry(size, size, divisions, divisions).rotateX(-Math.PI / 2)
  const positions = land.getAttribute('position')
  const colors: number[] = []
  const sandy = new T.Color('#ae835b')
  const litter = new T.Color('#55533b')
  const stone = new T.Color('#ac755a')
  const highlight = new T.Color('#e3a17d')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i)
    const y = ground(x, z)
    positions.setY(i, y)
    const grain = 0.5 + Math.sin(4.1 * x + 1.3 * z) * 0.24 + Math.sin(x * 8 - z * 5) * 0.16
    const tint = sandy.clone().lerp(litter, T.MathUtils.smoothstep(y, 0.55, 1.95))
    tint.lerp(stone, T.MathUtils.smoothstep(y, 1.44, 3.7))
    tint.lerp(highlight, T.MathUtils.smoothstep(y, 2.65, 6.9) * 0.78)
    tint.multiplyScalar(0.85 + grain * 0.28 + random() * 0.055)
    colors.push(tint.r, tint.g, tint.b)
  }
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  land.computeVertexNormals()
  add(land, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0, 0, 0, 1, 1, 1)

  const layers = ['#ad7e5d', '#896249', '#604a40'].map(mat)
  const sideAt = (side: number, i: number) => {
    const p = i / divisions * size - edge
    return [[p, edge], [edge, -p], [-p, -edge], [-edge, p]][side]
  }
  const levels = (x: number, z: number) => {
    const y = ground(x, z)
    return [y, y * 0.68 - 0.32, y * 0.34 - 0.84, -1.4]
  }
  for (let side = 0; side < 4; side++) {
    layers.forEach((material, layer) => {
      const points = []
      for (let i = 0; i < divisions; i++) {
        const [x, z] = sideAt(side, i)
        const [xx, zz] = sideAt(side, i + 1)
        const a = levels(x, z)
        const b = levels(xx, zz)
        points.push(x, a[layer], z, x, a[layer + 1], z, xx, b[layer], zz,
          x, a[layer + 1], z, xx, b[layer + 1], zz, xx, b[layer], zz)
      }
      const face = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
      face.computeVertexNormals()
      add(face, material, 0, 0, 0, 1, 1, 1)
    })
  }
  add(cube, layers[2], 0, -1.375, 0, 12, 0.05, 12)

  // The terrain hides the portion of the flat water plane above the shoreline.
  const water = new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2)
  const waterMaterial = new T.MeshStandardMaterial({ color: '#3b6971', roughness: 0.48, metalness: 0.045 })
  const lakeSurface = add(water, waterMaterial, 0, lake.y, 0, 1, 1, 1)
  lakeSurface.castShadow = false
  const lakeFace = mat('#315963')
  const waterCut: number[] = []
  for (let i = 0; i < divisions; i++) {
    const x = i / divisions * size - edge
    const right = (i + 1) / divisions * size - edge
    const low = Math.min(ground(x, edge), lake.y)
    const lowRight = Math.min(ground(right, edge), lake.y)
    if (low === lake.y && lowRight === lake.y) continue
    waterCut.push(x, lake.y, edge, x, low, edge, right, lake.y, edge,
      x, low, edge, right, lowRight, edge, right, lake.y, edge)
  }
  const waterCutGeometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(waterCut, 3))
  waterCutGeometry.computeVertexNormals()
  add(waterCutGeometry, lakeFace, 0, 0, 0.002, 1, 1, 1).castShadow = false
  const dummy = new T.Object3D()
  const shimmerGeo = new T.CircleGeometry(1, 8).rotateX(-Math.PI / 2)
  const shimmer = new T.InstancedMesh(shimmerGeo, new T.MeshBasicMaterial({ color: '#b1c8b3', transparent: true, opacity: 0.34, depthWrite: false }), 104)
  const waves = Array.from({ length: shimmer.count }, () => {
    let x: number
    let z: number
    do {
      x = -0.85 + random() * 5.65
      z = 2.12 + random() * 3.76
    } while (lakeDistance(x, z) > 0.82 || ground(x, z) > lake.y - 0.035)
    return { x, z, length: 0.023 + random() * 0.18, phase: random() * 6.28 }
  })
  shimmer.frustumCulled = false
  scene.add(shimmer)
  const moveWater = (t: number) => {
    waves.forEach(({ x, z, length, phase }, i) => {
      dummy.position.set(x + Math.sin(t * 0.8 + phase) * 0.078, lake.y + 0.008, z)
      dummy.rotation.set(0, -0.12, 0)
      dummy.scale.set(length * (0.73 + 0.24 * Math.sin(t + phase)), 1, 0.009)
      dummy.updateMatrix()
      shimmer.setMatrixAt(i, dummy.matrix)
    })
    shimmer.instanceMatrix.needsUpdate = true
  }

  const pineGeo = new T.IcosahedronGeometry(1, 1)
  const forest = new T.InstancedMesh(pineGeo, new T.MeshStandardMaterial({ roughness: 1 }), 4400)
  const trunks = new T.InstancedMesh(prism, mat('#5c473c'), 950)
  const green = ['#394c43', '#53624a', '#68704b', '#415950', '#77754c'].map(hex => new T.Color(hex))
  let foliage = 0
  let stems = 0
  for (let i = 0; i < 840; i++) {
    const x = -5.76 + random() * 11.52
    const z = -4.5 + random() * 8.55
    const y = ground(x, z)
    const camp = x < -2.35 && z > 0.72 + (x + 3.85) ** 2 * 0.09
    if (camp || y > 3.02 || z > 2.35 + 0.3 * Math.sin(x * 1.9) || lakeDistance(x, z) < 1.12) continue
    if (y > 2.05 && random() < 0.58) continue
    const h = 0.69 + random() ** 1.42 * 1.19
    const width = h * (0.15 + random() * 0.087)
    const lean = (random() - 0.5) * 0.19
    dummy.position.set(x, y + h * 0.44, z)
    dummy.rotation.set(0, 0, lean)
    dummy.scale.set(h * 0.043, h * 0.88, h * 0.043)
    dummy.updateMatrix()
    trunks.setMatrixAt(stems++, dummy.matrix)
    const tint = green[Math.floor(random() * green.length)]
    for (let tier = 0; tier < 6; tier++) {
      const r = width * (1.06 - tier * 0.13)
      dummy.position.set(x + (random() - 0.5) * r * 0.5 - tier * lean * h * 0.12, y + h * (0.29 + tier * 0.12), z + (random() - 0.5) * r * 0.58)
      dummy.rotation.set(random() * 0.17, random() * 6.28, lean)
      dummy.scale.set(r * (0.9 + random() * 0.36), h * (0.105 + tier * 0.009), r * (0.87 + random() * 0.39))
      dummy.updateMatrix()
      forest.setMatrixAt(foliage, dummy.matrix)
      forest.setColorAt(foliage++, tint.clone().multiplyScalar(0.83 + tier * 0.038 + random() * 0.16))
    }
  }
  trunks.count = stems
  forest.count = foliage
  forest.castShadow = forest.receiveShadow = true
  trunks.receiveShadow = true
  scene.add(trunks, forest)

  const pebble = new T.InstancedMesh(rock, mat('#9e8266'), 270)
  let stones = 0
  for (let i = 0; i < pebble.count; i++) {
    const x = -5.8 + random() * 11.6
    const z = 1.3 + random() * 4.5
    const y = ground(x, z)
    if (y < lake.y - 0.04) continue
    const s = 0.018 + random() ** 3 * 0.16
    dummy.position.set(x, y, z)
    dummy.rotation.set(random(), random() * 6.28, random())
    dummy.scale.set(s * 1.3, s * 0.65, s)
    dummy.updateMatrix()
    pebble.setMatrixAt(stones++, dummy.matrix)
  }
  pebble.count = stones
  pebble.receiveShadow = true
  scene.add(pebble)

  const groundAtCamp = ground(-3.28, 2.85)
  const canvasMaterial = mat('#af6340')
  canvasMaterial.side = T.DoubleSide
  const darkCanvas = mat('#6d4337')
  darkCanvas.side = T.DoubleSide
  const tent = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.66, 0, 0.67, 0, 1.13, 0.67, -0.66, 0, -0.67, 0, 1.13, 0.67, 0, 1.13, -0.67, -0.66, 0, -0.67,
    0, 1.13, 0.67, 0.66, 0, 0.67, 0, 1.13, -0.67, 0.66, 0, 0.67, 0.66, 0, -0.67, 0, 1.13, -0.67,
  ], 3))
  tent.computeVertexNormals()
  add(tent, canvasMaterial, -3.28, groundAtCamp, 2.85, 1, 1, 1)
  const doorway = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.65, 0, 0, 0.65, 0, 0, 0, 1.11, 0,
  ], 3))
  doorway.computeVertexNormals()
  add(doorway, darkCanvas, -3.28, groundAtCamp, 3.51, 1, 1, 1)
  const canvasTrim = mat('#d69a61')
  const bar = (a: T.Vector3, b: T.Vector3, width: number, material: T.Material) => {
    const middle = a.clone().lerp(b, 0.5)
    const beam = add(cube, material, middle.x, middle.y, middle.z, width, a.distanceTo(b), width)
    beam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    return beam
  }
  for (const sign of [-1, 1]) {
    bar(new T.Vector3(-3.28, groundAtCamp + 1.13, 3.53), new T.Vector3(-3.28 + sign * 0.66, groundAtCamp, 3.53), 0.024, canvasTrim)
    bar(new T.Vector3(-3.28 + sign * 0.52, groundAtCamp + 0.22, 3.54), new T.Vector3(-3.28 + sign * 0.96, groundAtCamp + 0.025, 3.89), 0.013, canvasTrim)
  }

  const vehicleX = -4.86
  const vehicleZ = 3.2
  const vehicleY = ground(vehicleX, vehicleZ)
  const body = mat('#9d8661')
  const glass = mat('#596568')
  const rubber = mat('#3e3c36')
  const carRoof = mat('#baa080')
  const tire = new T.CylinderGeometry(0.19, 0.19, 0.14, 11).rotateZ(Math.PI / 2)
  add(cube, body, vehicleX, vehicleY + 0.37, vehicleZ, 0.82, 0.37, 1.48)
  add(cube, body, vehicleX, vehicleY + 0.66, vehicleZ - 0.13, 0.73, 0.42, 0.78)
  add(cube, glass, vehicleX, vehicleY + 0.71, vehicleZ + 0.267, 0.59, 0.22, 0.04)
  add(cube, carRoof, vehicleX, vehicleY + 0.88, vehicleZ - 0.13, 0.8, 0.085, 0.85)
  add(cube, rubber, vehicleX, vehicleY + 0.28, vehicleZ + 0.75, 0.9, 0.09, 0.09)
  for (const sign of [-1, 1]) {
    add(cube, glass, vehicleX + sign * 0.37, vehicleY + 0.71, vehicleZ - 0.13, 0.025, 0.21, 0.52)
    add(cube, canvasTrim, vehicleX + sign * 0.3, vehicleY + 0.41, vehicleZ + 0.75, 0.14, 0.1, 0.04)
    for (const z of [-0.45, 0.48]) add(tire, rubber, vehicleX + sign * 0.43, vehicleY + 0.2, vehicleZ + z, 1, 1, 1)
  }
  add(cube, canvasMaterial, vehicleX, vehicleY + 0.98, vehicleZ - 0.2, 0.42, 0.13, 0.45)
  const fireX = -2.72
  const fireZ = 4.05
  const fireY = ground(fireX, fireZ)
  const fireStone = mat('#6f6251')
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2
    add(rock, fireStone, fireX + Math.cos(a) * 0.23, fireY + 0.045, fireZ + Math.sin(a) * 0.21, 0.085, 0.075, 0.084)
  }
  const flameGeo = new T.IcosahedronGeometry(1, 0)
  const flame = add(flameGeo, new T.MeshBasicMaterial({ color: '#f0a456' }), fireX, fireY + 0.17, fireZ, 0.11, 0.25, 0.105)
  const inner = add(flameGeo, new T.MeshBasicMaterial({ color: '#ffe1a2' }), fireX + 0.027, fireY + 0.13, fireZ + 0.06, 0.07, 0.13, 0.071)
  flame.castShadow = inner.castShadow = false
  const firelight = new T.PointLight('#ffae63', 3, 3, 2)
  firelight.position.set(fireX, fireY + 0.35, fireZ)
  scene.add(firelight)

  const layer = populate?.(scene, camera, {
    terrainHeight: ground,
    water: { x: lake.x, z: lake.z, rx: lake.rx * 0.79, rz: lake.rz * 0.71, y: lake.y },
    land: { x: -4.85, z: 4.22, width: 3.15, depth: 1.25 },
  })
  let running = true
  let time = 0
  const paint = (dt = 0) => {
    if (!running) return
    layer?.update(time, dt)
    renderer.render(scene, camera)
  }
  const redraw = () => paint()
  const resize = new ResizeObserver(() => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const halfHeight = Math.max(7.02, 8.53 * height / width)
    const halfWidth = halfHeight * width / height
    Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight })
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    paint()
  })
  resize.observe(canvas)
  controls.addEventListener('change', redraw)
  const handleLoss = (event: Event) => {
    event.preventDefault()
    running = false
    renderer.setAnimationLoop(null)
    onLoss()
  }
  canvas.addEventListener('webglcontextlost', handleLoss)
  moveWater(0)
  renderer.shadowMap.needsUpdate = true
  const setMotion = (moving: boolean) => {
    if (!running) return
    if (!moving) {
      renderer.setAnimationLoop(null)
      redraw()
      return
    }
    let previous: number | undefined
    renderer.setAnimationLoop(now => {
      const dt = Math.min(0.05, (now - (previous ?? now)) / 1000)
      previous = now
      time += dt
      const t = time
      moveWater(t)
      flame.scale.y = 0.23 + Math.sin(t * 11) * 0.037 + Math.cos(t * 17) * 0.014
      flame.rotation.z = Math.sin(t * 9) * 0.18
      firelight.intensity = 2.7 + Math.sin(t * 12) * 0.55
      paint(dt)
    })
  }
  setMotion(!still)
  return {
    reset, redraw, setMotion,
    dispose() {
      running = false
      renderer.setAnimationLoop(null)
      resize.disconnect()
      controls.removeEventListener('change', redraw)
      layer?.dispose()
      controls.dispose()
      canvas.removeEventListener('webglcontextlost', handleLoss)
      const geometries = new Set<T.BufferGeometry>()
      const materials = new Set<T.Material>()
      scene.traverse(object => {
        if (object instanceof T.InstancedMesh) object.dispose()
        if (object instanceof T.Mesh) {
          geometries.add(object.geometry)
          if (object.material instanceof T.Material) materials.add(object.material)
        }
      })
      geometries.forEach(geometry => geometry.dispose())
      materials.forEach(material => material.dispose())
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
