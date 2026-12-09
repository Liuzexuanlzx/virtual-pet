import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { ModelLayer } from './doodleResidents'
import { waterLevel, pondBounds, pondDistance, height } from '../../server/doodle-habitats.mjs'
import { applyStorybookRenderer, STORYBOOK_ART } from './artDirection'

const radius = 6
const pathX = (z: number) => -2.5 + 0.43 * Math.sin(z * 0.81) + z * 0.095
const pathDistance = (x: number, z: number) => Math.abs(x - pathX(z))

export function mountMeadowModel(canvas: HTMLCanvasElement, still: boolean, onLoss: () => void, populate?: ModelLayer) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  applyStorybookRenderer(renderer, STORYBOOK_ART.lighting.previewExposure)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-10, 10, 7, -7, 0.1, 80)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.8
  controls.maxZoom = 2.25
  controls.minPolarAngle = 0.38
  controls.maxPolarAngle = 1.36
  const reset = () => {
    camera.position.set(13, 12.5, 15)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.target.set(0, 0.23, 0)
    controls.update()
  }
  reset()
  scene.add(new T.HemisphereLight('#fff5e0', '#989c75', 1.72))
  const sun = new T.DirectionalLight('#ffe4ad', 2.05)
  sun.position.set(-7, 12, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 32 })
  sun.shadow.normalBias = 0.029
  sun.shadow.radius = 3
  scene.add(sun)

  const model = buildMeadowModel(true)
  scene.add(model.root)
  const layer = populate?.(scene, camera, model.layout)
  let time = 0
  let lost = false
  const paint = (dt = 0) => {
    if (lost) return
    layer?.update(time, dt)
    renderer.render(scene, camera)
  }
  const redraw = () => paint()
  const observer = new ResizeObserver(() => {
    const width = canvas.clientWidth
    const size = canvas.clientHeight
    if (!width || !size) return
    const half = Math.max(6.42, 9.15 * size / width)
    camera.left = -half * width / size
    camera.right = half * width / size
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    renderer.setSize(width, size, false)
    paint()
  })
  observer.observe(canvas)
  controls.addEventListener('change', redraw)
  const handleLoss = (event: Event) => {
    event.preventDefault()
    lost = true
    renderer.setAnimationLoop(null)
    onLoss()
  }
  canvas.addEventListener('webglcontextlost', handleLoss)
  renderer.shadowMap.needsUpdate = true
  model.update(0)
  const setMotion = (moving: boolean) => {
    if (lost) return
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
      model.update(time)
      paint(dt)
    })
  }
  setMotion(!still)
  return {
    reset, redraw, setMotion,
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      controls.removeEventListener('change', redraw)
      layer?.dispose()
      controls.dispose()
      canvas.removeEventListener('webglcontextlost', handleLoss)
      model.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      if (lost) scene.clear()
    },
  }
}

export function buildMeadowModel(preview = false) {
  const scene = new T.Group()
  let seed = 14623
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const material = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.95 })
  const cube = new T.BoxGeometry()
  const sphere = new T.IcosahedronGeometry(1, 1)
  const cylinder = new T.CylinderGeometry(0.68, 1, 1, 8)
  const add = (geometry: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, parent: T.Object3D = scene) => {
    const mesh = new T.Mesh(geometry, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const terrain = new T.PlaneGeometry(12, 12, 124, 124).rotateX(-Math.PI / 2)
  const vertices = terrain.getAttribute('position')
  const colors = []
  const field = new T.Color('#7c984a')
  const pale = new T.Color('#b0b467')
  const track = new T.Color('#c5a86a')
  const shore = new T.Color('#9f9864')
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i)
    const z = vertices.getZ(i)
    const y = height(x, z)
    vertices.setY(i, y)
    const noise = Math.sin(x * 1.3 + z * 2.1) * 0.13 + Math.sin(z * 0.89 - x * 1.91) * 0.14
    const tint = field.clone().lerp(pale, 0.35 + noise + random() * 0.2)
    const trail = z > -3.5 ? 1 - T.MathUtils.smoothstep(pathDistance(x, z), 0.34, 0.52) : 0
    tint.lerp(track, trail)
    tint.lerp(shore, (1 - T.MathUtils.smoothstep(pondDistance(x, z), 0.87, 1.05)) * 0.75)
    colors.push(tint.r, tint.g, tint.b)
  }
  terrain.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  terrain.computeVertexNormals()
  add(terrain, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0, 0, 0, 1, 1, 1)

  // Sample the same terrain along each cut face so the turf meets the soil exactly.
  const strata = ['#53672f', '#9c7952', '#bb9867', '#83644c'].map(material)
  strata.forEach(mat => { mat.side = T.DoubleSide })
  const rim = (side: number, sample: number) => {
    const p = -radius + 12 * sample / 124
    return [[p, radius], [radius, -p], [-p, -radius], [-radius, p]][side]
  }
  const levels = (x: number, z: number) => {
    const h = height(x, z)
    return [h, h - 0.16, -0.31 + h * 0.19, -0.74 + h * 0.08, -1.21]
  }
  for (let side = 0; side < 4; side++) {
    strata.forEach((mat, layer) => {
      const positions = []
      for (let step = 0; step < 124; step++) {
        const [x, z] = rim(side, step)
        const [xx, zz] = rim(side, step + 1)
        const a = levels(x, z)
        const b = levels(xx, zz)
        positions.push(x, a[layer], z, xx, b[layer], zz, x, a[layer + 1], z,
          x, a[layer + 1], z, xx, b[layer], zz, xx, b[layer + 1], zz)
      }
      const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geometry.computeVertexNormals()
      add(geometry, mat, 0, 0, 0, 1, 1, 1)
    })
  }
  add(cube, strata[3], 0, -1.185, 0, 12, 0.05, 12)

  const pondGeo = new T.CircleGeometry(1, 96).rotateX(-Math.PI / 2)
  const waterMat = new T.MeshStandardMaterial({ color: STORYBOOK_ART.palette.water, roughness: STORYBOOK_ART.materials.waterRoughness, transparent: true, opacity: 0.9 })
  const pond = add(pondGeo, waterMat, pondBounds.x, waterLevel, pondBounds.z,
    pondBounds.radiusX * 1.06, 1, pondBounds.radiusZ * 1.06)
  pond.castShadow = false
  const sheen = new T.MeshBasicMaterial({ color: '#c5e0ad', transparent: true, opacity: 0.44, depthWrite: false })
  const ripples: { mesh: T.Mesh; x: number; z: number; phase: number }[] = []
  for (let i = 0; i < 33; i++) {
    const a = random() * Math.PI * 2
    const r = Math.sqrt(random()) * 0.7
    const x = pondBounds.x + Math.cos(a) * r * pondBounds.radiusX
    const z = pondBounds.z + Math.sin(a) * r * pondBounds.radiusZ
    const mesh = add(pondGeo, sheen, x, waterLevel + 0.016, z, 0.08 + random() * 0.14, 1, 0.014)
    mesh.castShadow = false
    ripples.push({ mesh, x, z, phase: random() * 6.28 })
  }

  const dummy = new T.Object3D()
  const blade = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.035, 0, 0, 0.035, 0, 0, 0.029, 0.11, 0.026,
    -0.035, 0, 0, 0.029, 0.11, 0.026, -0.019, 0.11, 0.02,
    -0.019, 0.11, 0.02, 0.029, 0.11, 0.026, 0.058, 0.23, 0.075,
  ], 3))
  blade.computeVertexNormals()
  const grassMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: T.DoubleSide })
  const grass = new T.InstancedMesh(blade, grassMat, 29000)
  const grassColors = ['#61783c', '#849c51', '#9eb05c', '#b2b96c', '#6d8744'].map(color => new T.Color(color))
  let count = 0
  for (let i = 0; i < 10300; i++) {
    const x = (random() - 0.5) * 11.91
    const z = (random() - 0.5) * 11.91
    if (height(x, z) < waterLevel + 0.025 || (z > -3.5 && pathDistance(x, z) < 0.45)) continue
    const size = 0.58 + random() * 0.9 + 0.28 * Math.sin(x * 1.8 - z)
    for (let j = 0; j < 2; j++) {
      dummy.position.set(x + (j - 0.5) * 0.067, height(x, z) - 0.02, z)
      dummy.rotation.set(0, random() * 6.28, (random() - 0.5) * 0.35)
      dummy.scale.set(0.55 + random() * 0.65, size, size)
      dummy.updateMatrix()
      grass.setMatrixAt(count, dummy.matrix)
      grass.setColorAt(count++, grassColors[Math.floor(random() * grassColors.length)])
    }
  }
  grass.count = count
  grass.receiveShadow = true
  scene.add(grass)

  const flower = new T.InstancedMesh(sphere, new T.MeshStandardMaterial({ roughness: 1 }), 460)
  const flowers = ['#eee5b4', '#eee8cd', '#d7b45c'].map(color => new T.Color(color))
  count = 0
  for (let i = 0; i < 460; i++) {
    const x = (random() - 0.5) * 11.7
    const z = (random() - 0.5) * 11.7
    const y = height(x, z)
    if (y < 0.16 || (z > -3.5 && pathDistance(x, z) < 0.56)) continue
    dummy.position.set(x, y + 0.14, z)
    dummy.rotation.set(0, random() * 6.28, 0)
    dummy.scale.set(0.026 + random() * 0.021, 0.021, 0.037)
    dummy.updateMatrix()
    flower.setMatrixAt(count, dummy.matrix)
    flower.setColorAt(count++, flowers[i % 3])
  }
  flower.count = count
  flower.receiveShadow = true
  scene.add(flower)

  const wood = material('#755f43')
  const rails = material('#a08859')
  const leaf = [material('#48613a'), material('#637744'), material('#7c894d')]
  const rock = [material('#818264'), material('#666a51'), material('#949171')]
  for (let i = 0; i < 30; i++) {
    const a = random() * 6.28
    const r = 0.89 + random() * 0.18
    const x = pondBounds.x + Math.cos(a) * pondBounds.radiusX * r
    const z = pondBounds.z + Math.sin(a) * pondBounds.radiusZ * r
    const size = 0.08 + random() * 0.15
    add(sphere, rock[i % 3], x, height(x, z) + 0.055, z, size * 1.39, size * 0.63, size).rotation.y = a
  }
  for (const [x, z, size] of [[-4.5, 0.92, 0.52], [-4.6, -3, 0.4], [4.7, 4, 0.5], [-0.7, -4.8, 0.37], [-3.8, 4.5, 0.36]]) {
    add(sphere, rock[0], x, height(x, z), z, size * 1.35, size * 0.67, size).rotation.y = random() * 6.28
    add(sphere, rock[2], x + size, height(x + size, z), z + 0.16, size * 0.36, size * 0.45, size * 0.51)
  }
  for (const [x, z, size] of [[-4.9, -3.94, 1.6], [-5.22, -3.06, 1.24], [4.71, -3.8, 1.92], [5.21, -3.25, 1.55], [5.46, -2.67, 1.03]]) {
    const y = height(x, z)
    add(cylinder, wood, x, y + 0.33, z, 0.105, 0.73, 0.105)
    add(sphere, leaf[0], x, y + size * 0.64, z, size * 0.23, size * 0.69, size * 0.23).rotation.z = -0.08
    add(sphere, leaf[1], x - 0.09, y + size * 0.82, z, size * 0.17, size * 0.53, size * 0.19)
  }
  for (const [x, z, s] of [[4.5, -0.75, 0.85], [-4.9, 2.8, 0.79]]) {
    const y = height(x, z)
    add(cylinder, wood, x, y + 0.55, z, 0.14, 1.1, 0.14)
    for (let i = 0; i < 13; i++) {
      const a = random() * 6.28
      const r = Math.sqrt(random()) * s
      add(sphere, leaf[i % 3], x + Math.cos(a) * r, y + 1.2 + random() * 0.59, z + Math.sin(a) * r, 0.44, 0.37, 0.43)
    }
  }
  const fence = [-1.0, -0.05, 0.9, 1.85, 2.8, 3.75, 4.7]
  for (const [i, x] of fence.entries()) {
    const z = -4.76 + Math.sin(x * 0.4) * 0.34
    const y = height(x, z)
    add(cube, wood, x, y + 0.32, z, 0.13, 0.7, 0.14)
    const next = fence[i + 1]
    if (next === undefined) continue
    const zz = -4.76 + Math.sin(next * 0.4) * 0.34
    for (const rise of [0.21, 0.49]) {
      const start = new T.Vector3(x, y + rise, z)
      const end = new T.Vector3(next, height(next, zz) + rise, zz)
      const mid = start.clone().lerp(end, 0.5)
      const beam = add(cube, rails, mid.x, mid.y, mid.z, start.distanceTo(end), 0.07, 0.075)
      beam.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), end.sub(start).normalize())
    }
  }

  const millX = pathX(-3.48)
  const millZ = -3.62
  const millY = height(millX, millZ)
  const plaster = material('#ded4ae')
  const roof = material('#aa573f')
  const door = material('#4f6b64')
  const tower = new T.CylinderGeometry(0.5, 0.7, 2.25, 12)
  const cone = new T.ConeGeometry(0.74, 0.82, 12)
  add(tower, plaster, millX, millY + 1.08, millZ, 1, 1, 1)
  add(cone, roof, millX, millY + 2.58, millZ, 1, 1, 1)
  add(cube, door, millX, millY + 0.29, millZ + 0.642, 0.28, 0.57, 0.09)
  add(cube, door, millX + 0.18, millY + 1.26, millZ + 0.534, 0.17, 0.23, 0.08)
  const rotor = new T.Group()
  rotor.position.set(millX, millY + 1.91, millZ + 0.67)
  scene.add(rotor)
  add(sphere, wood, 0, 0, 0.04, 0.16, 0.16, 0.13, rotor)
  const sail = material('#d3bd85')
  for (let i = 0; i < 4; i++) {
    const arm = new T.Group()
    arm.rotation.z = i * Math.PI / 2
    rotor.add(arm)
    add(cube, wood, 0, 0.73, 0, 0.065, 1.47, 0.07, arm)
    add(cube, sail, 0.14, 1.01, 0.005, 0.23, 0.91, 0.036, arm)
    add(cube, wood, 0.265, 1.01, 0.022, 0.032, 0.91, 0.04, arm)
    for (let slat = 0; slat < 9; slat++) {
      add(cube, rails, 0.13, 0.57 + slat * 0.11, 0.031, 0.26, 0.029, 0.04, arm)
    }
  }

  let shadowTexture: T.CanvasTexture | undefined
  if (preview) {
    const shadowCanvas = document.createElement('canvas')
    shadowCanvas.width = shadowCanvas.height = 128
    const shadowCtx = shadowCanvas.getContext('2d')!
    const fade = shadowCtx.createRadialGradient(64, 64, 22, 64, 64, 64)
    fade.addColorStop(0, '#41453855')
    fade.addColorStop(1, '#41453800')
    shadowCtx.fillStyle = fade
    shadowCtx.fillRect(0, 0, 128, 128)
    shadowTexture = new T.CanvasTexture(shadowCanvas)
    const shadow = add(new T.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }), 0, -1.225, 0, 1, 1, 1)
    shadow.castShadow = false
  }
  const layout = {
    terrainHeight: height,
    walkable: (x: number, z: number) => pondDistance(x, z) > 1.04,
    water: { x: pondBounds.x, z: pondBounds.z, rx: pondBounds.radiusX * 0.87, rz: pondBounds.radiusZ * 0.87, y: waterLevel },
    land: { x: -4.35, z: 1.75, width: 3.9, depth: 2.65 },
  }
  const update = (time: number) => {
    rotor.rotation.z = 0.37 + time * 0.29
    ripples.forEach(({ mesh, x, z, phase }) => {
      mesh.position.x = x + Math.cos(time * 0.62 + phase) * 0.08
      mesh.position.z = z + Math.sin(time * 0.7 + phase) * 0.035
    })
  }
  return {
    root: scene, layout, update,
    dispose() {
      scene.removeFromParent()
      const geometries = new Set<T.BufferGeometry>()
      const materials = new Set<T.Material>()
      scene.traverse(object => {
        if (object instanceof T.InstancedMesh) object.dispose()
        if (object instanceof T.Mesh) {
          geometries.add(object.geometry)
          if (object.material instanceof T.Material) materials.add(object.material)
        }
      })
      geometries.forEach(item => item.dispose())
      materials.forEach(item => item.dispose())
      shadowTexture?.dispose()
    },
  }
}
