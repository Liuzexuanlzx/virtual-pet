import * as THREE from 'three'
import { buildPetRig, createRigAnim, disposeRig, layoutAccessoryOn, tickRig, type Mood, type Rig, type RigAnim } from './pet'
import type { DecorItem, DecorType, PetCustom, RoomTheme } from '../types/pet'
import { createMealStage, type FoodType, type MealRig } from './feeding'
import { applyRestPose } from './rest'
import { buildCozyRoom } from './cozyRoom'
import { buildDesktopRoom, normalizeFloorTone, normalizeWallColor } from './desktopRoom'
import { buildFrenchCreamDollhouse } from './frenchCreamDollhouse'
import { buildPitturaCottage } from './pitturaCottage'
import { applyStorybookRenderer, STORYBOOK_ART } from './artDirection'

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** room shell dimensions */
const ROOM = { w: 4.6, d: 3.2, h: 2.9, backZ: -1.7, leftX: -2.3 }
const WALL_TYPES: DecorType[] = ['shelf', 'window', 'poster']

const creamPieces: Array<DecorItem & { label: string }> = [
  { id: 'cream-rose', type: 'rug', label: 'Woven Rug', x: 50, y: 56 },
  { id: 'cream-chair', type: 'bed', label: 'Armchair', x: 10, y: 58 },
  { id: 'cream-music', type: 'cushion', label: 'Gramophone Table', x: 9, y: 26 },
  { id: 'cream-light', type: 'lamp', label: 'Floor Lamp', x: 6, y: 8 },
  { id: 'cream-buds', type: 'plant', label: 'Blossom Plant', x: 5, y: 85 },
  { id: 'cream-cabinet', type: 'bed', label: 'Tea Sideboard', x: 84, y: 6 },
  { id: 'cream-table', type: 'cushion', label: 'Oak Coffee Table', x: 79, y: 64 },
]
export const creamLabel = (id: string) => creamPieces.find(piece => piece.id === id)?.label
export function visibleRoom(items: readonly DecorItem[], theme: RoomTheme) {
  const loose = items.filter(i => !creamLabel(i.id))
  if (theme !== 'dollhouse' && theme !== 'illustrated') return loose
  const floor = loose.filter(i => !WALL_TYPES.includes(i.type) && i.id !== 'd-rug' && i.id !== 'd-plant')
  if (theme !== 'dollhouse') return floor
  return [...floor, ...creamPieces.map(piece => items.find(i => i.id === piece.id) ?? piece)]
}
function creamPosition(x: number, y: number) {
  return V3((x-50)*0.042, 0, (y-50)*0.034)
}
export function creamFree(items: readonly DecorItem[], item: DecorItem) {
  const pos = creamPosition(item.x, item.y)
  const extent = (i: DecorItem) => {
    const [w,d] = i.id === 'cream-cabinet' ? [0.73,0.28] : i.id === 'cream-chair' ? [0.4,0.4]
      : i.id === 'cream-table' ? [0.42,0.42]
      : i.id === 'cream-music' ? [0.26,0.26] : i.id === 'cream-rose' ? [1.19,1.19] : [0.19,0.19]
    return (i.quarterTurns ?? 0) % 2 ? [d,w] : [w,d]
  }
  const [w,d] = extent(item)
  if (Math.abs(pos.x)+w > 2.3 || Math.abs(pos.z)+d > 1.85) return false
  return items.every(other => {
    if (other.id === item.id || item.type === 'rug' || other.type === 'rug') return true
    const p = creamPosition(other.x, other.y)
    const [ow,od] = extent(other)
    return Math.abs(pos.x-p.x) >= w+ow || Math.abs(pos.z-p.z) >= d+od
  })
}

export function canRotateRoomDecor(type: DecorType) {
  return !WALL_TYPES.includes(type)
}

export function isRoomDecorPositionFree(items: readonly DecorItem[], item: DecorItem) {
  const isWall = WALL_TYPES.includes(item.type)
  const clearance = isWall ? 0.34 : 0.38
  const next = toWorld(item.type, item.x, item.y, item.wall)
  return items.every(other => {
    if (other.id === item.id || WALL_TYPES.includes(other.type) !== isWall) return true
    const previous = toWorld(other.type, other.x, other.y, other.wall)
    const distance = isWall
      ? Math.hypot(next.x - previous.x, next.y - previous.y, next.z - previous.z)
      : Math.hypot(next.x - previous.x, next.z - previous.z)
    return distance >= clearance
  })
}

function normalizeTheme(theme?: RoomTheme): RoomTheme {
  return theme === 'dollhouse' || theme === 'illustrated' || theme === 'studio' || theme === 'cottage' ? theme : 'cozy'
}

function is25DTheme(theme: RoomTheme): boolean {
  return theme === 'illustrated'
}

function themeBackground(theme: RoomTheme): string | null {
  if (is25DTheme(theme)) return null
  if (theme === 'dollhouse') return '#f6efe7'
  if (theme === 'cottage') return '#eae6dc'
  if (theme === 'studio') return '#ded8cf'
  return '#f4e7cf'
}

export interface RoomSceneOptions {
  theme?: RoomTheme
  wallColor?: string
  floorTone?: number
}

function mat(color: string, roughness = 0.9, metalness = 0.0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function canvasTexture(draw: (g: CanvasRenderingContext2D, s: number) => void, size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const floorTexture = () => canvasTexture((g, s) => {
  const plankShades = ['#ebd5b0', '#e6cd9f', '#eedab8', '#e3c79b']
  for (let row = 0; row < s / 64; row++) {
    const y = row * 64
    const offset = row % 2 ? 96 : 32
    let x = -offset
    let col = 0
    while (x < s) {
      const w = 172
      g.fillStyle = plankShades[(row * 3 + col) % plankShades.length]
      g.fillRect(Math.max(0, x), y, Math.min(w, s - Math.max(0, x)), 64)
      // Subtle wood grain waves
      g.strokeStyle = 'rgba(176, 134, 86, 0.22)'
      g.lineWidth = 1.2
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        g.moveTo(Math.max(0, x), y + 12 + i * 13)
        g.bezierCurveTo(x + 56, y + 7 + i * 13, x + 118, y + 18 + i * 13, x + w, y + 12 + i * 13)
        g.stroke()
      }
      g.fillStyle = '#cfa97c'
      g.fillRect(x, y, 2, 64)
      x += w
      col++
    }
    g.fillStyle = '#cba477'
    g.fillRect(0, y, s, 2)
  }
}, 512)

const rugTexture = () => canvasTexture((g, s) => {
  const cx = s / 2
  const cy = s / 2
  g.fillStyle = '#f2e8d4'
  g.fillRect(0, 0, s, s)
  const rings: Array<[number, number, string]> = [
    [116, 12, '#e3d2b4'],
    [98, 6, '#f6eedc'],
    [84, 9, '#d8c2a0'],
    [66, 5, '#e8d7bc'],
    [50, 7, '#cfa893'],
    [32, 4, '#e6d5b8'],
  ]
  for (const [r, w, c] of rings) {
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.lineWidth = w
    g.strokeStyle = c
    g.stroke()
  }
  // Delicate stitched radial lines for braided yarn feel
  g.strokeStyle = 'rgba(179, 148, 114, 0.25)'
  g.lineWidth = 1.5
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    g.beginPath()
    g.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26)
    g.lineTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120)
    g.stroke()
  }
})

const skyTexture = () => canvasTexture((g, s) => {
  const grad = g.createLinearGradient(0, 0, 0, s)
  grad.addColorStop(0, '#9dcfdc'); grad.addColorStop(1, '#e4f0d4')
  g.fillStyle = grad; g.fillRect(0, 0, s, s)
  g.fillStyle = '#f2dfae'; g.beginPath(); g.arc(s * 0.64, s * 0.3, s * 0.11, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#a9b89b'
  g.beginPath(); g.moveTo(0, s * 0.82); g.quadraticCurveTo(s * 0.3, s * 0.6, s * 0.55, s * 0.8); g.quadraticCurveTo(s * 0.8, s * 0.7, s, s * 0.78); g.lineTo(s, s); g.lineTo(0, s); g.fill()
  g.fillStyle='#fff7e4'
  for (const [x,y] of [[.18,.22],[.77,.48]]) { g.beginPath();g.ellipse(s*x,s*y,s*.12,s*.035,0,0,Math.PI*2);g.fill() }
  g.fillStyle='#769765';g.beginPath();g.moveTo(0,s*.93);g.quadraticCurveTo(s*.4,s*.72,s,s*.91);g.lineTo(s,s);g.lineTo(0,s);g.fill()
  for(const x of [.16,.83]) {g.fillStyle='#a0825c';g.fillRect(s*x,s*.64,s*.025,s*.3);g.fillStyle='#729868';g.beginPath();g.ellipse(s*(x+.01),s*.64,s*.105,s*.14,0,0,Math.PI*2);g.fill()}
})

const posterTexture = () => canvasTexture((g, s) => {
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, s, s)
  g.fillStyle = '#c96f4a'; g.beginPath(); g.arc(s * 0.38, s * 0.36, s * 0.15, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#7a9bb5'; g.fillRect(s * 0.5, s * 0.52, s * 0.24, s * 0.2)
  g.fillStyle = '#7d9168'
  g.beginPath(); g.moveTo(s * 0.12, s * 0.82); g.quadraticCurveTo(s * 0.35, s * 0.62, s * 0.55, s * 0.8); g.quadraticCurveTo(s * 0.72, s * 0.68, s * 0.88, s * 0.78); g.lineTo(s * 0.88, s); g.lineTo(s * 0.12, s); g.fill()
})

/** percent position → world position. floor: x→left/right, y→back/front; wall: x→left/right, y→height */
function toWorld(type: DecorType, x: number, y: number, wall?: DecorItem['wall']): THREE.Vector3 {
  const wx = (x / 100 - 0.5) * 3.4
  if (WALL_TYPES.includes(type)) {
    if (wall === 'left') return V3(ROOM.leftX + 0.045, 0.55 + (1 - y / 100) * 1.75, ROOM.backZ + 0.35 + x / 100 * 2.5)
    return V3(wx, 0.55 + (1 - y / 100) * 1.75, ROOM.backZ + 0.045)
  }
  return V3(wx, 0, (y / 100 - 0.5) * 2.2 + 0.1)
}

function toPercent(type: DecorType, p: THREE.Vector3, wall?: DecorItem['wall']): { x: number; y: number } {
  const horizontal = wall === 'left' ? (p.z - ROOM.backZ - 0.35) / 2.5 : p.x / 3.4 + 0.5
  const x = Math.max(4, Math.min(90, horizontal * 100))
  if (WALL_TYPES.includes(type)) {
    const y = Math.max(8, Math.min(85, (1 - (p.y - 0.55) / 1.75) * 100))
    return { x, y }
  }
  const y = Math.max(6, Math.min(90, ((p.z - 0.1) / 2.2 + 0.5) * 100))
  return { x, y }
}

function buildFurniture(type: DecorType, withLight: boolean): THREE.Group {
  const g = new THREE.Group()
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(...pos); mesh.scale.set(...scale); mesh.rotation.set(...rot)
    mesh.castShadow = true; mesh.receiveShadow = true
    g.add(mesh)
    return mesh
  }
  switch (type) {
    case 'rug': {
      const rug = add(
        new THREE.CylinderGeometry(0.68, 0.69, 0.024, 56),
        new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.96 }),
        [0, 0.012, 0],
      )
      rug.castShadow = false
      // Woven border piping & delicate fringe tassels around the edge
      const piping = add(
        new THREE.TorusGeometry(0.675, 0.014, 8, 56),
        mat('#d8c4a4', 0.95),
        [0, 0.015, 0],
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
      )
      piping.castShadow = false
      const tasselMat = mat('#eee2c8', 0.95)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const t = add(
          new THREE.BoxGeometry(0.055, 0.01, 0.018),
          tasselMat,
          [Math.cos(a) * 0.71, 0.006, Math.sin(a) * 0.71],
          [1, 1, 1],
          [0, -a, 0],
        )
        t.castShadow = false
      }
      break
    }
    case 'plant': {
      // Fluted terracotta pot with rolled lip & pebbles
      const potMat = mat('#cf7a56', 0.86)
      add(new THREE.CylinderGeometry(0.115, 0.082, 0.17, 24), potMat, [0, 0.085, 0])
      add(new THREE.TorusGeometry(0.112, 0.018, 10, 26), potMat, [0, 0.165, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.018, 22), mat('#6c4e38', 0.96), [0, 0.162, 0])
      // Natural wooden stem + multi-tiered arched botanical leaves
      add(new THREE.CylinderGeometry(0.013, 0.018, 0.34, 10), mat('#6e825a'), [0, 0.31, 0])
      const leafDark = mat('#6f8e5d', 0.86)
      const leafLight = mat('#8da974', 0.86)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + (i % 3) * 0.25
        const tier = i % 3
        const radius = 0.065 + tier * 0.036
        const height = 0.33 + tier * 0.085
        add(
          new THREE.SphereGeometry(0.066 - tier * 0.006, 14, 10),
          tier % 2 === 0 ? leafDark : leafLight,
          [Math.cos(a) * radius, height, Math.sin(a) * radius],
          [0.72, 1.5, 0.34],
          [0, -a, -0.45 - tier * 0.18],
        )
      }
      break
    }
    case 'lamp': {
      add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 24), mat('#3a3a40', 0.6, 0.3), [0, 0.015, 0])
      add(new THREE.CylinderGeometry(0.016, 0.016, 1.05, 10), mat('#3a3a40', 0.6, 0.3), [0, 0.55, 0])
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), mat('#3a3a40', 0.6, 0.3), [0.14, 1.12, 0], [1, 1, 1], [0, 0, Math.PI / 2.4])
      add(new THREE.ConeGeometry(0.14, 0.16, 28, 1, true), mat('#e0c98f', 0.85), [0.27, 1.2, 0], [1, 1, 1], [0, 0, 0.5])
      const bulb = add(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff2cf' }), [0.26, 1.14, 0])
      bulb.castShadow = false
      if (withLight) {
        const pl = new THREE.PointLight(0xffe6b0, 2.2, 2.6, 1.6)
        pl.position.set(0.26, 1.08, 0)
        g.add(pl)
      }
      break
    }
    case 'bed': {
      // Quilted scalloped plush pet nest with tufted inner pillow & mini cream cushion
      const outerMat = mat('#d68466', 0.92)
      const innerMat = mat('#f5dfd0', 0.96)
      add(new THREE.TorusGeometry(0.31, 0.095, 18, 44), outerMat, [0, 0.085, 0], [1, 1, 0.92], [Math.PI / 2, 0, 0])
      // Soft bolster tufting bumps around the rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        add(
          new THREE.SphereGeometry(0.085, 14, 10),
          outerMat,
          [Math.cos(a) * 0.31, 0.105, Math.sin(a) * 0.31],
          [1.15, 0.72, 1.15],
        )
      }
      const inner = add(new THREE.SphereGeometry(0.29, 24, 14), innerMat, [0, 0.06, 0], [1, 0.24, 1])
      inner.castShadow = false
      // Tiny cozy bolster pillow tucked on the back rim
      add(new THREE.SphereGeometry(0.11, 16, 12), mat('#f4c7a9', 0.94), [-0.15, 0.15, -0.18], [1.3, 0.58, 0.8], [0.2, 0.5, 0])
      add(new THREE.SphereGeometry(0.022, 10, 8), mat('#dfba72', 0.5, 0.3), [-0.15, 0.195, -0.18])
      break
    }
    case 'shelf': {
      add(new THREE.BoxGeometry(0.64, 0.045, 0.2), mat('#8a7a66'), [0, 0, 0])
      const books: Array<[number, number, string, number]> = [[-0.22, 0.14, '#c96f4a', 0], [-0.13, 0.115, '#7d9168', 0], [-0.05, 0.15, '#7a9bb5', 0], [0.05, 0.12, '#e0c98f', -0.18]]
      for (const [bx, bh, c, tilt] of books) add(new THREE.BoxGeometry(0.05, bh, 0.13), mat(c), [bx, bh / 2 + 0.02, 0], [1, 1, 1], [0, 0, tilt])
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), mat('#9db8c9'), [0.22, 0.08, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
      add(new THREE.CylinderGeometry(0.042, 0.042, 0.032, 24), mat('#c8d9e4'), [0.22, 0.08, 0.001], [1, 1, 1], [Math.PI / 2, 0, 0])
      break
    }
    case 'window': {
      // Sculpted cottage window with sash frame, deep wooden sill, windowsill flowerbox & pleated curtains
      const frameMat = mat('#f5efe2', 0.82)
      const woodMat = mat('#ba8a5e', 0.82)
      const goldMat = mat('#dfba72', 0.45, 0.35)
      add(new THREE.BoxGeometry(0.74, 0.84, 0.055), frameMat, [0, 0, 0])
      const sky = add(new THREE.PlaneGeometry(0.62, 0.72), new THREE.MeshBasicMaterial({ map: skyTexture() }), [0, 0, 0.03])
      sky.castShadow = false
      // Inner muntin grid
      add(new THREE.BoxGeometry(0.032, 0.72, 0.06), frameMat, [0, 0, 0.006])
      add(new THREE.BoxGeometry(0.62, 0.032, 0.06), frameMat, [0, 0.04, 0.006])
      // Deep cottage sill + subtle corbels
      add(new THREE.BoxGeometry(0.94, 0.052, 0.21), woodMat, [0, -0.43, 0.065])
      for (const sx of [-0.34, 0.34]) add(new THREE.BoxGeometry(0.05, 0.07, 0.12), woodMat, [sx, -0.49, 0.05])
      // Tiny windowsill flower pot with pastel blooms
      add(new THREE.CylinderGeometry(0.055, 0.042, 0.08, 16), mat('#d48c70', 0.88), [0.16, -0.365, 0.11])
      add(new THREE.SphereGeometry(0.048, 12, 10), mat('#789a66', 0.88), [0.16, -0.31, 0.11], [1.2, 0.85, 1])
      for (const [fx, fy, c] of [[0.13, -0.285, '#f6b8b0'], [0.18, -0.278, '#fde3a7'], [0.16, -0.295, '#ffffff']] as const) {
        add(new THREE.SphereGeometry(0.018, 10, 8), mat(c, 0.85), [fx, fy, 0.13])
      }
      // Wooden curtain rod with round brass finials
      add(new THREE.CylinderGeometry(0.015, 0.015, 1.06, 12), woodMat, [0, 0.47, 0.08], [1, 1, 1], [0, 0, Math.PI / 2])
      for (const side of [-1, 1]) {
        add(new THREE.SphereGeometry(0.032, 12, 10), goldMat, [side * 0.55, 0.47, 0.08])
        // Softly pleated fabric curtain drapes
        for (let i = 0; i < 4; i++) {
          const cx = side * (0.35 + i * 0.042)
          add(
            new THREE.CylinderGeometry(0.028, 0.044, 0.84, 12),
            mat(i % 2 ? '#e3b4a2' : '#f0cab9', 0.94),
            [cx, 0.03, 0.072 + (i % 2) * 0.012],
          )
        }
        // Golden tie-back sash
        add(new THREE.BoxGeometry(0.18, 0.034, 0.095), goldMat, [side * 0.42, -0.11, 0.092])
      }
      break
    }
    case 'poster': {
      add(new THREE.BoxGeometry(0.46, 0.58, 0.028), mat('#3a3a40', 0.7), [0, 0, 0])
      const art = add(new THREE.PlaneGeometry(0.4, 0.52), new THREE.MeshBasicMaterial({ map: posterTexture() }), [0, 0, 0.016])
      art.castShadow = false
      break
    }
    case 'ball': {
      add(new THREE.SphereGeometry(0.13, 28, 20), mat('#c96f4a'), [0, 0.13, 0])
      add(new THREE.TorusGeometry(0.128, 0.014, 8, 36), mat('#f4e7c3'), [0, 0.13, 0], [1, 1, 1], [0.5, 0.4, 0])
      add(new THREE.TorusGeometry(0.128, 0.014, 8, 36), mat('#f4e7c3'), [0, 0.13, 0], [1, 1, 1], [-0.9, 0.9, 0])
      break
    }
    case 'bowl': {
      add(new THREE.CylinderGeometry(0.17, 0.12, 0.1, 28), mat('#8d8d94', 0.6), [0, 0.05, 0])
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 24), mat('#c98a6e'), [0, 0.095, 0])
      break
    }
    case 'cushion': {
      add(new THREE.SphereGeometry(0.24, 28, 20), mat('#9db8c9', 0.95), [0, 0.09, 0], [1, 0.42, 0.82])
      add(new THREE.SphereGeometry(0.025, 10, 8), mat('#7a9bb5'), [0, 0.18, 0])
      break
    }
  }
  return g
}

export class RoomScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private shell = new THREE.Group()
  private roomTheme: RoomTheme = 'cozy'
  private wallColor = '#f2efe8'
  private floorTone = 0
  private cameraDistance = 5.6
  private camera: THREE.PerspectiveCamera
  private ortho = new THREE.OrthographicCamera(-4,4,3,-3,0.1,50)
  private eye = new THREE.PerspectiveCamera(32, 1, 0.25, 40)
  private get view() {
    if (this.roomTheme !== 'dollhouse') return this.camera
    return this.decorating ? this.ortho : this.eye
  }
  private get movable() {
    return [...this.furniture.children, ...((this.shell.children[0]?.children ?? []).filter(c => c.userData.decorId))]
  }
  private dragOffset = new THREE.Vector3()
  private snapPulse = 0
  private dragOrigin = new THREE.Vector2()
  hungry = false
  private clock = new THREE.Timer()
  private raf = 0
  private disposed = false

  private rig: Rig | null = null
  private rigBaseScale = 1
  private anim: RigAnim = createRigAnim()
  private mood: Mood = 'happy'
  private reduced = false
  private meal: MealRig | null = null
  private feedingTime = 0
  private sleeping = false
  private energy = 100
  private get isAsleep() {
    return this.sleeping || this.energy <= 0
  }
  private restProgress = 0
  private petPose = new THREE.Group()
  private restBase = new THREE.Group()
  private restBounds = new THREE.Box3()
  private roamPos = new THREE.Vector2(0.02, 0.2)
  private roamTarget = new THREE.Vector2(0.02, 0.2)
  private petSurfaceY = 0.018
  private currentPerchId = 'floor'
  private jump: {
    from: THREE.Vector3
    to: THREE.Vector3
    toPerchId: string
    t: number
    duration: number
    arcHeight: number
  } | null = null
  private roamYaw = 0
  private roamWait = 2.0
  private roamWalkPhase = 0
  private roamMoving = false
  private roamWaddle = 0
  private roomLights = new Map<THREE.Light, number>()
  private lightsDirty = true
  private lastLightRestProgress = -1
  private lastLightBrightness = -1
  private baseBgColor = new THREE.Color('#f6efe7')
  private dimmedBgColor = new THREE.Color('#c8c4c0')
  private dayWindowColor = new THREE.Color('#ffffff')
  private nightWindowColor = new THREE.Color('#8e9cb4')
  private hemiLight: THREE.HemisphereLight
  private keyLight: THREE.DirectionalLight

  setSleeping(sleeping: boolean) {
    this.sleeping = sleeping
    if (this.isAsleep) {
      this.anim.hopT = -1
      this.anim.pointer.set(0, 0)
      this.roamMoving = false
    }
  }

  setEnergy(energy: number) {
    this.energy = energy
    if (this.isAsleep) {
      this.anim.hopT = -1
      this.anim.pointer.set(0, 0)
      this.roamMoving = false
    }
  }

  private captureRestBounds() {
    if (!this.rig) return
    const savedPos = this.petPose.position.clone()
    const savedRot = this.petPose.rotation.clone()
    const savedScale = this.petPose.scale.clone()
    // Measure the neutral pose even when a model finishes loading during sleep.
    this.petPose.rotation.set(0, 0, 0)
    this.petPose.scale.setScalar(1)
    this.petPose.position.set(0.3, 0, 0.45)
    this.petPose.updateMatrixWorld(true)
    // The cat's cushion stays flat while the cat lies down.
    if (this.rig.species === 'Chubby') {
      const cushions: THREE.Object3D[] = []
      this.rig.root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.name.toLowerCase().includes('pillow')) cushions.push(o) })
      cushions.forEach(o => this.restBase.attach(o))
    }
    this.restBounds.setFromObject(this.rig.root)
    this.restBounds.applyMatrix4(this.petPose.matrixWorld.clone().invert())
    // Immediately restore live pose so nothing flashes for a frame
    this.petPose.position.copy(savedPos)
    this.petPose.rotation.copy(savedRot)
    this.petPose.scale.copy(savedScale)
    this.petPose.updateMatrixWorld(true)
  }

  setFeeding(type: FoodType | null) {
    if (!type && !this.meal) return
    if (this.meal) {
      this.meal.group.removeFromParent()
      this.meal.dispose()
      this.meal = null
    }
    if (this.rig) {
      this.rig.body.rotation.x = 0
      this.rig.head.rotation.x = 0
      this.rig.root.position.set(0, 0, 0)
      this.rig.root.rotation.x = 0
      this.rig.root.scale.setScalar(this.rigBaseScale)
      this.rig.eyes.forEach(eye => { eye.scale.y = 1 })
    }
    this.feedingTime = 0
    if (type && this.rig) {
      this.anim.hopT = -1
      this.roamMoving = false
      this.jump = null
      this.roamWait = 3.2
      const depth = this.rig.frame?.depth ?? 1
      const dist = Math.max(0.84, depth * 0.74) * this.rigBaseScale
      const rotY = this.rig.root.rotation.y
      const meal = createMealStage(type, 0)
      meal.group.position.set(Math.sin(rotY) * dist, 0, Math.cos(rotY) * dist)
      meal.group.rotation.y = rotY
      this.petPose.add(meal.group)
      this.meal = meal
    } else {
      // Calm settle pause after finishing a meal so the pet never snaps or twitches
      this.roamWait = 2.4
    }
  }

  private furniture = new THREE.Group()
  private highlight: THREE.Mesh
  private raycaster = new THREE.Raycaster()
  private floorPlane = new THREE.Plane(V3(0, 1, 0), 0)
  private wallPlane = new THREE.Plane(V3(0, 0, 1), -ROOM.backZ - 0.045)

  private draggingDecor: string | null = null
  private pendingDecorMove: { id: string; x: number; y: number } | null = null
  private decorBlocked = false
  private roomItems: readonly DecorItem[] = []
  private orbiting = false
  private moved = 0
  private lastX = 0
  private azimuth = 0.22
  private azimuthTarget = 0.22

  private _decorating = false
  get decorating() { return this._decorating }
  set decorating(value: boolean) {
    if (this._decorating === value) return
    this._decorating = value
    if (value && (this.currentPerchId !== 'floor' || this.jump)) {
      this.jump = null
      this.currentPerchId = 'floor'
      this.petSurfaceY = this.roomTheme === 'dollhouse' ? 0.018 : 0
      this.roamPos.set(0.02, 0.2)
      this.roamTarget.set(0.02, 0.2)
      this.roamMoving = false
    }
    this.updateCamera()
  }
  onPet: (() => void) | null = null
  onDecorMove: ((id: string, x: number, y: number) => void) | null = null
  onDecorSelect: ((id: string | null) => void) | null = null
  onDecorBlocked: (() => void) | null = null

  private canvas: HTMLCanvasElement
  private ambientBrightness = 1
  private currentAmbient = 1
  private currentLampGlow = 0
  private ambientInitialized = false
  private lastLampGlow = -1
  private sunPatchMeshes: THREE.Object3D[] = []
  private sunPatchMats = new Set<THREE.MeshBasicMaterial>()
  private windowSkyMats = new Set<THREE.MeshBasicMaterial>()
  private lastLightweight: boolean | null = null
  private lastWidth = 0
  private lastHeight = 0
  private leftWallPlane = new THREE.Plane(V3(1, 0, 0), -ROOM.leftX - 0.045)

  private computeTargetLampGlow(ambient: number, rest: number) {
    // Smooth C1 ramp: 0 (day 1.0) -> ~0.55 (dusk 0.76) -> 1.25 (night 0.48), plus gentle nightlight while sleeping.
    const darkness = THREE.MathUtils.smoothstep(1 - ambient, 0.0, 0.52)
    return (darkness * 1.25 + 0.24 * rest) * (1 - rest * 0.52)
  }

  setEnvironment(brightness: number, lightweight: boolean) {
    const qualityChanged = this.lastLightweight !== lightweight
    this.ambientBrightness = brightness
    this.lastLightweight = lightweight
    if (!this.ambientInitialized) {
      this.ambientInitialized = true
      this.currentAmbient = brightness
      this.currentLampGlow = this.computeTargetLampGlow(brightness, this.restProgress)
      this.lastLightBrightness = -1
    }
    if (qualityChanged) {
      this.renderer.shadowMap.enabled = !lightweight
      this.renderer.setPixelRatio(lightweight ? 1 : Math.min(window.devicePixelRatio, navigator.webdriver ? 1 : 2))
      if (this.lastWidth > 0 && this.lastHeight > 0) {
        this.renderer.render(this.scene, this.view)
      }
    }
  }

  captureFrame(callback: (canvas: HTMLCanvasElement) => void) {
    this.renderer.render(this.scene, this.view)
    callback(this.canvas)
  }

  constructor(canvas: HTMLCanvasElement, options: RoomSceneOptions = {}) {
    this.canvas = canvas
    this.clock.connect(document)
    this.roomTheme = normalizeTheme(options.theme)
    this.wallColor = normalizeWallColor(options.wallColor)
    this.floorTone = normalizeFloorTone(options.floorTone)
    const automationQuality = navigator.webdriver === true
    // Use an opaque DirectComposition surface for all 3D room themes (only 2.5D illustrated needs alpha)
    // plus preserveDrawingBuffer so Chromium never flashes blank when toggling Rest, Lighting, or Arrange.
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: is25DTheme(this.roomTheme),
      preserveDrawingBuffer: true,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, automationQuality ? 1 : 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    applyStorybookRenderer(this.renderer, STORYBOOK_ART.lighting.roomExposure)
    const bg = themeBackground(this.roomTheme)
    if (bg) this.baseBgColor.set(bg)
    this.scene.background = bg ? this.baseBgColor.clone() : null

    this.camera = new THREE.PerspectiveCamera(33, 1, 0.2, 50)

    const hemi = new THREE.HemisphereLight(0xfff4dc, 0xc4c9aa, 1.65)
    this.hemiLight = hemi
    this.scene.add(hemi)
    const key = new THREE.DirectionalLight(0xfff6e8, 1.8)
    this.keyLight = key
    key.position.set(3.2, 4.6, 3.4)
    key.castShadow = true
    key.shadow.mapSize.set(automationQuality ? 1024 : 2048, automationQuality ? 1024 : 2048)
    key.shadow.camera.left = key.shadow.camera.bottom = -4
    key.shadow.camera.right = key.shadow.camera.top = 4
    key.shadow.camera.near = 0.5
    key.shadow.camera.far = 16
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.025
    key.shadow.radius = 7
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xeadefa, 0.62)
    rim.position.set(-3, 2.4, -1)
    this.scene.add(rim)
    this.applyThemeLighting()

    this.buildShell()

    // selection highlight ring (depthWrite off + polygonOffset prevents floor/rug Z-fighting)
    this.highlight = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.4, 40),
      new THREE.MeshBasicMaterial({
        color: '#c96f4a',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
    this.highlight.rotation.x = -Math.PI / 2
    this.highlight.visible = false
    this.scene.add(this.highlight)

    this.scene.add(this.furniture)
    this.petPose.position.set(.3, 0, .45)
    this.scene.add(this.petPose)
    this.scene.add(this.restBase)
    this.bindPointer()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
    this.updateCamera()
    Object.defineProperty(window, '__virtualPetRoomScene', { value: this, configurable: true })
  }

  private buildShell() {
    this.scene.add(this.shell)
    if (this.roomTheme === 'dollhouse') {
      this.furniture.visible = true
      this.roamPos.set(0.02, 0.2)
      this.roamTarget.set(0.02, 0.2)
      this.petSurfaceY = 0.018
      this.currentPerchId = 'floor'
      this.jump = null
      this.roamMoving = false
      this.petPose.position.set(0.02, 0.018, 0.2)
      this.shell.add(buildFrenchCreamDollhouse(-1.85, -2.3))
      return
    }
    if (is25DTheme(this.roomTheme)) {
      this.furniture.visible = true
      this.roamPos.set(0, 0.15)
      this.roamTarget.set(0, 0.15)
      this.roamMoving = false
      this.petPose.position.set(0, 0, 0.15)
      const shadowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.ShadowMaterial({ opacity: 0.34 })
      )
      shadowFloor.rotation.x = -Math.PI / 2
      shadowFloor.position.set(0, 0, 0)
      shadowFloor.receiveShadow = true
      this.shell.add(shadowFloor)
      return
    }
    this.furniture.visible = true
    this.petPose.position.set(0.3, 0, 0.45)
    if (this.roomTheme === 'cottage') {
      // Keep the full high-precision PBR RoundedBoxGeometry diorama rather than swapping to the 4%-decimated baked shell.
      const cottage = buildPitturaCottage(ROOM.backZ, ROOM.leftX, this.wallColor, this.floorTone)
      this.shell.add(cottage)
      return
    }
    if (this.roomTheme === 'studio') {
      this.shell.add(buildDesktopRoom(ROOM.backZ, ROOM.leftX, this.wallColor, this.floorTone))
      return
    }
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM.w, ROOM.d),
      new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.92 })
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, ROOM.backZ + ROOM.d / 2)
    floor.receiveShadow = true
    this.shell.add(floor)

    const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), mat('#f6e7c9', 0.95))
    back.position.set(0, ROOM.h / 2, ROOM.backZ)
    back.receiveShadow = true
    this.shell.add(back)

    const left = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), mat('#ead9ba', 0.95))
    left.rotation.y = Math.PI / 2
    left.position.set(ROOM.leftX, ROOM.h / 2, ROOM.backZ + ROOM.d / 2)
    left.receiveShadow = true
    this.shell.add(left)

    // baseboards
    const bbMat = mat('#fbfaf6', 0.85)
    const bb1 = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, 0.09, 0.03), bbMat)
    bb1.position.set(0, 0.045, ROOM.backZ + 0.015)
    this.shell.add(bb1)
    const bb2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, ROOM.d), bbMat)
    bb2.position.set(ROOM.leftX + 0.015, 0.045, ROOM.backZ + ROOM.d / 2)
    this.shell.add(bb2)
    this.shell.add(buildCozyRoom(ROOM.backZ, ROOM.leftX))
  }

  debugState() {
    let meshes = 0
    let lights = 0
    this.scene.traverse(object => {
      if ((object as THREE.Mesh).isMesh) meshes++
      if ((object as THREE.Light).isLight) lights++
    })
    return {
      theme: this.roomTheme,
      wallColor: this.wallColor,
      floorTone: this.floorTone,
      cameraDistance: this.cameraDistance,
      decorCount: this.furniture.children.length,
      meshes,
      lights,
    }
  }

  private applyThemeLighting() {
    if (this.roomTheme === 'dollhouse') {
      this.renderer.toneMappingExposure = 1.06
      this.hemiLight.intensity = 1.55
      this.keyLight.intensity = 1.75
      this.keyLight.position.set(2.8, 5.2, 3.2)
    } else if (this.roomTheme === 'illustrated') {
      this.renderer.toneMappingExposure = 1.04
      this.hemiLight.intensity = 1.45
      this.keyLight.intensity = 1.65
      this.keyLight.position.set(-3.2, 4.4, 2.8)
    } else if (this.roomTheme === 'cottage') {
      this.renderer.toneMappingExposure = 1.08
      this.hemiLight.intensity = 1.18
      this.keyLight.intensity = 1.55
      this.keyLight.position.set(3.2, 4.6, 3.4)
    } else {
      this.renderer.toneMappingExposure = 1.2
      this.hemiLight.intensity = 1.65
      this.keyLight.intensity = 1.8
      this.keyLight.position.set(3.2, 4.6, 3.4)
    }
    this.hemiLight.userData.baseIntensity = this.hemiLight.intensity
    this.keyLight.userData.baseIntensity = this.keyLight.intensity
    this.roomLights.delete(this.keyLight)
    this.roomLights.delete(this.hemiLight)
    this.lightsDirty = true
    this.lastLightBrightness = -1
  }

  setTheme(theme: RoomTheme, wallColor: string, floorTone: number) {
    const nextTheme = normalizeTheme(theme)
    const nextWall = normalizeWallColor(wallColor)
    const nextFloor = normalizeFloorTone(floorTone)
    if (nextTheme === this.roomTheme && nextWall === this.wallColor && nextFloor === this.floorTone) return
    this.roomTheme = nextTheme
    this.wallColor = nextWall
    this.floorTone = nextFloor
    const bg = themeBackground(nextTheme)
    if (bg) this.baseBgColor.set(bg)
    this.scene.background = bg ? this.baseBgColor.clone() : null
    this.scene.remove(this.shell)
    disposeRig(this.shell)
    this.shell = new THREE.Group()
    this.buildShell()
    this.applyThemeLighting()
    this.applyPetThemeScale()
    this.setRoom(this.roomItems)
    this.updateCamera()
  }

  private userPetScale = 1

  private applyPetThemeScale() {
    const mult = this.roomTheme === 'dollhouse' ? 0.64 : this.roomTheme === 'illustrated' ? 0.66 : 1
    this.rigBaseScale = this.userPetScale * mult
    if (this.rig) {
      this.rig.root.scale.setScalar(this.rigBaseScale)
      this.captureRestBounds()
    }
  }

  private updateCamera() {
    if (this.roomTheme === 'dollhouse') {
      const a = this.camera.aspect
      if (!this.decorating) {
        // Gentle elevated tabletop viewpoint (~15 deg downward gaze) so you look comfortably into the room
        // instead of lying on the floor, while keeping tabletops and the full arched window in frame.
        const c = this.eye
        const distance = this.cameraDistance * 0.96
        const yaw = this.azimuth
        c.position.set(Math.sin(yaw) * distance, 2.38, Math.cos(yaw) * distance)
        c.lookAt(0.02, 0.96, -0.22)
        const fov = THREE.MathUtils.clamp(34 + Math.max(0, 1.35 - a) * 15, 32, 46)
        if (c.view || c.aspect !== a || c.fov !== fov) {
          c.clearViewOffset()
          c.aspect = a
          c.fov = fov
          c.updateProjectionMatrix()
        }
        return
      }
      const height = Math.max(5.85, 6.7 / a) * this.cameraDistance / 5.6
      const c = this.ortho
      const halfW = height * a / 2
      const halfH = height / 2
      if (Math.abs(c.right - halfW) > 1e-4 || Math.abs(c.top - halfH) > 1e-4) {
        c.left = -halfW
        c.right = halfW
        c.bottom = -halfH
        c.top = halfH
        c.updateProjectionMatrix()
      }
      const yaw = 0.66 + this.azimuth - 0.12
      c.position.set(Math.sin(yaw) * 9, 6.05, Math.cos(yaw) * 9)
      c.lookAt(0, 1.08, 0)
      return
    }
    if (this.camera.fov !== 33) {
      this.camera.fov = 33
      this.camera.updateProjectionMatrix()
    }
    if (this.roomTheme === 'illustrated') {
      const r = Math.max(5.2, Math.min(6.4, this.cameraDistance * 1.15))
      const pan = Math.max(-0.18, Math.min(0.18, this.azimuth - 0.12))
      this.camera.position.set(
        Math.sin(pan) * r * 0.38,
        1.92,
        Math.cos(pan) * r + 0.18
      )
      this.camera.lookAt(0, 1.06, 0.12)
      return
    }
    const r = this.cameraDistance
    this.camera.position.set(
      Math.sin(this.azimuth) * r + 0.2,
      2.05,
      Math.cos(this.azimuth) * r - 0.4
    )
    this.camera.lookAt(0.1, 0.72, -0.35)
  }

  setCustom(custom: PetCustom, onLoadError?: () => void) {
    const prevPos = this.rig?.root.userData.accessoryPos
    if (this.rig) {
      this.rig.root.removeFromParent()
      disposeRig(this.rig.root)
    }
    disposeRig(this.restBase)
    this.restBase.clear()
    this.rig = buildPetRig(custom)
    this.rig.root.userData.onLoadError = onLoadError
    this.userPetScale = custom.size ?? 1
    this.applyPetThemeScale()
    this.rig.root.position.set(0, 0, 0)
    this.rig.root.rotation.y = (this.rig.defaultRotationY ?? 0.12) - 0.27
    this.rig.root.userData.accessoryPos = custom.accessoryPos ?? prevPos
    layoutAccessoryOn(this.rig, this.rig.root.userData.accessoryPos)
    this.petPose.add(this.rig.root)
    this.rig.root.userData.onFrame = () => this.captureRestBounds()
    this.captureRestBounds()
    this.lastLightBrightness = -1
  }

  setRoom(items: readonly DecorItem[]) {
    this.roomItems = items
    const in25D = is25DTheme(this.roomTheme)
    const isDollhouse = this.roomTheme === 'dollhouse'
    const decorScale = isDollhouse ? 0.74 : in25D ? 0.72 : 1
    const nextList = visibleRoom(items, this.roomTheme)

    // Index existing loose furniture by decorId so moves/rotations/adds NEVER dispose
    // and rebuild unchanged meshes, textures, or PointLights (eliminates decorating flicker!).
    const existing = new Map<string, THREE.Object3D>()
    for (const child of [...this.furniture.children]) {
      const id = child.userData.decorId as string | undefined
      if (id) existing.set(id, child)
    }

    const wantedIds = new Set<string>()
    let hasLitLamp = false
    for (const it of nextList) {
      if (creamLabel(it.id)) continue
      if ((in25D || isDollhouse) && (WALL_TYPES.includes(it.type) || it.id === 'd-rug' || it.id === 'd-plant')) continue
      wantedIds.add(it.id)
      const prev = existing.get(it.id)
      if (prev && prev.userData.decorType === it.type && prev.userData.hasLampLight) {
        hasLitLamp = true
      }
    }

    let lightsChanged = false
    for (const [id, child] of existing) {
      if (!wantedIds.has(id)) {
        if (child.userData.hasLampLight) lightsChanged = true
        this.furniture.remove(child)
        disposeRig(child)
        existing.delete(id)
      }
    }

    for (const it of nextList) {
      if (creamLabel(it.id)) {
        const pivot = this.shell.children[0]?.children.find(c => c.userData.decorId === it.id)
        if (pivot) {
          pivot.position.copy(creamPosition(it.x, it.y))
          pivot.rotation.y = (it.quarterTurns ?? 0) * Math.PI / 2
          pivot.userData.decorType = it.type
        }
        continue
      }
      if ((in25D || isDollhouse) && (WALL_TYPES.includes(it.type) || it.id === 'd-rug' || it.id === 'd-plant')) continue

      let g = existing.get(it.id)
      if (!g || g.userData.decorType !== it.type || g.userData.decorScale !== decorScale) {
        if (g) {
          if (g.userData.hasLampLight) lightsChanged = true
          this.furniture.remove(g)
          disposeRig(g)
        }
        const withLight = it.type === 'lamp' && !hasLitLamp
        if (withLight) {
          hasLitLamp = true
          lightsChanged = true
        }
        const built = buildFurniture(it.type, withLight)
        if (decorScale !== 1) built.scale.setScalar(decorScale)
        built.userData.decorId = it.id
        built.userData.decorType = it.type
        built.userData.decorScale = decorScale
        built.userData.hasLampLight = withLight
        this.furniture.add(built)
        g = built
      }

      g.userData.wall = it.wall
      const rawPos = toWorld(it.type, it.x, it.y, it.wall)
      if (isDollhouse) {
        g.position.copy(creamPosition(it.x, it.y))
        if (it.type === 'rug') g.position.y = 0.005
      } else {
        g.position.copy(rawPos)
      }
      g.rotation.set(0, 0, 0)
      if (WALL_TYPES.includes(it.type)) {
        g.rotation.y = it.wall === 'left' ? Math.PI / 2 : 0
        g.rotateOnAxis(V3(0, 0, 1), THREE.MathUtils.degToRad(it.rotation ?? 0))
      } else if (canRotateRoomDecor(it.type)) {
        g.rotation.y = (it.quarterTurns ?? 0) * Math.PI / 2 + THREE.MathUtils.degToRad(it.rotation ?? 0)
      }
    }
    if (lightsChanged) this.lightsDirty = true
    this.updateHighlight()
  }

  setMood(m: Mood) { this.mood = m }
  setReduced(r: boolean) { this.reduced = r }

  private selectedId: string | null = null
  select(id: string | null) {
    this.selectedId = id
    this.updateHighlight()
  }

  private updateHighlight() {
    if (!this.selectedId) { this.highlight.visible = false; return }
    const g = this.movable.find(c => c.userData.decorId === this.selectedId)
    if (!g) { this.highlight.visible = false; return }
    const wall = WALL_TYPES.includes(g.userData.decorType)
    this.highlight.visible = true
    this.highlight.position.copy(g.position)
    if (wall) {
      this.highlight.rotation.copy(g.rotation)
      if (g.userData.wall === 'left') this.highlight.position.x += 0.03
      else this.highlight.position.z += 0.03
    } else {
      this.highlight.rotation.set(-Math.PI / 2, 0, 0)
      this.highlight.position.y = 0.036
    }
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect()
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private pickDecor(e: PointerEvent): { id: string; type: DecorType } | null {
    this.raycaster.setFromCamera(this.ndc(e), this.view)
    const hits = this.raycaster.intersectObjects(this.movable, true)
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object
      while (o && !o.userData.decorId) o = o.parent
      if (o) return { id: o.userData.decorId, type: o.userData.decorType }
    }
    return null
  }

  private bindPointer() {
    const el = this.canvas
    el.style.touchAction = 'none'

    el.addEventListener('pointerdown', e => {
      if (this.isAsleep) return
      this.moved = 0
      this.lastX = e.clientX
      el.setPointerCapture(e.pointerId)
      if (this.decorating) {
        const hit = this.pickDecor(e)
        if (hit) {
          this.dragOrigin.set(e.clientX,e.clientY)
          this.draggingDecor = hit.id
          const target = this.movable.find(c => c.userData.decorId === hit.id)
          this.dragOffset.set(0,0,0)
          if (target && this.roomTheme === 'dollhouse') {
            const point = this.raycaster.ray.intersectPlane(this.floorPlane, new THREE.Vector3())
            if (point) this.dragOffset.subVectors(target.position, point)
          }
          this.pendingDecorMove = null
          this.decorBlocked = false
          this.select(hit.id)
          this.onDecorSelect?.(hit.id)
          return
        }
        this.select(null)
        this.onDecorSelect?.(null)
        return
      }
      this.orbiting = true
    })

    el.addEventListener('pointermove', e => {
      const n = this.ndc(e)
      this.anim.pointer.set(n.x, n.y)
      if (this.draggingDecor) {
        if (!this.pendingDecorMove && Math.hypot(e.clientX-this.dragOrigin.x,e.clientY-this.dragOrigin.y)<4) return
        this.moved += Math.abs(e.clientX - this.lastX)
        this.lastX = e.clientX
        const g = this.movable.find(c => c.userData.decorId === this.draggingDecor)
        if (!g) return
        const type = g.userData.decorType as DecorType
        this.raycaster.setFromCamera(n, this.view)
        const pt = new THREE.Vector3()
        const wall = g.userData.wall as DecorItem['wall']
        const plane = WALL_TYPES.includes(type) ? (wall === 'left' ? this.leftWallPlane : this.wallPlane) : this.floorPlane
        if (this.raycaster.ray.intersectPlane(plane, pt)) {
          const cream = this.roomTheme === 'dollhouse'
          pt.add(this.dragOffset)
          const snap = (n: number) => THREE.MathUtils.clamp(Math.round(n/2)*2, 2, 98)
          const { x,y } = cream ? { x:snap(pt.x/0.042+50), y:snap(pt.z/0.034+50) } : toPercent(type, pt, wall)
          const item = { id:this.draggingDecor, type, x, y, wall, quarterTurns:this.roomItems.find(i => i.id === this.draggingDecor)?.quarterTurns }
          this.decorBlocked = cream ? !creamFree(visibleRoom(this.roomItems,this.roomTheme),item) : !isRoomDecorPositionFree(this.roomItems,item)
          el.toggleAttribute('data-decor-blocked', this.decorBlocked)
          if (this.decorBlocked) return
          if (cream && (x !== this.pendingDecorMove?.x || y !== this.pendingDecorMove?.y)) this.snapPulse = 1
          g.position.copy(cream ? creamPosition(x,y) : toWorld(type, x, y, wall))
          this.updateHighlight()
          this.pendingDecorMove = { id: g.userData.decorId, x, y }
        }
        return
      }
      if (this.orbiting) {
        const dx = e.clientX - this.lastX
        this.moved += Math.abs(dx)
        this.lastX = e.clientX
        this.azimuthTarget = Math.max(-0.34, Math.min(0.52, this.azimuthTarget - dx * 0.0022))
      }
    })

    const up = (event: PointerEvent) => {
      if (this.draggingDecor && (event.type === 'pointercancel' || this.decorBlocked)) {
        this.pendingDecorMove = null
        this.setRoom(this.roomItems)
      }
      // Commit a complete drag once, so Undo restores the pre-drag position.
      if (this.pendingDecorMove) {
        const { id, x, y } = this.pendingDecorMove
        this.pendingDecorMove = null
        this.onDecorMove?.(id, x, y)
      }
      if (!this.decorating && this.orbiting && this.moved < 6 && !this.isAsleep) {
        this.handleRoomTap(event)
      }
      if (this.decorBlocked) this.onDecorBlocked?.()
      this.decorBlocked = false
      el.removeAttribute('data-decor-blocked')
      this.orbiting = false
      this.draggingDecor = null
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', () => { this.anim.pointer.set(0, 0) })
    el.addEventListener('wheel', this.onWheel, { passive: false })
  }

  private getPerchSpots(): Array<{ id: string; label: string; pos: THREE.Vector3 }> {
    const spots: Array<{ id: string; label: string; pos: THREE.Vector3 }> = []
    this.shell.updateMatrixWorld(true)
    this.shell.traverse(obj => {
      const p = obj.userData.perchSurface as { id: string; label: string; y: number; localX: number; localZ: number } | undefined
      if (!p) return
      const world = new THREE.Vector3(p.localX, p.y, p.localZ).applyMatrix4(obj.matrixWorld)
      spots.push({ id: p.id, label: p.label, pos: world })
    })
    return spots
  }

  private getFloorSurfaceY(x: number, z: number): number {
    if (this.roomTheme !== 'dollhouse') return 0
    return Math.hypot(x - 0.02, z - 0.2) < 1.15 ? 0.018 : 0
  }

  jumpToPerch(perchId: string): boolean {
    if (this.isAsleep || this.decorating || this.meal || this.jump) return false
    if (perchId === 'floor') {
      const rx = -0.38 + Math.random() * 0.82
      const rz = -0.15 + Math.random() * 0.72
      this.launchJump(V3(rx, this.getFloorSurfaceY(rx, rz), rz), 'floor')
      return true
    }
    const spot = this.getPerchSpots().find(s => s.id === perchId)
    if (!spot) return false
    this.launchJump(spot.pos, spot.id)
    return true
  }

  private launchJump(to: THREE.Vector3, toPerchId: string) {
    const from = V3(this.roamPos.x, this.petSurfaceY, this.roamPos.y)
    const dy = Math.abs(to.y - from.y)
    const dist = Math.hypot(to.x - from.x, to.z - from.z)
    this.roamMoving = false
    this.anim.hopT = -1
    this.jump = {
      from,
      to: to.clone(),
      toPerchId,
      t: 0,
      duration: THREE.MathUtils.clamp(0.68 + dist * 0.14 + dy * 0.22, 0.68, 1.08),
      arcHeight: Math.max(0.32, dy * 0.52 + 0.30),
    }
  }

  private handleRoomTap(event: PointerEvent) {
    if (this.isAsleep || this.meal) return
    this.raycaster.setFromCamera(this.ndc(event), this.view)
    // 1. Clicking directly on Momo pets it with a joyful hop
    if (this.rig) {
      const petHits = this.raycaster.intersectObject(this.rig.root, true)
      if (petHits.length > 0) {
        this.hop()
        this.onPet?.()
        return
      }
    }
    // 2. Clicking a table, sideboard, or armchair makes Momo leap right onto it!
    if (!this.jump && this.roomTheme === 'dollhouse') {
      const shellHits = this.raycaster.intersectObjects(this.shell.children, true)
      for (const hit of shellHits) {
        let cur: THREE.Object3D | null = hit.object
        while (cur) {
          const perch = cur.userData.perchSurface as { id: string; label: string; y: number; localX: number; localZ: number } | undefined
          if (perch) {
            const world = new THREE.Vector3(perch.localX, perch.y, perch.localZ).applyMatrix4(cur.matrixWorld)
            this.launchJump(world, perch.id)
            return
          }
          cur = cur.parent
        }
      }
      // 3. Clicking the floor / rug when perched hops Momo smoothly back down to that spot!
      const floorPt = new THREE.Vector3()
      if (this.raycaster.ray.intersectPlane(this.floorPlane, floorPt)) {
        const clampedX = THREE.MathUtils.clamp(floorPt.x, -1.25, 1.25)
        const clampedZ = THREE.MathUtils.clamp(floorPt.z, -0.75, 1.15)
        if (this.currentPerchId !== 'floor') {
          this.launchJump(V3(clampedX, this.getFloorSurfaceY(clampedX, clampedZ), clampedZ), 'floor')
          return
        }
      }
    }
    this.hop()
    this.onPet?.()
  }

  private onWheel = (event: WheelEvent) => {
    event.preventDefault()
    this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + Math.sign(event.deltaY) * 0.35, 4.6, 7.2)
  }

  hop() {
    if (this.isAsleep || this.jump) return
    this.anim.hopT = 0
  }

  private loop() {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    this.clock.update()
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.getElapsed()
    const prevRest = this.restProgress
    const targetRest = this.isAsleep && !this.jump ? 1 : 0
    this.restProgress = THREE.MathUtils.damp(this.restProgress, targetRest, this.reduced ? 10 : 5, dt)
    if (Math.abs(this.restProgress - targetRest) < 0.001) this.restProgress = targetRest
    const lightSpeed = this.reduced ? 10 : 6.2
    this.currentAmbient = THREE.MathUtils.damp(this.currentAmbient, this.ambientBrightness, lightSpeed, dt)
    if (Math.abs(this.currentAmbient - this.ambientBrightness) < 0.0008) this.currentAmbient = this.ambientBrightness
    const targetGlow = this.computeTargetLampGlow(this.currentAmbient, this.restProgress)
    this.currentLampGlow = THREE.MathUtils.damp(this.currentLampGlow, targetGlow, lightSpeed, dt)
    if (Math.abs(this.currentLampGlow - targetGlow) < 0.0008) this.currentLampGlow = targetGlow
    if (this.rig) {
      tickRig(this.rig, this.anim, t, dt, this.mood, this.reduced, this.restProgress)
      if (this.restProgress > 0.001) {
        this.rig.root.position.y = THREE.MathUtils.damp(this.rig.root.position.y, 0, 14, dt)
      } else if (prevRest > 0) {
        this.rig.eyes.forEach(eye => { eye.scale.y = 1 })
      }

      // Autonomous cottage roaming, tabletop parabolic jumping, and zero-energy auto-sleep
      let walkBounceY = 0
      let jumpScaleX = 1
      let jumpScaleY = 1
      let liveY = this.petSurfaceY

      if (this.jump) {
        this.jump.t = Math.min(1, this.jump.t + dt / this.jump.duration)
        const p = this.jump.t
        const dx = this.jump.to.x - this.jump.from.x
        const dz = this.jump.to.z - this.jump.from.z
        if (Math.hypot(dx, dz) > 0.04) {
          const desiredYaw = Math.atan2(dx, dz)
          const diff = Math.atan2(Math.sin(desiredYaw - this.roamYaw), Math.cos(desiredYaw - this.roamYaw))
          this.roamYaw += diff * Math.min(1, dt * 10)
        }
        if (p < 0.16) {
          // Cute crouch anticipation before leaping
          const c = Math.sin((p / 0.16) * Math.PI * 0.5)
          jumpScaleY = 1 - 0.10 * c
          jumpScaleX = 1 + 0.06 * c
          this.roamPos.set(this.jump.from.x, this.jump.from.z)
          liveY = this.jump.from.y
        } else if (p < 0.86) {
          // Smooth 3D parabolic arc over tabletop edge
          const u = (p - 0.16) / 0.70
          const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
          this.roamPos.set(
            THREE.MathUtils.lerp(this.jump.from.x, this.jump.to.x, ease),
            THREE.MathUtils.lerp(this.jump.from.z, this.jump.to.z, ease),
          )
          liveY = THREE.MathUtils.lerp(this.jump.from.y, this.jump.to.y, u) + 4 * this.jump.arcHeight * u * (1 - u)
          const stretch = Math.sin(u * Math.PI)
          jumpScaleY = 1 + 0.08 * stretch
          jumpScaleX = 1 - 0.04 * stretch
        } else {
          // Soft cushioned landing on tabletop or rug
          const l = (p - 0.86) / 0.14
          const bounce = Math.sin(l * Math.PI)
          jumpScaleY = 1 - 0.07 * bounce
          jumpScaleX = 1 + 0.04 * bounce
          this.roamPos.set(this.jump.to.x, this.jump.to.z)
          liveY = this.jump.to.y
        }
        this.roamWaddle = THREE.MathUtils.damp(this.roamWaddle, 0, 10, dt)
        if (p >= 1) {
          this.petSurfaceY = this.jump.to.y
          this.currentPerchId = this.jump.toPerchId
          this.roamPos.set(this.jump.to.x, this.jump.to.z)
          this.roamTarget.copy(this.roamPos)
          this.jump = null
          this.roamWait = this.currentPerchId === 'floor' ? (2.2 + Math.random() * 2.4) : (4.8 + Math.random() * 4.2)
        }
      } else if (this.isAsleep || this.restProgress > 0) {
        // Out of energy or resting: curl quietly in the room, NEVER hop or wander around!
        this.roamMoving = false
        this.anim.hopT = -1
        if (this.currentPerchId === 'floor') {
          const restX = this.roomTheme === 'dollhouse' ? 0.02 : 0.3
          const restZ = this.roomTheme === 'dollhouse' ? 0.2 : 0.45
          this.roamPos.x = THREE.MathUtils.damp(this.roamPos.x, restX, 3.2, dt)
          this.roamPos.y = THREE.MathUtils.damp(this.roamPos.y, restZ, 3.2, dt)
          this.petSurfaceY = THREE.MathUtils.damp(this.petSurfaceY, this.getFloorSurfaceY(this.roamPos.x, this.roamPos.y), 14, dt)
        }
        liveY = this.petSurfaceY
        this.roamYaw = THREE.MathUtils.damp(this.roamYaw, 0, 4, dt)
        this.roamWaddle = THREE.MathUtils.damp(this.roamWaddle, 0, 8, dt)
      } else if (!this.reduced && !this.meal && !this.decorating) {
        const lowEnergy = this.energy < 25
        if (this.roamMoving && this.currentPerchId === 'floor') {
          const dx = this.roamTarget.x - this.roamPos.x
          const dz = this.roamTarget.y - this.roamPos.y
          const dist = Math.hypot(dx, dz)
          if (dist < 0.06) {
            this.roamMoving = false
            this.roamWait = lowEnergy ? (3.5 + Math.random() * 2.5) : (2.0 + Math.random() * 2.6)
          } else {
            const speed = lowEnergy ? 0.36 : 0.56
            const step = Math.min(dist, speed * dt)
            this.roamPos.x += (dx / dist) * step
            this.roamPos.y += (dz / dist) * step
            this.petSurfaceY = THREE.MathUtils.damp(this.petSurfaceY, this.getFloorSurfaceY(this.roamPos.x, this.roamPos.y), 14, dt)
            liveY = this.petSurfaceY
            const desiredYaw = Math.atan2(dx, dz)
            const diff = Math.atan2(Math.sin(desiredYaw - this.roamYaw), Math.cos(desiredYaw - this.roamYaw))
            this.roamYaw += diff * Math.min(1, dt * 6.5)
            this.roamWalkPhase += dt * (lowEnergy ? 7.5 : 10.5)
            walkBounceY = Math.abs(Math.sin(this.roamWalkPhase)) * (lowEnergy ? 0.04 : 0.075)
            this.roamWaddle = Math.sin(this.roamWalkPhase) * (lowEnergy ? 0.04 : 0.065)
          }
        } else {
          this.roamMoving = false
          this.roamWaddle = THREE.MathUtils.damp(this.roamWaddle, 0, 8, dt)
          const diff = Math.atan2(Math.sin(-this.roamYaw), Math.cos(-this.roamYaw))
          this.roamYaw += diff * Math.min(1, dt * 1.8)
          this.roamWait -= dt
          if (this.roamWait <= 0) {
            const perches = this.roomTheme === 'dollhouse' ? this.getPerchSpots() : []
            if (this.currentPerchId !== 'floor') {
              // Currently sitting on a table or chair: either hop to another surface or leap gracefully back down to the rug
              const otherPerches = perches.filter(p => p.id !== this.currentPerchId)
              if (!lowEnergy && otherPerches.length > 0 && Math.random() < 0.36) {
                const next = otherPerches[Math.floor(Math.random() * otherPerches.length)]
                this.launchJump(next.pos, next.id)
              } else {
                const rx = -0.42 + Math.random() * 0.84
                const rz = -0.15 + Math.random() * 0.72
                this.launchJump(V3(rx, this.getFloorSurfaceY(rx, rz), rz), 'floor')
              }
            } else if (!lowEnergy && perches.length > 0 && Math.random() < 0.46) {
              // Playfully leap up onto the coffee table, sideboard tabletop, or armchair!
              const targetPerch = perches[Math.floor(Math.random() * perches.length)]
              this.launchJump(targetPerch.pos, targetPerch.id)
            } else if (!lowEnergy && Math.random() < 0.22) {
              this.anim.hopT = 0
              this.roamWait = 2.0 + Math.random() * 2.0
            } else {
              let nx = (is25DTheme(this.roomTheme) || this.roomTheme === 'dollhouse') ? 0.02 : 0.3
              let nz = (is25DTheme(this.roomTheme) || this.roomTheme === 'dollhouse') ? 0.2 : 0.45
              for (let tries = 0; tries < 6; tries++) {
                if (is25DTheme(this.roomTheme) || this.roomTheme === 'dollhouse') {
                  nx = -0.58 + Math.random() * 1.15
                  nz = -0.25 + Math.random() * 0.92
                  if (Math.hypot(nx - this.roamPos.x, nz - this.roamPos.y) > 0.28) break
                } else {
                  nx = -1.1 + Math.random() * 2.25
                  nz = -0.45 + Math.random() * 1.35
                  if (Math.hypot(nx - this.roamPos.x, nz - this.roamPos.y) > 0.45) break
                }
              }
              this.roamTarget.set(nx, nz)
              this.roamMoving = true
            }
          }
        }
      } else {
        this.roamWaddle = THREE.MathUtils.damp(this.roamWaddle, 0, 8, dt)
      }

      if (!this.restBounds.isEmpty()) {
        applyRestPose(this.petPose, this.restBounds, this.rig.species!, this.restProgress)
        if (this.restProgress > 0.05 && !this.reduced) {
          // Gentle upward-anchored sleeping breath so bottom fur shells never dip into the rug on exhale
          const breath = (0.5 + 0.5 * Math.sin(t * 1.45 - Math.PI / 2)) * 0.028 * this.restProgress
          this.petPose.scale.y += breath
        }
      } else {
        this.petPose.scale.setScalar(1)
        this.petPose.position.y = 0
      }
      this.petPose.scale.x *= jumpScaleX
      this.petPose.scale.y *= jumpScaleY
      this.petPose.scale.z *= jumpScaleX
      this.petPose.position.x = this.roamPos.x
      this.petPose.position.z = this.roamPos.y
      this.petPose.position.y += liveY + walkBounceY
      this.petPose.rotation.x = 0
      this.petPose.rotation.y = this.roamYaw
      this.petPose.rotation.z += this.roamWaddle
      if (this.hungry && !this.meal && !this.isAsleep && !this.roamMoving && !this.jump && this.restProgress === 0) {
        // Gentle curious lean toward you when hungry (no vertical pancake squishing!)
        const sigh = this.reduced ? 0.04 : 0.04 + 0.035 * Math.max(0, Math.sin(t * 1.6)) ** 3
        this.petPose.rotation.x += sigh
      }
    }
    this.updateLighting()
    const cottageRoot = this.shell.children[0]
    if (cottageRoot && !this.reduced) {
      const halos = cottageRoot.userData.cottageHalos as THREE.Object3D[] | undefined
      if (halos?.length) {
        halos.forEach((h, idx) => { h.rotation.z = t * (idx === 0 ? 0.55 : -0.45) })
      }
      const pendulum = cottageRoot.userData.cottagePendulum as THREE.Object3D | undefined
      if (pendulum) pendulum.rotation.z = Math.sin(t * 2.1) * 0.14
    }
    if (this.meal && this.rig) {
      this.feedingTime += dt
      const elapsed = this.feedingTime
      const motion = this.reduced ? 0 : 1
      const rotY = this.rig.root.rotation.y
      const popIn = Math.min(1, elapsed / 0.28)
      const fadeOut = elapsed > 2.65 ? Math.max(0, 1 - (elapsed - 2.65) / 0.35) : 1
      const bowlScale = (popIn < 1 ? (1 - Math.pow(1 - popIn, 3)) : 1) * fadeOut
      this.meal.group.scale.setScalar(Math.max(0.001, bowlScale))

      // 3 stepped bites during 0.55s .. 2.25s
      const eatProgress = Math.min(1, Math.max(0, (elapsed - 0.55) / 1.7))
      const biteScale = Math.max(0, 1 - Math.floor(eatProgress * 3.2) * 0.31)
      this.meal.foodPivot.scale.setScalar(Math.max(0.001, biteScale))
      this.meal.foodPivot.visible = eatProgress < 0.96

      if (elapsed < 0.55) {
        // Stage 1: excited anticipation hop
        const hop = Math.sin((elapsed / 0.55) * Math.PI) * 0.14 * motion
        this.rig.root.position.set(0, hop, 0)
        this.rig.root.rotation.x = 0
        this.rig.root.scale.setScalar(this.rigBaseScale)
        if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(elapsed * 18) * 0.48 * motion
      } else if (elapsed < 2.25) {
        // Stage 2: lean gently forward toward the bowl and munch happily
        const into = Math.min(1, (elapsed - 0.55) / 0.22)
        const outOf = Math.min(1, (2.25 - elapsed) / 0.22)
        const lean = Math.sin(Math.min(into, outOf) * Math.PI * 0.5)
        const munch = Math.sin((elapsed - 0.55) * 16)
        const nudge = lean * 0.10 * motion
        this.rig.root.position.set(Math.sin(rotY) * nudge, Math.abs(munch) * 0.025 * lean * motion, Math.cos(rotY) * nudge)
        this.rig.root.rotation.x = lean * 0.21 * motion
        const sx = 1 + munch * 0.032 * lean * motion
        const sy = 1 - munch * 0.042 * lean * motion
        this.rig.root.scale.set(this.rigBaseScale * sx, this.rigBaseScale * sy, this.rigBaseScale * sx)
        if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(elapsed * 20) * 0.52 * motion
        this.rig.eyes.forEach(eye => { eye.scale.y = 1 - 0.72 * lean })
      } else {
        // Stage 3: satisfied happy bounce
        const fin = Math.min(1, (elapsed - 2.25) / 0.75)
        const bounce = Math.abs(Math.sin(fin * Math.PI * 2)) * (1 - fin) * 0.14 * motion
        this.rig.root.position.set(0, bounce, 0)
        this.rig.root.rotation.x = 0
        this.rig.root.scale.setScalar(this.rigBaseScale)
        if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(elapsed * 14) * 0.42 * motion
        this.rig.eyes.forEach(eye => { eye.scale.y = 1 })
      }

      // Animated crumbs while munching and floating hearts at finish
      for (const sp of this.meal.sparks) {
        const matSpark = sp.mesh.material as THREE.MeshBasicMaterial
        if (!sp.isHeart) {
          const active = elapsed >= 0.6 && elapsed < 2.35 && motion > 0
          sp.mesh.visible = active
          if (active) {
            const p = ((elapsed - 0.6) * sp.speed + sp.phase) % 1
            sp.mesh.position.set(sp.baseX * (1 + p * 0.8), 0.14 + Math.sin(p * Math.PI) * 0.22, sp.baseZ * (1 + p * 0.8))
            matSpark.opacity = Math.sin(p * Math.PI) * 0.9
          }
        } else {
          const active = elapsed >= 2.05
          sp.mesh.visible = active
          if (active) {
            const p = Math.min(1, (elapsed - 2.05) * sp.speed)
            sp.mesh.position.set(sp.baseX * (1 + p * 0.4), 0.32 + p * 0.52, sp.baseZ)
            sp.mesh.rotation.y = elapsed * 2.5
            matSpark.opacity = Math.sin(p * Math.PI) * 0.95
          }
        }
      }
    }
    this.azimuth += (this.azimuthTarget - this.azimuth) * 0.06
    this.updateCamera()
    if (this.highlight.visible) {
      this.snapPulse = Math.max(0,this.snapPulse - dt * 6)
      const s = this.reduced ? 1 : 1 + Math.sin(t * 3) * 0.05 + Math.sin(this.snapPulse * Math.PI)*0.16
      this.highlight.scale.setScalar(s)
    }
    this.renderer.render(this.scene, this.view)
  }

  private updateLighting() {
    if (this.lightsDirty) {
      const lights = new Map<THREE.Light, number>()
      this.sunPatchMeshes = []
      this.sunPatchMats.clear()
      this.windowSkyMats.clear()
      this.scene.traverse(object => {
        if (object instanceof THREE.Light) {
          if (typeof object.userData.baseIntensity !== 'number') {
            object.userData.baseIntensity = this.roomLights.get(object) ?? object.intensity
          }
          lights.set(object, object.userData.baseIntensity as number)
        }
        if (object.userData.sunPatch) {
          this.sunPatchMeshes.push(object)
          const mat = object.userData.sunPatchMat as THREE.MeshBasicMaterial | undefined
          if (mat) this.sunPatchMats.add(mat)
        }
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && mesh.material instanceof THREE.MeshBasicMaterial && mesh.material.userData.windowSky) {
          this.windowSkyMats.add(mesh.material)
        }
      })
      this.roomLights = lights
      this.lightsDirty = false
    } else if (
      this.restProgress === this.lastLightRestProgress &&
      this.currentAmbient === this.lastLightBrightness &&
      this.currentLampGlow === this.lastLampGlow
    ) {
      return
    }
    const brightness = this.currentAmbient * (1 - this.restProgress * 0.56)
    const glow = this.currentLampGlow
    for (const [light, intensity] of this.roomLights) {
      const shade = light.userData.shade
      if (shade) {
        light.intensity = intensity * glow
        shade.emissiveIntensity = glow * 0.68
      } else {
        light.intensity = intensity * brightness
      }
    }
    // Keep custom Mochi fur shells in lockstep with scene lighting so fur never glows/shimmers over the dimmed body
    const furUniforms = this.rig?.root.userData.furUniforms as Array<{ uBrightness: { value: number } }> | undefined
    if (furUniforms) {
      const furScale = THREE.MathUtils.clamp(0.46 + brightness * 0.54, 0.38, 1.04)
      for (const u of furUniforms) u.uBrightness.value = furScale
    }
    // Smoothly fade floor sunlight patches & tint window garden view with ambient/sleep brightness (O(1) cached sets)
    const sunOpacity = 0.24 * THREE.MathUtils.clamp((brightness - 0.58) / 0.42, 0, 1)
    const sunVisible = sunOpacity > 0.004
    for (const mesh of this.sunPatchMeshes) mesh.visible = sunVisible
    for (const mat of this.sunPatchMats) mat.opacity = sunOpacity
    const twilightMix = THREE.MathUtils.clamp(1 - brightness, 0, 0.8)
    for (const mat of this.windowSkyMats) {
      mat.color.copy(this.dayWindowColor).lerp(this.nightWindowColor, twilightMix * 0.85)
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.baseBgColor).lerp(this.dimmedBgColor, twilightMix * 0.72)
    }
    this.lastLightRestProgress = this.restProgress
    this.lastLightBrightness = this.currentAmbient
    this.lastLampGlow = this.currentLampGlow
  }

  resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return
    if (w === this.lastWidth && h === this.lastHeight) return
    this.lastWidth = w
    this.lastHeight = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.updateCamera()
    // Immediately render a frame synchronously after resizing so the cleared WebGL buffer never flashes blank!
    this.renderer.render(this.scene, this.view)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.clock.dispose()
    this.setFeeding(null)
    if (this.rig) disposeRig(this.rig.root)
    disposeRig(this.furniture)
    disposeRig(this.restBase)
    this.roomLights.clear()
    disposeRig(this.shell)
    this.canvas.removeEventListener('wheel', this.onWheel)
    delete (window as typeof window & { __virtualPetRoomScene?: RoomScene }).__virtualPetRoomScene
    this.renderer.dispose()
  }
}
