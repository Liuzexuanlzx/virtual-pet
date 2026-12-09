import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { ModelLayer } from './doodleResidents'
import { seaLevel, shore, shelf } from '../../server/doodle-habitats.mjs'
import { applyStorybookRenderer, STORYBOOK_ART } from './artDirection'

const edge = 6
const shoreFoot = (z: number) => shore(z) + 0.21

export function mountCoastModel(canvas: HTMLCanvasElement, still: boolean, onLoss: () => void, populate?: ModelLayer) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  applyStorybookRenderer(renderer, STORYBOOK_ART.lighting.previewExposure)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-9, 9, 8, -8, 0.1, 65)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.85
  controls.maxZoom = 2.4
  controls.minPolarAngle = 0.39
  controls.maxPolarAngle = 1.36
  const reset = () => {
    controls.target.set(0, 1.76, 0)
    camera.position.set(15, 14.2, 17.8)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
  }
  reset()
  scene.add(new T.HemisphereLight('#f0f5e0', '#8191a4', 1.55))
  const sun = new T.DirectionalLight('#fff0c9', 2.35)
  sun.position.set(-5, 12, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 36 })
  sun.shadow.normalBias = 0.028
  scene.add(sun)

  const model = buildCoastModel()
  scene.add(model.root)
  const layer = populate?.(scene, camera, model.layout)
  let time = 0
  let running = true
  const render = (dt = 0) => {
    if (!running) return
    layer?.update(time, dt)
    renderer.render(scene, camera)
  }
  const redraw = () => render()
  controls.addEventListener('change', redraw)
  const resize = new ResizeObserver(() => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const halfHeight = Math.max(6.63, 9.4 * height / width)
    const halfWidth = halfHeight * width / height
    Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight })
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    redraw()
  })
  resize.observe(canvas)
  const loss = (event: Event) => {
    event.preventDefault()
    running = false
    renderer.setAnimationLoop(null)
    onLoss()
  }
  canvas.addEventListener('webglcontextlost', loss)
  model.update(0)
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
      model.update(time)
      render(dt)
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
      controls.dispose()
      canvas.removeEventListener('webglcontextlost', loss)
      layer?.dispose()
      model.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}

export function buildCoastModel() {
  const scene = new T.Group()
  let seed = 6724
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mat = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.94 })
  const box = new T.BoxGeometry()
  const rock = new T.IcosahedronGeometry(1, 0)
  const leaf = new T.IcosahedronGeometry(1, 1)
  const post = new T.CylinderGeometry(0.7, 1, 1, 8)
  const add = (geo: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, w = 1, h = 1, d = 1) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const dummy = new T.Object3D()
  const pathX = (z: number) => -2.35 + Math.sin(z * 0.69) * 1.02 + Math.sin(z * 1.39) * 0.24
  const trackGap = (x: number, z: number) => {
    const main = Math.abs(x - pathX(z))
    const south = z > 0.55 ? Math.abs(x - (-2.76 - (z - 0.6) * 0.53)) : 10
    const cottage = x < pathX(z) ? Math.abs(z + 2.8 - (x + 4.3) * 0.32) : 10
    return Math.min(main, south, cottage)
  }
  const tiles = 100
  const land = new T.PlaneGeometry(1, 1, tiles, tiles).rotateX(-Math.PI / 2)
  const landPositions = land.getAttribute('position')
  const colors: number[] = []
  const olive = new T.Color('#799451')
  const grass = new T.Color('#a2af6c')
  const path = new T.Color('#c9b27e')
  for (let i = 0; i < landPositions.count; i++) {
    const z = landPositions.getZ(i) * 12
    const blend = landPositions.getX(i) + 0.5
    const x = T.MathUtils.lerp(-edge, shore(z), blend)
    landPositions.setXYZ(i, x, shelf(x, z), z)
    const tint = olive.clone().lerp(grass, 0.42 + Math.sin(x * 1.4 + z * 2.1) * 0.2 + random() * 0.21)
    tint.lerp(path, 1 - T.MathUtils.smoothstep(trackGap(x, z), 0.19, 0.29))
    colors.push(tint.r, tint.g, tint.b)
  }
  land.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  land.computeVertexNormals()
  add(land, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0, 0, 0)

  const bandFractions = [0, 0.11, 0.25, 0.276, 0.43, 0.53, 0.553, 0.72, 0.87, 1]
  const chalk = ['#e5e4c9', '#c7d0c1', '#9baea7', '#e2dfc4', '#ccd1bc', '#8eaaa8', '#d9dabe', '#becbbc', '#a6bdb3'].map(mat)
  const bluff = (z: number, band: number) => {
    const f = bandFractions[band]
    const y = T.MathUtils.lerp(shelf(shore(z), z), -0.16, f)
      + Math.sin(Math.PI * f) * (Math.sin(z * 1.2 + f * 8) * 0.075 + Math.sin(z * 0.51) * 0.13)
    const x = T.MathUtils.lerp(shore(z), shoreFoot(z), f) + Math.sin(Math.PI * f) * Math.cos(z * 1.95 + f * 7) * 0.092
    return [x, y, z]
  }
  const strip = (a: (t: number) => number[], b: (t: number) => number[], material: T.Material, segments = 100) => {
    const vertices: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      vertices.push(...a(t), ...b(t))
      if (i < segments) {
        const n = 2 * i
        indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
      }
    }
    const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    material.side = T.DoubleSide
    return add(geo, material, 0, 0, 0)
  }
  chalk.forEach((material, index) => strip(t => bluff(t * 12 - edge, index), t => bluff(t * 12 - edge, index + 1), material))
  const earth = ['#b8bd9c', '#99a99d', '#748d85'].map(mat)
  const sides = [
    (t: number) => [-edge, t * 12 - edge],
    (t: number) => [T.MathUtils.lerp(-edge, shore(edge), t), edge],
    (t: number) => [T.MathUtils.lerp(shore(-edge), -edge, t), -edge],
  ]
  for (const side of sides) {
    earth.forEach((material, index) => {
      const level = (t: number, i: number) => {
        const [x, z] = side(t)
        const top = shelf(x, z)
        return [x, [top, top * 0.57 - 0.32, top * 0.21 - 0.58, -0.99][i], z]
      }
      strip(t => level(t, index), t => level(t, index + 1), material)
    })
  }
  add(box, earth[2], 0, -0.94, 0, 12, 0.1, 12)
  const seaCut = mat('#4e9291')
  const sand = mat('#c8c2a7')
  const seaEdges = [
    (t: number) => [T.MathUtils.lerp(shoreFoot(edge), edge, t), edge],
    (t: number) => [edge, T.MathUtils.lerp(edge, -edge, t)],
    (t: number) => [T.MathUtils.lerp(edge, shoreFoot(-edge), t), -edge],
  ]
  for (const side of seaEdges) {
    const at = (t: number, y: number) => { const [x, z] = side(t); return [x, y, z] }
    strip(t => at(t, seaLevel), t => at(t, -0.35), seaCut)
    strip(t => at(t, -0.35), t => at(t, -0.65), sand)
    strip(t => at(t, -0.65), t => at(t, -0.99), earth[2])
  }
  const sea = new T.PlaneGeometry(1, 1, 40, 100).rotateX(-Math.PI / 2)
  const seaVertices = sea.getAttribute('position')
  const seaColors: number[] = []
  const shallow = new T.Color(STORYBOOK_ART.palette.waterLight)
  const deep = new T.Color(STORYBOOK_ART.palette.waterDeep)
  for (let i = 0; i < seaVertices.count; i++) {
    const z = seaVertices.getZ(i) * 12
    const t = seaVertices.getX(i) + 0.5
    seaVertices.setXYZ(i, T.MathUtils.lerp(shore(z) + 0.07, edge, t), seaLevel, z)
    const color = shallow.clone().lerp(deep, Math.min(1, t * 1.08)).multiplyScalar(1 + Math.sin(z * 1.1) * 0.065)
    seaColors.push(color.r, color.g, color.b)
  }
  sea.setAttribute('color', new T.Float32BufferAttribute(seaColors, 3))
  add(sea, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 }), 0, 0, 0).castShadow = false

  const blades = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.026, 0, 0, 0.029, 0, 0, 0.016, 0.094, 0.027,
    -0.026, 0, 0, 0.016, 0.094, 0.027, -0.013, 0.09, 0.035,
    -0.013, 0.09, 0.035, 0.016, 0.094, 0.027, 0.031, 0.19, 0.066,
  ], 3))
  blades.computeVertexNormals()
  const turf = new T.InstancedMesh(blades, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }), 13500)
  const greens = ['#64794a', '#839850', '#a0ac63', '#697f4e', '#839757'].map(hex => new T.Color(hex))
  let bladeCount = 0
  const buildings = [[-1.45, -3.7, 0.8], [-4.31, -3.08, 0.75], [-4.63, 0.39, 0.7], [-4.8, 2.33, 0.67]]
  for (let i = 0; i < turf.count; i++) {
    const z = -5.96 + random() * 11.92
    const x = T.MathUtils.lerp(-5.96, shore(z) - 0.045, random())
    if (trackGap(x, z) < 0.245 || buildings.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r)) continue
    dummy.position.set(x, shelf(x, z), z)
    dummy.rotation.set(0, random() * 6.28, (random() - 0.5) * 0.44)
    dummy.scale.set(0.56 + random() * 0.62, 0.39 + random() * 0.81, 0.8)
    dummy.updateMatrix()
    turf.setMatrixAt(bladeCount, dummy.matrix)
    turf.setColorAt(bladeCount++, greens[i % greens.length])
  }
  turf.count = bladeCount
  turf.receiveShadow = true
  scene.add(turf)

  const plaster = mat('#e3e4cb')
  const red = mat('#a34d38')
  const slate = mat('#416268')
  const windows = mat('#506b69')
  const foundation = mat('#a0aa95')
  const wood = mat('#7d775c')
  const towerGeo = new T.CylinderGeometry(0.37, 0.65, 2.96, 40)
  const lighthouseX = -1.45
  const lighthouseZ = -3.7
  const lighthouseY = shelf(lighthouseX, lighthouseZ)
  add(towerGeo, plaster, lighthouseX, lighthouseY + 1.48, lighthouseZ)
  const ring = (height: number, radius: number, thickness: number, material: T.Material) =>
    add(new T.CylinderGeometry(radius, radius + thickness * 0.07, thickness, 40), material,
      lighthouseX, lighthouseY + height, lighthouseZ)
  ring(0.66, 0.592, 0.081, red)
  ring(1.77, 0.492, 0.079, red)
  ring(2.96, 0.535, 0.12, slate)
  ring(3.37, 0.54, 0.095, slate)
  const glass = new T.MeshStandardMaterial({ color: '#8aa792', emissive: '#ffe9a7', emissiveIntensity: 0.11, roughness: 0.34 })
  ring(3.15, 0.412, 0.35, glass)
  const railingTube = new T.TorusGeometry(0.514, 0.022, 6, 44).rotateX(-Math.PI / 2)
  add(railingTube, slate, lighthouseX, lighthouseY + 3.17, lighthouseZ)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    for (const [r, y, h] of [[0.504, 3.068, 0.215], [0.419, 3.175, 0.385]]) {
      add(box, slate, lighthouseX + Math.cos(a) * r, lighthouseY + y, lighthouseZ + Math.sin(a) * r, 0.033, h, 0.035)
    }
  }
  const cap = new T.CylinderGeometry(0.31, 0.55, 0.21, 40)
  add(cap, red, lighthouseX, lighthouseY + 3.51, lighthouseZ)
  add(post, slate, lighthouseX, lighthouseY + 3.7, lighthouseZ, 0.025, 0.25, 0.025)
  add(box, slate, lighthouseX, lighthouseY + 3.74, lighthouseZ, 0.22, 0.021, 0.021)
  add(box, slate, lighthouseX + 0.63, lighthouseY + 0.25, lighthouseZ, 0.07, 0.5, 0.27)
  add(box, windows, lighthouseX + 0.54, lighthouseY + 1.15, lighthouseZ, 0.04, 0.17, 0.14)
  add(box, windows, lighthouseX, lighthouseY + 2.16, lighthouseZ + 0.45, 0.13, 0.19, 0.04)

  const gable = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.57, 0, 0.57, 0, 0.39, 0.57, -0.57, 0, -0.57, 0, 0.39, 0.57, 0, 0.39, -0.57, -0.57, 0, -0.57,
    0, 0.39, 0.57, 0.57, 0, 0.57, 0, 0.39, -0.57, 0.57, 0, 0.57, 0.57, 0, -0.57, 0, 0.39, -0.57,
  ], 3))
  gable.computeVertexNormals()
  red.side = slate.side = T.DoubleSide
  const triangle = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([
    -0.48, 0, 0, 0.48, 0, 0, 0, 0.33, 0,
  ], 3))
  triangle.computeVertexNormals()
  plaster.side = T.DoubleSide
  const cottage = (x: number, z: number, scale: number, roof: T.Material) => {
    const y = shelf(x, z)
    add(box, foundation, x, y, z, 1.01 * scale, 0.14, 0.99 * scale)
    add(box, plaster, x, y + 0.38 * scale, z, 0.96 * scale, 0.74 * scale, 1.01 * scale)
    add(gable, roof, x, y + 0.75 * scale, z, scale, scale, scale)
    for (const direction of [-1, 1]) add(triangle, plaster, x, y + 0.73 * scale, z + direction * 0.506 * scale, scale, scale, scale)
    const front = z + 0.516 * scale
    add(box, windows, x - 0.19 * scale, y + 0.24 * scale, front, 0.22 * scale, 0.45 * scale, 0.023)
    add(box, windows, x + 0.22 * scale, y + 0.42 * scale, front, 0.23 * scale, 0.23 * scale, 0.023)
    add(box, plaster, x + 0.22 * scale, y + 0.42 * scale, front + 0.014, 0.019, 0.23 * scale, 0.015)
    add(box, windows, x + 0.489 * scale, y + 0.45 * scale, z, 0.025, 0.21 * scale, 0.23 * scale)
    add(box, foundation, x - 0.29 * scale, y + 0.96 * scale, z - 0.28 * scale, 0.14, 0.3 * scale, 0.15)
  }
  cottage(-4.31, -3.08, 1.14, red)
  cottage(-4.63, 0.39, 0.93, slate)
  cottage(-4.8, 2.33, 0.89, red)
  const shedY = shelf(-4.99, -1.37)
  add(box, foundation, -4.99, shedY + 0.23, -1.37, 0.42, 0.53, 0.41)
  add(box, slate, -4.99, shedY + 0.51, -1.37, 0.48, 0.09, 0.46).rotation.z = 0.09

  const trees = [mat('#587957'), mat('#6e905e'), mat('#8ba36b')]
  for (const [x, z, s] of [[-5.27, -4.69, 1.12], [-5.3, -4.08, 0.69], [-5.47, 1.12, 0.76], [-4.92, 4.14, 0.75]]) {
    const y = shelf(x, z)
    add(post, wood, x, y + 0.47 * s, z, 0.115 * s, s, 0.11 * s)
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4
      const r = Math.sqrt(random()) * s * 0.6
      const crown = add(leaf, trees[i % 3], x + Math.cos(a) * r, y + s * (0.86 + random() * 0.35), z + Math.sin(a) * r,
        s * 0.57, s * 0.34, s * 0.49)
      crown.rotation.y = random() * 6.28
    }
  }
  for (const [x, z] of [[-2.14, 3.28], [-1.02, 2.5]]) {
    const y = shelf(x, z)
    add(box, wood, x, y + 0.26, z, 0.61, 0.075, 0.21)
    add(box, wood, x, y + 0.41, z - 0.11, 0.64, 0.13, 0.055)
    for (const dx of [-0.23, 0.23]) add(box, slate, x + dx, y + 0.13, z - 0.03, 0.055, 0.26, 0.13)
  }
  const buoyRings: T.Mesh[] = []
  const foam = new T.MeshBasicMaterial({ color: '#d7eede', transparent: true, opacity: 0.63, depthWrite: false })
  const foamRing = new T.RingGeometry(0.95, 1, 37).rotateX(-Math.PI / 2)
  for (const [x, z, scale] of [[2.96, 3.93, 0.55], [4.43, 4.63, 0.23], [2.08, -1.95, 0.48], [1.53, -3.67, 0.68]]) {
    const stack = add(rock, chalk[0], x, seaLevel + scale * 0.32, z, scale * 0.52, scale * 1.06, scale * 0.44)
    stack.rotation.set(0.12, z, -0.18)
    add(rock, chalk[1], x, seaLevel, z, scale * 0.68, scale * 0.29, scale * 0.57)
    buoyRings.push(add(foamRing, foam, x, seaLevel + 0.012, z, scale * 0.81, 1, scale * 0.7))
  }
  const breakers = new T.BufferGeometry()
  const wavePositions = new Float32Array(101 * 2 * 3)
  const waveIndices: number[] = []
  for (let i = 0; i < 100; i++) {
    const n = i * 2
    waveIndices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
  }
  breakers.setIndex(waveIndices)
  breakers.setAttribute('position', new T.BufferAttribute(wavePositions, 3))
  const breakerMat = foam.clone()
  breakerMat.opacity = 0.7
  breakerMat.side = T.DoubleSide
  const surf = add(breakers, breakerMat, 0, 0, 0)
  surf.castShadow = false
  surf.frustumCulled = false
  const glintGeo = new T.CircleGeometry(1, 9).rotateX(-Math.PI / 2)
  const glints = new T.InstancedMesh(glintGeo, foam.clone(), 95)
  glints.material.opacity = 0.21
  glints.frustumCulled = false
  scene.add(glints)
  const ripples = Array.from({ length: glints.count }, () => ({
    x: 0.82 + random() * 4.95, z: -5.91 + random() * 11.82, w: 0.045 + random() ** 2 * 0.17, phase: random() * 6.28,
  }))
  const updateSea = (time: number) => {
    for (let i = 0; i <= 100; i++) {
      const z = i / 100 * 12 - 6
      const x = shoreFoot(z) + 0.11 + Math.sin(time * 1.15 - z * 1.4) * 0.047
      const w = 0.048 + (Math.sin(time * 1.75 - z * 3.9) + 1) * 0.023
      wavePositions.set([x, seaLevel + 0.012, z, x + w, seaLevel + 0.012, z], i * 6)
    }
    breakers.getAttribute('position').needsUpdate = true
    ripples.forEach(({ x, z, w, phase }, i) => {
      dummy.position.set(x + Math.sin(time + phase) * 0.052, seaLevel + 0.008, z)
      dummy.rotation.set(0, 0.49, 0)
      dummy.scale.set(w * (1 + Math.sin(time * 1.2 + phase) * 0.24), 1, 0.012)
      dummy.updateMatrix()
      glints.setMatrixAt(i, dummy.matrix)
    })
    glints.instanceMatrix.needsUpdate = true
    buoyRings.forEach((ring, index) => { ring.position.y = seaLevel + 0.012 + Math.sin(time + index) * 0.005 })
  }
  const layout = {
    terrainHeight: (x: number, z: number) => x < shore(z) ? shelf(x, z) : seaLevel,
    walkable: (x: number, z: number) => x < shore(z) - 0.25,
    water: { x: 3.4, z: 0.5, rx: 2.5, rz: 4.33, y: seaLevel },
    land: { x: -4.22, z: 1.11, width: 3.42, depth: 3.81 },
  }
  const update = (time: number) => {
    updateSea(time)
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
    },
  }
}
