import * as THREE from 'three'
import { buildPetRig, createRigAnim, disposeRig, layoutAccessoryOn, tickRig, type Mood, type Rig, type RigAnim } from './pet'
import type { DecorItem, DecorType, PetCustom, RoomTheme } from '../types/pet'
import { foodSprite, type FoodType } from './feeding'
import { prepareMouth, setMouthOpening } from './mouth'
import { applyRestPose } from './rest'
import { buildCozyRoom } from './cozyRoom'
import { buildDesktopRoom, normalizeFloorTone, normalizeWallColor } from './desktopRoom'

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** room shell dimensions */
const ROOM = { w: 4.6, d: 3.2, h: 2.9, backZ: -1.7, leftX: -2.3 }
const WALL_TYPES: DecorType[] = ['shelf', 'window', 'poster']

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
  g.fillStyle = '#ead4ae'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 64) {
    g.fillStyle = '#d4b88f'; g.fillRect(0, y, s, 2)
    for (let x = (y / 64) % 2 ? 90 : 30; x < s; x += 170) { g.fillRect(x, y, 2, 64) }
    g.strokeStyle = '#ddc39e'; g.lineWidth = 1
    for(let i=0;i<4;i++) { g.beginPath(); g.moveTo(0,y+12+i*12); g.bezierCurveTo(150,y+7+i*12,330,y+18+i*12,s,y+12+i*12); g.stroke() }
  }
}, 512)

const rugTexture = () => canvasTexture((g, s) => {
  g.fillStyle = '#eee4cf'; g.fillRect(0, 0, s, s)
  for (const [r, w, c] of [[110, 5, '#d9c9a9'], [82, 4, '#d9c9a9'], [52, 3.4, '#cbb894']] as const) {
    g.beginPath(); g.arc(s / 2, s / 2, r, 0, Math.PI * 2); g.lineWidth = w; g.strokeStyle = c; g.stroke()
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
      const rug = add(new THREE.CylinderGeometry(0.66, 0.66, 0.025, 48), new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.95 }), [0, 0.013, 0])
      rug.castShadow = false
      break
    }
    case 'plant': {
      add(new THREE.CylinderGeometry(0.1, 0.078, 0.15, 24), mat('#c96f4a'), [0, 0.075, 0])
      add(new THREE.CylinderGeometry(0.088, 0.088, 0.02, 24), mat('#8a5a40'), [0, 0.15, 0])
      add(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 8), mat('#7d9168'), [0, 0.28, 0])
      const leaf = mat('#8fa377')
      add(new THREE.SphereGeometry(0.09, 16, 12), leaf, [0, 0.46, 0], [1, 1.15, 1])
      add(new THREE.SphereGeometry(0.07, 14, 10), leaf, [-0.08, 0.38, 0.03])
      add(new THREE.SphereGeometry(0.065, 14, 10), leaf, [0.08, 0.36, -0.02])
      add(new THREE.SphereGeometry(0.05, 12, 10), mat('#7d9168'), [0.03, 0.55, 0.02])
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
      add(new THREE.TorusGeometry(0.3, 0.1, 16, 40), mat('#c96f4a'), [0, 0.07, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
      const inner = add(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 32), mat('#e9b298', 0.95), [0, 0.05, 0])
      inner.castShadow = false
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
      add(new THREE.BoxGeometry(0.68, 0.78, 0.05), mat('#e8e4d8', 0.8), [0, 0, 0])
      const sky = add(new THREE.PlaneGeometry(0.58, 0.68), new THREE.MeshBasicMaterial({ map: skyTexture() }), [0, 0, 0.028])
      sky.castShadow = false
      add(new THREE.BoxGeometry(0.03, 0.68, 0.055), mat('#e8e4d8', 0.8), [0, 0, 0.004])
      add(new THREE.BoxGeometry(0.58, 0.03, 0.055), mat('#e8e4d8', 0.8), [0, 0, 0.004])
      add(new THREE.BoxGeometry(.88,.045,.18),mat('#bd9166'),[0,-.41,.05])
      add(new THREE.BoxGeometry(.96,.025,.025),mat('#bd9166'),[0,.45,.07])
      for (const side of [-1,1]) {
        for(let i=0;i<4;i++) add(new THREE.CylinderGeometry(.032,.04,.79,10),mat(i%2?'#d8a997':'#e5bdac'),[side*(.35+i*.035),.015,.065])
        add(new THREE.BoxGeometry(.16,.035,.085),mat('#dfbb77'),[side*.4,-.13,.09])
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
  private clock = new THREE.Clock()
  private raf = 0
  private disposed = false

  private rig: Rig | null = null
  private anim: RigAnim = createRigAnim()
  private mood: Mood = 'happy'
  private reduced = false
  private food: THREE.Sprite | null = null
  private feedingTime = 0
  private sleeping = false
  private restProgress = 0
  private petPose = new THREE.Group()
  private restBase = new THREE.Group()
  private restBounds = new THREE.Box3()
  private roomLights = new Map<THREE.Light, number>()
  private lightsDirty = true
  private lastLightRestProgress = -1

  setSleeping(sleeping: boolean) {
    this.sleeping = sleeping
    this.anim.hopT = -1
    this.anim.pointer.set(0, 0)
    if (!sleeping) this.rig?.eyes.forEach(eye => { eye.scale.y = 1 })
  }

  private captureRestBounds() {
    if (!this.rig) return
    this.lightsDirty = true
    // Measure the neutral pose even when a model finishes loading during sleep.
    this.petPose.rotation.z = 0
    this.petPose.scale.setScalar(1)
    this.petPose.position.set(.3, 0, .45)
    this.petPose.updateMatrixWorld(true)
    // The cat's cushion stays flat while the cat lies down.
    if (this.rig.species === 'Chubby') {
      const cushions: THREE.Object3D[] = []
      this.rig.root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.name.toLowerCase().includes('pillow')) cushions.push(o) })
      cushions.forEach(o => this.restBase.attach(o))
    }
    this.restBounds.setFromObject(this.rig.root)
    this.restBounds.applyMatrix4(this.petPose.matrixWorld.clone().invert())
  }

  setFeeding(type: FoodType | null) {
    if (this.food) {
      this.food.removeFromParent()
      this.food.material.map?.dispose()
      this.food.material.dispose()
      this.food = null
    }
    if (this.rig) {
      setMouthOpening(this.rig, 0)
      this.rig.body.rotation.x = 0
      this.rig.head.rotation.x = 0
      this.rig.root.position.y = 0
    }
    this.feedingTime = 0
    if (type && this.rig) {
      this.anim.hopT = -1
      this.food = foodSprite(type)
      this.rig.root.add(this.food)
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
  private azimuth = 0.05
  private azimuthTarget = 0.05

  decorating = false
  onPet: (() => void) | null = null
  onDecorMove: ((id: string, x: number, y: number) => void) | null = null
  onDecorSelect: ((id: string | null) => void) | null = null
  onDecorBlocked: (() => void) | null = null

  private canvas: HTMLCanvasElement
  private ambientBrightness = 1
  private leftWallPlane = new THREE.Plane(V3(1, 0, 0), -ROOM.leftX - 0.045)

  setEnvironment(brightness: number, lightweight: boolean) {
    this.ambientBrightness = brightness
    this.lightsDirty = true
    this.renderer.shadowMap.enabled = !lightweight
    this.renderer.setPixelRatio(lightweight ? 1 : Math.min(window.devicePixelRatio, navigator.webdriver ? 1 : 2))
  }

  captureFrame(callback: (canvas: HTMLCanvasElement) => void) {
    this.renderer.render(this.scene, this.camera)
    callback(this.canvas)
  }

  constructor(canvas: HTMLCanvasElement, options: RoomSceneOptions = {}) {
    this.canvas = canvas
    this.roomTheme = options.theme === 'studio' ? 'studio' : 'cozy'
    this.wallColor = normalizeWallColor(options.wallColor)
    this.floorTone = normalizeFloorTone(options.floorTone)
    const automationQuality = navigator.webdriver === true
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, automationQuality ? 1 : 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.2
    this.scene.background = new THREE.Color(this.roomTheme === 'studio' ? '#ded8cf' : '#f4e7cf')

    this.camera = new THREE.PerspectiveCamera(33, 1, 0.1, 60)

    const hemi = new THREE.HemisphereLight(0xfff4dc, 0xc4c9aa, 1.65)
    this.scene.add(hemi)
    const key = new THREE.DirectionalLight(0xfff6e8, 1.8)
    key.position.set(3.2, 4.6, 3.4)
    key.castShadow = true
    key.shadow.mapSize.set(automationQuality ? 1024 : 2048, automationQuality ? 1024 : 2048)
    key.shadow.camera.left = key.shadow.camera.bottom = -4
    key.shadow.camera.right = key.shadow.camera.top = 4
    key.shadow.radius = 7
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xe8ecf2, 0.5)
    rim.position.set(-3, 2.4, -1)
    this.scene.add(rim)

    this.buildShell()

    // selection highlight ring
    this.highlight = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.4, 40),
      new THREE.MeshBasicMaterial({ color: '#c96f4a', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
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

  setTheme(theme: RoomTheme, wallColor: string, floorTone: number) {
    const nextWall = normalizeWallColor(wallColor)
    const nextFloor = normalizeFloorTone(floorTone)
    if (theme === this.roomTheme && nextWall === this.wallColor && nextFloor === this.floorTone) return
    this.roomTheme = theme
    this.wallColor = nextWall
    this.floorTone = nextFloor
    this.scene.background = new THREE.Color(theme === 'studio' ? '#ded8cf' : '#f4e7cf')
    this.scene.remove(this.shell)
    disposeRig(this.shell)
    this.shell = new THREE.Group()
    this.buildShell()
    this.lightsDirty = true
  }

  private updateCamera() {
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
    prepareMouth(this.rig)
    this.rig.root.position.set(0, 0, 0)
    this.rig.root.rotation.y = (this.rig.defaultRotationY ?? 0.12) - 0.27
    this.rig.root.userData.accessoryPos = prevPos ?? custom.accessoryPos
    layoutAccessoryOn(this.rig, this.rig.root.userData.accessoryPos)
    this.petPose.add(this.rig.root)
    this.rig.root.userData.onFrame = () => this.captureRestBounds()
    this.captureRestBounds()
  }

  setRoom(items: DecorItem[]) {
    this.roomItems = items
    while (this.furniture.children.length) {
      const c = this.furniture.children[0]
      this.furniture.remove(c)
      disposeRig(c)
    }
    this.lightsDirty = true
    let lit = false
    for (const it of items) {
      const withLight = it.type === 'lamp' && !lit
      if (withLight) lit = true
      const g = buildFurniture(it.type, withLight)
      g.userData.decorId = it.id
      g.userData.decorType = it.type
      g.userData.wall = it.wall
      g.position.copy(toWorld(it.type, it.x, it.y, it.wall))
      if (WALL_TYPES.includes(it.type)) {
        g.rotation.y = it.wall === 'left' ? Math.PI / 2 : 0
        g.rotateOnAxis(V3(0, 0, 1), THREE.MathUtils.degToRad(it.rotation ?? 0))
      } else if (canRotateRoomDecor(it.type)) {
        g.rotation.y = (it.quarterTurns ?? 0) * Math.PI / 2 + THREE.MathUtils.degToRad(it.rotation ?? 0)
      }
      this.furniture.add(g)
    }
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
    const g = this.furniture.children.find(c => c.userData.decorId === this.selectedId)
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
      this.highlight.position.y = 0.02
    }
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect()
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private pickDecor(e: PointerEvent): { id: string; type: DecorType } | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    const hits = this.raycaster.intersectObjects(this.furniture.children, true)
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
      if (this.sleeping) return
      this.moved = 0
      this.lastX = e.clientX
      el.setPointerCapture(e.pointerId)
      if (this.decorating) {
        const hit = this.pickDecor(e)
        if (hit) {
          this.draggingDecor = hit.id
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
        this.moved += Math.abs(e.clientX - this.lastX)
        this.lastX = e.clientX
        const g = this.furniture.children.find(c => c.userData.decorId === this.draggingDecor)
        if (!g) return
        const type = g.userData.decorType as DecorType
        this.raycaster.setFromCamera(n, this.camera)
        const pt = new THREE.Vector3()
        const wall = g.userData.wall as DecorItem['wall']
        const plane = WALL_TYPES.includes(type) ? (wall === 'left' ? this.leftWallPlane : this.wallPlane) : this.floorPlane
        if (this.raycaster.ray.intersectPlane(plane, pt)) {
          const { x, y } = toPercent(type, pt, wall)
          this.decorBlocked = !isRoomDecorPositionFree(this.roomItems, { id: this.draggingDecor, type, x, y, wall })
          el.toggleAttribute('data-decor-blocked', this.decorBlocked)
          if (this.decorBlocked) return
          g.position.copy(toWorld(type, x, y, wall))
          this.updateHighlight()
          this.pendingDecorMove = { id: g.userData.decorId, x, y }
        }
        return
      }
      if (this.orbiting) {
        const dx = e.clientX - this.lastX
        this.moved += Math.abs(dx)
        this.lastX = e.clientX
        this.azimuthTarget = Math.max(-0.32, Math.min(0.42, this.azimuthTarget - dx * 0.0022))
      }
    })

    const up = () => {
      // Commit a complete drag once, so Undo restores the pre-drag position.
      if (this.pendingDecorMove) {
        const { id, x, y } = this.pendingDecorMove
        this.pendingDecorMove = null
        this.onDecorMove?.(id, x, y)
      }
      if (!this.decorating && this.orbiting && this.moved < 6) { this.hop(); this.onPet?.() }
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

  private onWheel = (event: WheelEvent) => {
    if (this.sleeping) return
    event.preventDefault()
    this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + Math.sign(event.deltaY) * 0.35, 4.8, 7.2)
  }

  hop() {
    if (this.sleeping) return
    this.anim.hopT = 0
  }

  private loop() {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.elapsedTime
    const targetRest = this.sleeping ? 1 : 0
    this.restProgress = this.reduced ? targetRest : THREE.MathUtils.damp(this.restProgress, targetRest, 5, dt)
    if (Math.abs(this.restProgress - targetRest) < .001) this.restProgress = targetRest
    if (this.rig) {
      tickRig(this.rig, this.anim, t, dt, this.sleeping ? 'sleepy' : this.mood, this.reduced || this.restProgress > 0)
      if (this.restProgress > 0) this.rig.root.position.y = 0
      if (!this.restBounds.isEmpty()) applyRestPose(this.petPose, this.restBounds, this.rig.species!, this.restProgress)
      if (this.rig.species === 'Chubby') this.petPose.position.y += .08 * this.restProgress
    }
    this.updateLighting()
    if (this.food && this.rig) {
      this.feedingTime += dt
      const elapsed = this.feedingTime
      const height = this.rig.frame?.height ?? 1.6
      const depth = this.rig.frame?.depth ?? 1
      const approach = Math.min(1, elapsed / 0.65)
      const chew = Math.sin(Math.max(0, elapsed - 0.65) * 17)
      const motion = this.reduced ? 0 : 1
      setMouthOpening(this.rig, this.reduced || elapsed < 0.65 ? 1 : 0.10 + (chew + 1) * 0.45)
      // Feeding animates only the mouth; keep the companion still.
      this.rig.body.rotation.set(0, 0, 0)
      this.rig.head.rotation.set(0, 0, 0)
      this.rig.root.position.y = 0
      const mouth = this.rig.feedingMouth
      this.food.position.copy(mouth?.position ?? V3(0, height * 0.65, depth * 0.45))
      this.food.position.y -= (1 - approach) * height * 0.25
      const forward = V3(0, 0, 1).applyQuaternion(mouth?.quaternion ?? new THREE.Quaternion())
      this.food.position.addScaledVector(forward, 0.11 + (1 - approach) * 0.2)
      const consumed = Math.min(1, Math.max(0, (elapsed - 0.9) / 1.95))
      const size = height * 0.34 * (1 - consumed * 0.85)
      this.food.scale.setScalar(size)
      this.food.material.opacity = Math.min(1, elapsed * 5) * (1 - consumed)
      this.food.material.rotation = chew * 0.08 * motion
    }
    this.azimuth += (this.azimuthTarget - this.azimuth) * 0.06
    this.updateCamera()
    if (this.highlight.visible) {
      const s = 1 + Math.sin(t * 3) * 0.05
      this.highlight.scale.setScalar(s)
    }
    this.renderer.render(this.scene, this.camera)
  }

  private updateLighting() {
    if (this.lightsDirty) {
      const lights = new Map<THREE.Light, number>()
      this.scene.traverse(object => {
        if (object instanceof THREE.Light) {
          lights.set(object, this.roomLights.get(object) ?? object.intensity)
        }
      })
      this.roomLights = lights
      this.lightsDirty = false
    } else if (this.restProgress === this.lastLightRestProgress) {
      return
    }
    const brightness = this.ambientBrightness * (1 - this.restProgress * .78)
    for (const [light, intensity] of this.roomLights) light.intensity = intensity * brightness
    this.lastLightRestProgress = this.restProgress
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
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
