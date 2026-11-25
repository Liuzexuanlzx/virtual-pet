import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { PetCustom, Species } from '../types/pet'

const loader = new GLTFLoader()
const assetBase = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/'
const cache = new Map<string, Promise<GLTF>>()

function loadAsset(url: string) {
  const existing = cache.get(url)
  if (existing) return existing
  const promise = loader.loadAsync(url)
  cache.set(url, promise)
  return promise
}

function hashString(value: string) {
  let hash = 0
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return hash
}

function cloneTinted(root: THREE.Object3D, tints: Record<string, string>) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const cloned = source.map(material => {
      const next = material.clone()
      const standard = next as THREE.MeshStandardMaterial
      const tint = tints[material.name]
      if (tint && standard.color) standard.color.set(tint)
      next.needsUpdate = true
      return next
    })
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]
  })
}

function normalizeNodeName(name: string) {
  return name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
}

function findBone(root: THREE.Object3D, name: string) {
  const direct = root.getObjectByName(name)
  if (direct?.type === 'Bone') return direct as THREE.Bone

  // GLTFLoader sanitizes punctuation in node names (foot.L -> footL),
  // while the Blender source keeps the readable dotted names.
  const target = normalizeNodeName(name)
  let match: THREE.Bone | null = null
  root.traverse(object => {
    if (match || object.type !== 'Bone') return
    if (normalizeNodeName(object.name) === target) match = object as THREE.Bone
  })
  return match
}

export interface AnimatedRigUpdateOptions {
  lookYaw?: number
  lookPitch?: number
  blink?: boolean
  action?: string
  moving?: boolean
  running?: boolean
  walkPhase?: number
  elapsed?: number
}

export class AnimatedWorldRig {
  root: THREE.Group
  mixer: THREE.AnimationMixer
  private actions = new Map<string, THREE.AnimationAction>()
  private current: THREE.AnimationAction | null = null
  private currentName = ''
  private headBone: THREE.Bone | null
  private eyeBones: THREE.Bone[]
  private jawBone: THREE.Bone | null
  private hipsBone: THREE.Bone | null
  private spineBone: THREE.Bone | null
  private chestBone: THREE.Bone | null
  private neckBone: THREE.Bone | null
  private upperArms: THREE.Bone[]
  private ears: THREE.Bone[]
  private tails: THREE.Bone[]
  private footBones: THREE.Bone[]
  private restQuaternions = new Map<THREE.Bone, THREE.Quaternion>()
  private look = new THREE.Quaternion()
  private additive = new THREE.Quaternion()
  private euler = new THREE.Euler()
  private footWorld = new THREE.Vector3()
  private grounded = false
  private floorOffset = 0

  constructor(root: THREE.Group, clips: THREE.AnimationClip[]) {
    this.root = root
    this.mixer = new THREE.AnimationMixer(root)
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip)
      action.setLoop(THREE.LoopRepeat, Infinity)
      this.actions.set(clip.name, action)
    }
    this.headBone = findBone(root, 'head')
    this.eyeBones = [findBone(root, 'eye.L'), findBone(root, 'eye.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.jawBone = findBone(root, 'jaw')
    this.hipsBone = findBone(root, 'hips')
    this.spineBone = findBone(root, 'spine')
    this.chestBone = findBone(root, 'chest')
    this.neckBone = findBone(root, 'neck')
    this.upperArms = [findBone(root, 'upper_arm.L'), findBone(root, 'upper_arm.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.ears = [findBone(root, 'ear.L'), findBone(root, 'ear.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.tails = [findBone(root, 'tail.01'), findBone(root, 'tail.02')].filter((bone): bone is THREE.Bone => !!bone)
    this.footBones = ['foot.L', 'foot.R', 'foot.FL', 'foot.FR', 'foot.BL', 'foot.BR']
      .map(name => findBone(root, name))
      .filter((bone): bone is THREE.Bone => !!bone)
    for (const bone of [this.headBone, this.hipsBone, this.spineBone, this.chestBone, this.neckBone, ...this.upperArms, ...this.ears, ...this.tails]) {
      if (bone) this.restQuaternions.set(bone, bone.quaternion.clone())
    }
  }

  hasClip(name: string) {
    return this.actions.has(name)
  }

  get clipNames() {
    return [...this.actions.keys()]
  }

  get activeClip() {
    return this.currentName
  }

  setAction(name: string, fade = 0.16) {
    const action = this.actions.get(name) ?? this.actions.get('Idle')
    if (!action || action === this.current) return
    const next = action
    next.reset()
    next.enabled = true
    next.setEffectiveTimeScale(1)
    next.setEffectiveWeight(1)
    next.fadeIn(fade)
    next.play()
    if (this.current) this.current.fadeOut(fade)
    this.current = next
    this.currentName = name
  }

  headWorldPosition(target = new THREE.Vector3()) {
    return this.headBone ? this.headBone.getWorldPosition(target) : this.root.getWorldPosition(target)
  }

  alignToGround(clearance = 0.025) {
    this.root.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(this.root)
    if (Number.isFinite(box.min.y)) this.root.position.y += clearance - box.min.y
    this.floorOffset = this.root.position.y
    this.grounded = true
  }

  get groundOffset() {
    return this.root.position.y
  }

  get lowestFootHeight() {
    if (!this.footBones.length) return null
    this.root.updateWorldMatrix(true, true)
    let lowest = Number.POSITIVE_INFINITY
    for (const foot of this.footBones) {
      foot.getWorldPosition(this.footWorld)
      lowest = Math.min(lowest, this.footWorld.y)
    }
    return Number.isFinite(lowest) ? lowest : null
  }

  private rotateBone(bone: THREE.Bone | null, x: number, y: number, z: number) {
    if (!bone) return
    this.euler.set(x, y, z, 'YXZ')
    this.additive.setFromEuler(this.euler)
    bone.quaternion.multiply(this.additive)
  }

  private updateGrounding(dt: number) {
    if (!this.grounded || !this.footBones.length) return
    this.root.updateWorldMatrix(true, true)
    let lowestFoot = Number.POSITIVE_INFINITY
    for (const foot of this.footBones) {
      foot.getWorldPosition(this.footWorld)
      lowestFoot = Math.min(lowestFoot, this.footWorld.y)
    }
    if (!Number.isFinite(lowestFoot)) return
    if (lowestFoot < 0.025) {
      this.root.position.y += Math.min(0.06, (0.025 - lowestFoot) * 0.72)
    } else {
      this.root.position.y = THREE.MathUtils.damp(this.root.position.y, this.floorOffset, 1.8, dt)
    }
  }

  update(dt: number, options: AnimatedRigUpdateOptions = {}) {
    for (const [bone, rest] of this.restQuaternions) bone.quaternion.copy(rest)
    this.mixer.update(dt)
    const phase = options.walkPhase ?? 0
    const elapsed = options.elapsed ?? 0
    const moving = options.moving ?? false
    const running = options.running ?? false
    const action = options.action ?? this.currentName
    if (this.currentName !== 'Sleep') {
      const yaw = THREE.MathUtils.clamp(options.lookYaw ?? 0, -0.6, 0.6)
      const pitch = THREE.MathUtils.clamp(options.lookPitch ?? 0, -0.2, 0.2)
      this.look.setFromEuler(this.euler.set(pitch, yaw, 0, 'YXZ'))
      if (this.headBone) this.headBone.quaternion.multiply(this.look)
      const eyeScale = options.blink ? 0.16 : 1
      for (const eye of this.eyeBones) eye.scale.setScalar(eyeScale)
    }
    const breath = Math.sin(elapsed * 1.8) * 0.014
    this.rotateBone(this.chestBone, breath, 0, Math.sin(elapsed * 0.72) * 0.009)
    this.rotateBone(this.neckBone, -breath * 0.45, 0, 0)
    if (moving) {
      const stride = Math.sin(phase)
      const lean = running ? 0.095 : 0.038
      this.rotateBone(this.hipsBone, 0, stride * 0.028, Math.cos(phase * 2) * (running ? 0.042 : 0.022))
      this.rotateBone(this.spineBone, lean, -stride * 0.035, stride * (running ? 0.035 : 0.018))
      for (let index = 0; index < this.upperArms.length; index++) {
        this.rotateBone(this.upperArms[index], (running ? 0.05 : 0.025) * Math.sin(phase + index * Math.PI), 0, 0)
      }
    }
    if (action === 'dance' || action === 'Dance') {
      this.rotateBone(this.chestBone, Math.sin(elapsed * 4.4) * 0.055, Math.sin(elapsed * 2.7) * 0.16, Math.sin(elapsed * 3.5) * 0.075)
      this.rotateBone(this.hipsBone, 0, Math.sin(elapsed * 2.7 + Math.PI) * 0.1, 0)
      this.rotateBone(this.headBone, 0, Math.sin(elapsed * 2.7) * 0.12, Math.sin(elapsed * 4.4) * 0.045)
    } else if (action === 'cheer' || action === 'Cheer' || action === 'trick' || action === 'Spin') {
      this.rotateBone(this.chestBone, -0.035, 0, Math.sin(elapsed * 6.2) * 0.06)
      this.rotateBone(this.headBone, -0.02, Math.sin(elapsed * 3.1) * 0.08, 0)
    } else if (action === 'throw' || action === 'Throw') {
      const windup = Math.sin(elapsed * 7.2)
      this.rotateBone(this.spineBone, 0.06 + windup * 0.025, -windup * 0.09, 0)
    } else if (action === 'point' || action === 'Point') {
      this.rotateBone(this.chestBone, -0.018, 0, -0.026)
    }
    for (let index = 0; index < this.ears.length; index++) {
      const twitch = Math.sin(elapsed * 4.1 + index * 1.7) * 0.055 + (options.blink ? 0.035 : 0)
      this.rotateBone(this.ears[index], 0, 0, (index === 0 ? 1 : -1) * twitch)
    }
    for (let index = 0; index < this.tails.length; index++) {
      const wag = Math.sin(elapsed * (moving ? 7.5 : 4.2) + phase * 0.7 + index * 0.55) * (running ? 0.2 : 0.13)
      this.rotateBone(this.tails[index], 0, wag, 0)
    }
    if (this.jawBone) {
      this.jawBone.scale.y = this.currentName === 'Speak' ? 0.86 + Math.abs(Math.sin(elapsed * 11)) * 0.38 : 1
    }
    this.updateGrounding(dt)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
  }
}

export function playerVariantFor(id: string) {
  return ['a', 'b', 'c'][hashString(id) % 3]
}

export function petKindFor(species: Species) {
  if (species === 'Fox') return 'fox'
  if (species === 'Bear') return 'bear'
  if (species === 'Rabbit' || species === 'Bunny') return 'rabbit'
  return 'cat'
}

export async function loadAnimatedPlayer(id: string, shirtColor: string, accentColor: string) {
  const variant = playerVariantFor(id)
  const gltf = await loadAsset(`${assetBase}models/world/characters/player_${variant}.glb`)
  const root = cloneSkeleton(gltf.scene) as THREE.Group
  cloneTinted(root, {
    PlayerShirt: shirtColor,
    PlayerAccent: accentColor,
  })
  root.scale.setScalar(0.96)
  const rig = new AnimatedWorldRig(root, gltf.animations)
  rig.alignToGround(0.03)
  return rig
}

export async function loadAnimatedPet(custom: PetCustom) {
  const kind = petKindFor(custom.species)
  const gltf = await loadAsset(`${assetBase}models/world/pets/pet_${kind}.glb`)
  const root = cloneSkeleton(gltf.scene) as THREE.Group
  const accent = custom.accessoryColor ?? lighten(custom.color, 0.18)
  cloneTinted(root, {
    PetBody: custom.color,
    PetAccent: accent,
    PetInnerEar: mix(custom.color, '#d99ba9', 0.5),
    PetCollar: custom.accessory === 'None' ? mix(custom.color, '#f1d28a', 0.3) : accent,
  })
  root.scale.setScalar(0.82)
  const rig = new AnimatedWorldRig(root, gltf.animations)
  rig.alignToGround(0.035)
  return rig
}

export function createPetAccessory(custom: PetCustom): THREE.Group | null {
  if (custom.accessory === 'None') return null
  const group = new THREE.Group()
  group.name = 'PetAccessory'
  const color = custom.accessoryColor ?? customColor(custom.accessory)
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: custom.accessory === 'Star clip' ? 0.45 : 0.08 })
  const dark = new THREE.MeshStandardMaterial({ color: '#41332e', roughness: 0.58 })
  const shine = new THREE.MeshStandardMaterial({ color: '#fff4d8', roughness: 0.3, metalness: 0.2 })

  if (custom.accessory === 'Knit hat') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 18), material)
    crown.position.y = 0.07
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 22), material)
    brim.rotation.x = Math.PI / 2
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), shine)
    pom.position.y = 0.19
    group.add(crown, brim, pom)
    group.userData.offsetY = 0.2
  } else if (custom.accessory === 'Bow') {
    for (const side of [-1, 1]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), material)
      lobe.scale.set(1.1, 0.55, 0.28)
      lobe.position.x = side * 0.085
      lobe.rotation.z = side * 0.35
      group.add(lobe)
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), shine)
    group.add(knot)
    group.userData.offsetY = 0.23
  } else if (custom.accessory === 'Round glasses') {
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 22), dark)
      rim.position.x = side * 0.085
      rim.position.z = 0.12
      group.add(rim)
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 8), dark)
    bridge.rotation.z = Math.PI / 2
    bridge.position.z = 0.12
    group.add(bridge)
    group.userData.offsetY = 0.13
  } else if (custom.accessory === 'Soft scarf' || custom.accessory === 'Red scarf') {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 24), material)
    scarf.rotation.x = Math.PI / 2
    group.add(scarf)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.035), material)
    tail.position.set(0.1, -0.15, 0.12)
    tail.rotation.z = -0.2
    group.add(tail)
    group.userData.offsetY = -0.03
  } else {
    const shape = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI / 2 + i * Math.PI / 5
      const radius = i % 2 === 0 ? 0.075 : 0.034
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      if (i === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
    shape.closePath()
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), material)
    star.position.z = -0.018
    group.add(star)
    group.userData.offsetY = 0.2
  }

  group.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh) mesh.castShadow = true
  })
  return group
}

function customColor(accessory: PetCustom['accessory']) {
  const colors: Record<Exclude<PetCustom['accessory'], 'None'>, string> = {
    'Knit hat': '#57575e',
    Bow: '#c96f4a',
    'Round glasses': '#2e2e33',
    'Soft scarf': '#7d9168',
    'Red scarf': '#d4604e',
    'Star clip': '#d9a94a',
  }
  return colors[accessory as Exclude<PetCustom['accessory'], 'None'>]
}

function parseHex(hex: string) {
  const color = new THREE.Color()
  color.setStyle(hex)
  return color
}

function lighten(hex: string, amount: number) {
  return '#' + parseHex(hex).offsetHSL(0, 0, amount).getHexString()
}

function mix(a: string, b: string, amount: number) {
  return '#' + parseHex(a).lerp(parseHex(b), amount).getHexString()
}
