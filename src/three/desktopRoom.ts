import * as THREE from 'three'
import { mergeStaticChildren } from './mergeStaticChildren'

const WALL_COLORS = ['#f2efe8', '#e4eef6', '#f7eaee', '#e6f2ec', '#f5eedc', '#d86e44'] as const
const FLOOR_THEMES = [
  ['#e2d0b8', '#cbb498'],
  ['#ece3d4', '#d5c8b4'],
  ['#cfa77e', '#b2885e'],
  ['#d68a44', '#b56c2c'],
  ['#d2d4d6', '#b6b9be'],
] as const

export function normalizeWallColor(color: string | undefined) {
  return WALL_COLORS.includes(color as typeof WALL_COLORS[number]) ? color as typeof WALL_COLORS[number] : WALL_COLORS[0]
}

export function normalizeFloorTone(value: number | undefined) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.min(FLOOR_THEMES.length - 1, Math.round(Number(value)))) : 0
}

function texture(draw: (context: CanvasRenderingContext2D, size: number) => void, repeat = 1, size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  draw(context, size)
  const result = new THREE.CanvasTexture(canvas)
  result.colorSpace = THREE.SRGBColorSpace
  result.wrapS = result.wrapT = THREE.RepeatWrapping
  result.repeat.set(repeat, repeat)
  result.anisotropy = 4
  return result
}

function woodTexture(base: string, line: string) {
  return texture((g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    const plank = s / 6
    for (let row = 0; row < 6; row++) {
      const y = row * plank
      g.fillStyle = row % 2 ? line : '#ffffff10'
      g.fillRect(0, y, s, 2)
      for (let x = (row % 2) * 70; x < s; x += 190) {
        g.fillStyle = '#8a624826'
        g.fillRect(x, y, 2, plank)
        g.strokeStyle = '#fff8e52b'
        g.lineWidth = 1
        g.beginPath()
        g.moveTo(0, y + plank * 0.34)
        g.bezierCurveTo(s * 0.34, y + plank * 0.22, s * 0.65, y + plank * 0.44, s, y + plank * 0.3)
        g.stroke()
      }
    }
  }, 2.2)
}

function wallTexture(base: string) {
  return texture((g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#ffffff38'
    for (let x = 0; x < s; x += 42) g.fillRect(x, 0, 3, s)
    g.fillStyle = '#4b554c18'
    for (let y = 22; y < s; y += 44) {
      for (let x = 18; x < s; x += 44) {
        g.beginPath()
        g.arc(x, y, 1.8, 0, Math.PI * 2)
        g.fill()
      }
    }
  }, 2.5)
}

function rugTexture() {
  return texture((g, s) => {
    g.clearRect(0, 0, s, s)
    g.fillStyle = '#dfc7a5'
    g.beginPath()
    g.ellipse(s / 2, s / 2, s * .44, s * .34, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#f8ead5'
    g.lineWidth = 12
    g.beginPath()
    g.ellipse(s / 2, s / 2, s * .36, s * .26, 0, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = '#b98e67'
    g.lineWidth = 3
    for (let i = 0; i < 8; i++) {
      g.beginPath()
      g.moveTo(s * .18, s * .22 + i * 18)
      g.lineTo(s * .82, s * .22 + i * 18)
      g.stroke()
    }
  })
}

function skyTexture() {
  return texture((g, s) => {
    const sky = g.createLinearGradient(0, 0, 0, s)
    sky.addColorStop(0, '#9ed8e0')
    sky.addColorStop(.65, '#e7f2d8')
    sky.addColorStop(1, '#93ae80')
    g.fillStyle = sky
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#fff2c6'
    g.beginPath()
    g.arc(s * .72, s * .2, s * .07, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#789867'
    g.beginPath()
    g.moveTo(0, s * .7)
    g.quadraticCurveTo(s * .28, s * .48, s * .54, s * .72)
    g.quadraticCurveTo(s * .78, s * .54, s, s * .7)
    g.lineTo(s, s)
    g.lineTo(0, s)
    g.fill()
  })
}

function material(color: string, roughness = .9, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function add(root: THREE.Group, geometry: THREE.BufferGeometry, mat: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) {
  const mesh = new THREE.Mesh(geometry, mat)
  mesh.position.set(...position)
  if (rotation) mesh.rotation.set(...rotation)
  mesh.castShadow = true
  mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}

export function buildDesktopRoom(backZ: number, leftX: number, wallColor: string, floorTone: number) {
  const root = new THREE.Group()
  root.name = 'desktop-studio-shell'
  const wall = normalizeWallColor(wallColor)
  const floor = FLOOR_THEMES[normalizeFloorTone(floorTone)]
  const wallTextureMap = wallTexture(wall)
  const floorTextureMap = woodTexture(floor[0], floor[1])
  const rug = rugTexture()
  const sky = skyTexture()
  const wood = material('#9a684d', .72)
  const lightWood = material('#d4a874', .8)
  const cream = material('#f9f2e5', .88)
  const trim = material('#fffaf0', .78)
  const sage = material('#7e9d83', .92)
  const rose = material('#d88e9c', .88)
  const brass = material('#b68d54', .38, .35)
  const leaf = material('#6f9d72', .9)

  const floorMesh = add(root, new THREE.PlaneGeometry(4.6, 3.2), new THREE.MeshStandardMaterial({ map: floorTextureMap, roughness: .92 }), [0, 0, backZ + 1.6], [-Math.PI / 2, 0, 0])
  floorMesh.castShadow = false
  add(root, new THREE.PlaneGeometry(4.6, 2.9), new THREE.MeshStandardMaterial({ map: wallTextureMap, roughness: .96 }), [0, 1.45, backZ])
  add(root, new THREE.PlaneGeometry(3.2, 2.9), new THREE.MeshStandardMaterial({ map: wallTextureMap, roughness: .96 }), [leftX, 1.45, backZ + 1.6], [0, Math.PI / 2, 0])

  // Layered trim and wainscoting give the studio a denser architectural silhouette.
  add(root, new THREE.BoxGeometry(4.6, .08, .04), trim, [0, .04, backZ + .025])
  add(root, new THREE.BoxGeometry(.04, .08, 3.2), trim, [leftX + .025, .04, backZ + 1.6])
  add(root, new THREE.BoxGeometry(4.6, .06, .05), trim, [0, .72, backZ + .04])
  add(root, new THREE.BoxGeometry(.05, .06, 3.2), trim, [leftX + .04, .72, backZ + 1.6])
  for (let x = -2.15; x < 2.2; x += .43) add(root, new THREE.BoxGeometry(.018, .58, .025), trim, [x, .36, backZ + .05])
  for (let z = -1.5; z < 1.55; z += .43) add(root, new THREE.BoxGeometry(.025, .58, .018), trim, [leftX + .05, .36, z])

  // A broad studio window with curtains and a warm sill.
  add(root, new THREE.BoxGeometry(1.52, 1.14, .05), cream, [-.68, 1.62, backZ + .055])
  add(root, new THREE.PlaneGeometry(1.38, .96), new THREE.MeshStandardMaterial({ map: sky, roughness: .2 }), [-.68, 1.62, backZ + .09])
  add(root, new THREE.BoxGeometry(.05, 1.04, .05), trim, [-.68, 1.62, backZ + .11])
  add(root, new THREE.BoxGeometry(1.48, .05, .05), trim, [-.68, 1.62, backZ + .11])
  for (const side of [-1, 1]) add(root, new THREE.BoxGeometry(.34, 1.35, .06), material(side < 0 ? '#efe0c8' : '#f1d9df', .94), [-.68 + side * .93, 1.58, backZ + .03])
  add(root, new THREE.BoxGeometry(1.88, .08, .32), lightWood, [-.68, 1.04, backZ + .18])

  // A desk and chair occupy the right side without blocking the interaction area.
  add(root, new THREE.BoxGeometry(1.46, .08, .62), lightWood, [1.02, .82, backZ + .36])
  for (const x of [.4, 1.64]) add(root, new THREE.BoxGeometry(.07, .74, .07), wood, [x, .41, backZ + .36])
  add(root, new THREE.BoxGeometry(1.08, .26, .58), cream, [1.0, .66, backZ + .35])
  for (const x of [.72, 1.02, 1.32]) add(root, new THREE.BoxGeometry(.22, .16, .03), material('#b6c8d2', .55), [x, .67, backZ + .66])
  add(root, new THREE.BoxGeometry(.42, .06, .3), cream, [1.0, .4, -1.02])
  add(root, new THREE.BoxGeometry(.42, .28, .06), sage, [1.0, .55, -1.0])
  for (const x of [.82, 1.18]) add(root, new THREE.BoxGeometry(.06, .32, .06), wood, [x, .2, -1.0])

  // Bookshelf and specimen jars on the left.
  add(root, new THREE.BoxGeometry(1.1, 1.5, .42), wood, [-1.58, .78, backZ + .26])
  for (let shelf = 0; shelf < 4; shelf++) add(root, new THREE.BoxGeometry(1.02, .035, .36), cream, [-1.58, .24 + shelf * .35, backZ + .26])
  for (let index = 0; index < 10; index++) {
    const row = Math.floor(index / 3)
    const x = -1.86 + (index % 3) * .25
    add(root, new THREE.BoxGeometry(.17, .2 + (index % 2) * .05, .18), [rose, sage, brass][index % 3], [x, .42 + row * .35, backZ + .27])
  }

  // Wall art, a clock and a little lamp.
  add(root, new THREE.BoxGeometry(.68, .48, .04), cream, [1.04, 1.92, backZ + .04])
  add(root, new THREE.BoxGeometry(.58, .38, .025), material('#b9d5d1', .92), [1.04, 1.92, backZ + .065])
  add(root, new THREE.SphereGeometry(.1, 18, 12), material('#e9b59a', .85), [1.04, 1.9, backZ + .09])
  add(root, new THREE.CylinderGeometry(.15, .15, .04, 32), brass, [-1.24, 2.15, backZ + .07], [Math.PI / 2, 0, 0])
  add(root, new THREE.CylinderGeometry(.12, .12, .045, 32), cream, [-1.24, 2.15, backZ + .09], [Math.PI / 2, 0, 0])
  add(root, new THREE.BoxGeometry(.015, .08, .012), wood, [-1.24, 2.18, backZ + .12])
  add(root, new THREE.BoxGeometry(.06, .012, .012), wood, [-1.21, 2.16, backZ + .12])
  add(root, new THREE.CylinderGeometry(.11, .15, .18, 20), rose, [-1.72, 1.48, backZ + .36])
  add(root, new THREE.ConeGeometry(.2, .24, 20), cream, [-1.72, 1.67, backZ + .36])
  const tableLight = new THREE.PointLight(0xffd9a1, 1.2, 2.4, 1.6)
  tableLight.position.set(-1.72, 1.5, backZ + .38)
  root.add(tableLight)

  // A soft rug anchors the pet area.
  const rugMesh = add(root, new THREE.PlaneGeometry(2.7, 1.8), new THREE.MeshBasicMaterial({ map: rug, transparent: true, opacity: .95 }), [.15, .012, -.35], [-Math.PI / 2, 0, 0])
  rugMesh.castShadow = false

  const plantPot = (x: number, z: number, scale = 1) => {
    add(root, new THREE.CylinderGeometry(.18 * scale, .24 * scale, .22 * scale, 20), material('#b06d54', .9), [x, .11 * scale, z])
    add(root, new THREE.CylinderGeometry(.025 * scale, .03 * scale, .55 * scale, 8), leaf, [x, .38 * scale, z])
    for (let i = 0; i < 6; i++) {
      const angle = i * 1.8
      add(root, new THREE.SphereGeometry(.12 * scale, 10, 8), leaf, [x + Math.cos(angle) * .16 * scale, .52 + Math.sin(i) * .08, z + Math.sin(angle) * .12 * scale])
    }
  }
  plantPot(-2.02, -.72, 1.2)
  plantPot(1.9, -.72, .9)

  mergeStaticChildren(root)
  return root
}

export { WALL_COLORS, FLOOR_THEMES }
