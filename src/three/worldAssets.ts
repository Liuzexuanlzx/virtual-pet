import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { PetCustom, Species } from '../types/pet'
import { auditSurfaceMaterials, getSurfaceNormalTexture, type SurfaceDetailKind } from './surfaceDetail'
import { createGLTFLoader } from './gltfLoader'

const loader = createGLTFLoader()
const fbxLoader = new FBXLoader()
const assetBase = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/'
const cache = new Map<string, Promise<GLTF>>()
let villagerBackpackPromise: Promise<THREE.Group | null> | null = null

function loadVillagerBackpack(): Promise<THREE.Group | null> {
  if (!villagerBackpackPromise) {
    villagerBackpackPromise = fbxLoader
      .loadAsync(`${assetBase}models/world/characters/villager_backpack.fbx`)
      .then(group => {
        const leatherMat = new THREE.MeshStandardMaterial({ color: '#7a5236', roughness: 0.84, metalness: 0.04 })
        const strapMat = new THREE.MeshStandardMaterial({ color: '#4d3221', roughness: 0.78, metalness: 0.08 })
        group.traverse(o => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          m.castShadow = true
          m.receiveShadow = true
          m.material = /strap|buckle|metal/i.test(m.name) ? strapMat : leatherMat
        })
        group.updateMatrixWorld(true)
        const bb = new THREE.Box3().setFromObject(group)
        const size = bb.getSize(new THREE.Vector3())
        const center = bb.getCenter(new THREE.Vector3())
        const scale = 0.42 / Math.max(size.y, 0.01)
        const holder = new THREE.Group()
        group.scale.setScalar(scale)
        group.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
        holder.add(group)
        return holder
      })
      .catch(() => null)
  }
  return villagerBackpackPromise
}

const VILLAGER_WARDROBE: Array<{ shirt: string; accent: string; pants: string; hair: string; cloak: string; hat: boolean }> = [
  { shirt: '#6a8a63', accent: '#c9885b', pants: '#5e5042', hair: '#4c3424', cloak: '#4d6b52', hat: true },
  { shirt: '#bf6d50', accent: '#e8d7b7', pants: '#4d544c', hair: '#7c5332', cloak: '#8f4c38', hat: false },
  { shirt: '#4f767d', accent: '#d9b97e', pants: '#5c5247', hair: '#322926', cloak: '#3b5a63', hat: true },
  { shirt: '#d4bd8e', accent: '#7a5438', pants: '#5a4d3f', hair: '#9c6e3e', cloak: '#8c6943', hat: false },
  { shirt: '#7d6278', accent: '#e5d4b7', pants: '#4e4c52', hair: '#453127', cloak: '#5d475c', hat: true },
]

const SURFACE_DETAILS: Record<string, { kind: SurfaceDetailKind; repeat: [number, number]; strength: number; seed: number }> = {
  PlayerSkin: { kind: 'skin', repeat: [2, 2], strength: 0.22, seed: 3 },
  PlayerShirt: { kind: 'fabric', repeat: [4, 4], strength: 0.34, seed: 5 },
  PlayerPants: { kind: 'fabric', repeat: [4, 4], strength: 0.3, seed: 7 },
  PlayerShoes: { kind: 'leather', repeat: [2, 2], strength: 0.36, seed: 11 },
  PlayerHair: { kind: 'fur', repeat: [3, 3], strength: 0.24, seed: 13 },
  PlayerAccent: { kind: 'fabric', repeat: [3, 3], strength: 0.3, seed: 17 },
  PetBody: { kind: 'fur', repeat: [2, 2], strength: 0.38, seed: 19 },
  PetAccent: { kind: 'fur', repeat: [1, 1], strength: 0.16, seed: 23 },
  PetInnerEar: { kind: 'fur', repeat: [2, 2], strength: 0.18, seed: 29 },
  PetCollar: { kind: 'leather', repeat: [2, 2], strength: 0.38, seed: 31 },
  PetNose: { kind: 'skin', repeat: [2, 2], strength: 0.24, seed: 37 },
  PetBlush: { kind: 'skin', repeat: [2, 2], strength: 0.14, seed: 41 },
}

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
      const detail = SURFACE_DETAILS[material.name]
      if (detail && standard.isMeshStandardMaterial && !standard.normalMap) {
        standard.normalMap = getSurfaceNormalTexture(detail.kind, detail.repeat, detail.seed)
        standard.normalScale.set(detail.strength, detail.strength)
        standard.userData.surfaceDetail = detail.kind
      }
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

export type PetMicroAction = 'sniff' | 'head-tilt' | 'shake' | 'ear-flick'

export interface AnimatedRigUpdateOptions {
  lookYaw?: number
  lookPitch?: number
  blink?: boolean
  action?: string
  moving?: boolean
  running?: boolean
  walkPhase?: number
  elapsed?: number
  phaseOffset?: number
  microAction?: PetMicroAction
  microProgress?: number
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
  private spineSecondaryBone: THREE.Bone | null
  private chestBone: THREE.Bone | null
  private neckBone: THREE.Bone | null
  private neckSecondaryBone: THREE.Bone | null
  private clavicles: THREE.Bone[]
  private upperArms: THREE.Bone[]
  private forearms: THREE.Bone[]
  private hands: THREE.Bone[]
  private fingerBones: THREE.Bone[]
  private toeBones: THREE.Bone[]
  private ears: THREE.Bone[]
  private earTips: THREE.Bone[]
  private tails: THREE.Bone[]
  private footBones: THREE.Bone[]
  private restQuaternions = new Map<THREE.Bone, THREE.Quaternion>()
  private look = new THREE.Quaternion()
  private additive = new THREE.Quaternion()
  private euler = new THREE.Euler()
  private footWorld = new THREE.Vector3()
  private grounded = false
  private floorOffset = 0
  private footGroundHeight = 0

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
    this.spineSecondaryBone = findBone(root, 'spine.02')
    this.chestBone = findBone(root, 'chest')
    this.neckBone = findBone(root, 'neck')
    this.neckSecondaryBone = findBone(root, 'neck.02')
    this.clavicles = [findBone(root, 'clavicle.L'), findBone(root, 'clavicle.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.upperArms = [findBone(root, 'upper_arm.L'), findBone(root, 'upper_arm.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.forearms = [findBone(root, 'forearm.L'), findBone(root, 'forearm.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.hands = [findBone(root, 'hand.L'), findBone(root, 'hand.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.fingerBones = ['L', 'R'].flatMap(suffix => [
      ...[0, 1, 2, 3].flatMap(finger => [
        findBone(root, `finger${finger}.${suffix}.01`),
        findBone(root, `finger${finger}.${suffix}.02`),
      ]),
      findBone(root, `thumb.${suffix}.01`),
      findBone(root, `thumb.${suffix}.02`),
    ]).filter((bone): bone is THREE.Bone => !!bone)
    this.toeBones = ['toe.L', 'toe.R', 'toe.FL.0', 'toe.FL.1', 'toe.FL.2', 'toe.FR.0', 'toe.FR.1', 'toe.FR.2', 'toe.BL.0', 'toe.BL.1', 'toe.BL.2', 'toe.BR.0', 'toe.BR.1', 'toe.BR.2']
      .map(name => findBone(root, name))
      .filter((bone): bone is THREE.Bone => !!bone)
    this.ears = [findBone(root, 'ear.L'), findBone(root, 'ear.R')].filter((bone): bone is THREE.Bone => !!bone)
    this.earTips = [findBone(root, 'ear.L.tip'), findBone(root, 'ear.R.tip')].filter((bone): bone is THREE.Bone => !!bone)
    this.tails = ['tail.01', 'tail.02', 'tail.03', 'tail.04', 'tail.05']
      .map(name => findBone(root, name))
      .filter((bone): bone is THREE.Bone => !!bone)
    this.footBones = ['foot.L', 'foot.R', 'foot.FL', 'foot.FR', 'foot.BL', 'foot.BR']
      .map(name => findBone(root, name))
      .filter((bone): bone is THREE.Bone => !!bone)
    for (const bone of [this.headBone, this.hipsBone, this.spineBone, this.spineSecondaryBone, this.chestBone, this.neckBone, this.neckSecondaryBone, ...this.clavicles, ...this.upperArms, ...this.forearms, ...this.hands, ...this.fingerBones, ...this.toeBones, ...this.ears, ...this.earTips, ...this.tails]) {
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

  get jointAudit() {
    let boneCount = 0
    this.root.traverse(object => { if (object.type === 'Bone') boneCount++ })
    return {
      boneCount,
      clavicles: this.clavicles.length,
      fingers: this.fingerBones.length,
      toes: this.toeBones.length,
      ears: this.ears.length,
      earTips: this.earTips.length,
      tails: this.tails.length,
      secondarySpine: !!this.spineSecondaryBone,
      secondaryNeck: !!this.neckSecondaryBone,
    }
  }

  get surfaceAudit() {
    return auditSurfaceMaterials(this.root)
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
    this.root.updateWorldMatrix(true, true)
    this.footGroundHeight = this.lowestFootWorldHeight()
    this.grounded = true
  }

  get groundOffset() {
    return this.root.position.y
  }

  private lowestFootWorldHeight() {
    if (!this.footBones.length) return Number.NaN
    this.root.updateWorldMatrix(true, true)
    let lowest = Number.POSITIVE_INFINITY
    for (const foot of this.footBones) {
      foot.getWorldPosition(this.footWorld)
      lowest = Math.min(lowest, this.footWorld.y)
    }
    return Number.isFinite(lowest) ? lowest : Number.NaN
  }

  get lowestFootHeight() {
    const lowest = this.lowestFootWorldHeight()
    return Number.isFinite(lowest) ? lowest : null
  }

  get footReferenceHeight() {
    return Number.isFinite(this.footGroundHeight) ? this.footGroundHeight : null
  }

  private rotateBone(bone: THREE.Bone | null, x: number, y: number, z: number) {
    if (!bone) return
    this.euler.set(x, y, z, 'YXZ')
    this.additive.setFromEuler(this.euler)
    bone.quaternion.multiply(this.additive)
  }

  private updateGrounding(dt: number, moving: boolean) {
    if (!this.grounded || !this.footBones.length || !Number.isFinite(this.footGroundHeight)) return
    const lowestFoot = this.lowestFootWorldHeight()
    if (!Number.isFinite(lowestFoot)) return
    const penetration = this.footGroundHeight - lowestFoot
    if (penetration > 0.006) {
      this.root.position.y = Math.min(this.floorOffset + 0.1, this.root.position.y + Math.min(0.08, penetration * 0.75))
    } else if (!moving || lowestFoot > this.footGroundHeight + 0.16) {
      this.root.position.y = THREE.MathUtils.damp(this.root.position.y, this.floorOffset, 2.4, dt)
    }
  }

  update(dt: number, options: AnimatedRigUpdateOptions = {}) {
    for (const [bone, rest] of this.restQuaternions) bone.quaternion.copy(rest)
    this.mixer.update(dt)
    const phase = options.walkPhase ?? 0
    const elapsed = options.elapsed ?? 0
    const phaseOffset = options.phaseOffset ?? 0
    const moving = options.moving ?? false
    const running = options.running ?? false
    const action = options.action ?? this.currentName
    const idleLookYaw = Math.sin(elapsed * (moving ? 0.55 : 0.37) + phaseOffset) * (moving ? 0.018 : 0.065)
    const idleLookPitch = Math.sin(elapsed * 0.29 + phaseOffset * 1.7) * (moving ? 0.006 : 0.018)
    if (this.currentName !== 'Sleep') {
      const yaw = THREE.MathUtils.clamp((options.lookYaw ?? 0) + idleLookYaw, -0.65, 0.65)
      const pitch = THREE.MathUtils.clamp((options.lookPitch ?? 0) + idleLookPitch, -0.24, 0.24)
      this.look.setFromEuler(this.euler.set(pitch, yaw, Math.sin(elapsed * 0.22 + phaseOffset) * (moving ? 0.004 : 0.012), 'YXZ'))
      if (this.headBone) this.headBone.quaternion.multiply(this.look)
      const eyeScale = options.blink ? 0.16 : 1
      for (const eye of this.eyeBones) eye.scale.setScalar(eyeScale)
    }

    const breathRate = moving ? running ? 2.65 : 2.15 : 1.65
    const breathAmount = running ? 0.022 : moving ? 0.017 : 0.012
    const breath = Math.sin(elapsed * breathRate + phaseOffset) * breathAmount
    const idleSway = moving ? 0 : Math.sin(elapsed * 0.58 + phaseOffset)
    this.rotateBone(this.chestBone, breath, idleSway * 0.006, Math.sin(elapsed * 0.72 + phaseOffset) * (moving ? 0.006 : 0.011))
    this.rotateBone(this.neckBone, -breath * 0.4, -idleSway * 0.006, 0)
    this.rotateBone(this.neckSecondaryBone, -breath * 0.22, 0, 0)
    this.rotateBone(this.hipsBone, 0, idleSway * 0.018, idleSway * 0.026)
    this.rotateBone(this.spineBone, -idleSway * 0.008, -idleSway * 0.014, idleSway * 0.011)
    this.rotateBone(this.spineSecondaryBone, breath * 0.35, -idleSway * 0.006, idleSway * 0.004)

    if (moving) {
      const stride = Math.sin(phase)
      const bounce = Math.cos(phase * 2)
      const lean = running ? 0.11 : 0.044
      this.rotateBone(this.hipsBone, 0, stride * (running ? 0.05 : 0.032), bounce * (running ? 0.052 : 0.026))
      this.rotateBone(this.spineBone, lean, -stride * (running ? 0.058 : 0.042), stride * (running ? 0.048 : 0.027))
      this.rotateBone(this.chestBone, bounce * (running ? 0.01 : 0.005), stride * (running ? 0.016 : 0.01), -stride * (running ? 0.02 : 0.012))
      this.rotateBone(this.headBone, -bounce * (running ? 0.026 : 0.013), Math.sin(phase + phaseOffset) * (running ? 0.03 : 0.018), -stride * 0.012)
      for (let index = 0; index < this.upperArms.length; index++) {
        const swing = Math.sin(phase + index * Math.PI) * (running ? 0.105 : 0.065)
        this.rotateBone(this.clavicles[index], swing * 0.24, 0, 0)
        this.rotateBone(this.upperArms[index], swing, 0, (index === 0 ? -0.025 : 0.025) + swing * 0.16)
        this.rotateBone(this.forearms[index], 0.06 + Math.max(0, swing) * 0.34, 0, 0)
        this.rotateBone(this.hands[index], swing * 0.18, 0, 0)
      }
    } else {
      const idleArm = Math.sin(elapsed * 0.72 + phaseOffset)
      for (let index = 0; index < this.upperArms.length; index++) {
        const side = index === 0 ? -1 : 1
        this.rotateBone(this.clavicles[index], idleArm * 0.006, 0, -side * 0.008)
        this.rotateBone(this.upperArms[index], idleArm * 0.018 + side * 0.008, 0, -side * 0.022)
        this.rotateBone(this.forearms[index], 0.035 + side * 0.012 + idleArm * 0.012, 0, 0)
        this.rotateBone(this.hands[index], -idleArm * 0.012, 0, side * 0.012)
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

    const normalizedAction = action.toLowerCase()
    const fingerCurl = normalizedAction === 'wave'
      ? 0.15
      : ['pet', 'throw', 'point', 'dance', 'cheer'].includes(normalizedAction)
        ? 0.09
        : moving ? 0.045 : 0.018
    for (let index = 0; index < this.fingerBones.length; index++) {
      const segment = index % 2
      const side = index < this.fingerBones.length / 2 ? -1 : 1
      this.rotateBone(this.fingerBones[index], 0, side * fingerCurl * (0.45 + segment * 0.35), 0)
    }
    for (let index = 0; index < this.toeBones.length; index++) {
      const toeFlex = moving ? Math.sin(phase + index * 0.75) * (running ? 0.2 : 0.12) : Math.sin(elapsed * 1.8 + index) * 0.018
      this.rotateBone(this.toeBones[index], toeFlex, 0, 0)
    }

    const microProgress = THREE.MathUtils.clamp(options.microProgress ?? 0, 0, 1)
    const microEnvelope = options.microAction ? Math.sin(microProgress * Math.PI) : 0
    if (options.microAction === 'sniff') {
      this.rotateBone(this.spineBone, 0.05 * microEnvelope, 0, 0)
      this.rotateBone(this.neckBone, 0.11 * microEnvelope, 0, 0)
      this.rotateBone(this.headBone, 0.2 * microEnvelope, Math.sin(elapsed * 8.5) * 0.09 * microEnvelope, 0)
    } else if (options.microAction === 'head-tilt') {
      this.rotateBone(this.neckBone, 0.015 * microEnvelope, 0.08 * microEnvelope, 0.08 * microEnvelope)
      this.rotateBone(this.headBone, -0.025 * microEnvelope, 0.2 * microEnvelope, 0.32 * microEnvelope)
    } else if (options.microAction === 'shake') {
      const shake = Math.sin(microProgress * Math.PI * 10) * microEnvelope
      this.rotateBone(this.chestBone, 0, shake * 0.14, shake * 0.035)
      this.rotateBone(this.hipsBone, 0, -shake * 0.08, 0)
      this.rotateBone(this.headBone, 0, -shake * 0.13, shake * 0.04)
    }

    for (let index = 0; index < this.ears.length; index++) {
      const earFlick = options.microAction === 'ear-flick'
        ? Math.sin(microProgress * Math.PI * 12 + index * 0.8) * 0.18 * microEnvelope
        : 0
      const twitch = Math.sin(elapsed * 4.1 + index * 1.7 + phaseOffset) * 0.055 + (options.blink ? 0.035 : 0) + earFlick
      this.rotateBone(this.ears[index], 0, 0, (index === 0 ? 1 : -1) * twitch)
    }
    for (let index = 0; index < this.earTips.length; index++) {
      const delayedTwitch = Math.sin(elapsed * 3.7 + index * 1.9 + phaseOffset - 0.45) * 0.04
      this.rotateBone(this.earTips[index], 0, 0, (index === 0 ? 1 : -1) * delayedTwitch)
    }
    for (let index = 0; index < this.tails.length; index++) {
      const tailSpeed = options.microAction === 'head-tilt' ? 9.5 : moving ? 7.5 : 4.2
      const tailAmount = running ? 0.2 : moving ? 0.15 : options.microAction === 'head-tilt' ? 0.17 : 0.12
      const wag = Math.sin(elapsed * tailSpeed + phase * 0.7 + phaseOffset + index * 0.55) * tailAmount
      this.rotateBone(this.tails[index], 0, wag, 0)
    }
    if (this.jawBone) {
      this.jawBone.scale.y = this.currentName === 'Speak' ? 0.86 + Math.abs(Math.sin(elapsed * 11)) * 0.38 : 1
    }
    this.updateGrounding(dt, moving)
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
  const style = VILLAGER_WARDROBE[hashString(id) % VILLAGER_WARDROBE.length]
  const personalizedShirt = new THREE.Color(shirtColor).lerp(new THREE.Color(style.shirt), 0.58).getStyle()
  const personalizedAccent = new THREE.Color(accentColor).lerp(new THREE.Color(style.accent), 0.5).getStyle()
  cloneTinted(root, {
    PlayerShirt: personalizedShirt,
    PlayerAccent: personalizedAccent,
    PlayerPants: style.pants,
    PlayerShoes: '#4e3525',
    PlayerHair: style.hair,
  })
  root.scale.setScalar(0.96)
  root.userData.baseScale = root.scale.clone()

  // Add storybook shoulder mantle/cloak + medieval leather backpack to match village style
  const chestBone = findBone(root, 'chest') ?? findBone(root, 'spine')
  if (chestBone) {
    const cloakMat = new THREE.MeshStandardMaterial({ color: style.cloak, roughness: 0.88, metalness: 0, side: THREE.DoubleSide })
    const trimMat = new THREE.MeshStandardMaterial({ color: personalizedAccent, roughness: 0.82 })
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.29, 0.24, 18, 1, true), cloakMat)
    mantle.position.set(0, 0.14, 0)
    mantle.castShadow = true
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 8, 20), trimMat)
    collar.rotation.x = Math.PI / 2
    collar.position.set(0, 0.25, 0)
    chestBone.add(mantle, collar)

    void loadVillagerBackpack().then(bp => {
      if (!bp) return
      const pack = bp.clone(true)
      pack.position.set(0, 0.06, -0.19)
      pack.rotation.y = Math.PI
      chestBone.add(pack)
    })
  }

  // Add a cozy woven storybook villager hat for half of the villagers
  if (style.hat) {
    const headBone = findBone(root, 'head')
    if (headBone) {
      const strawMat = new THREE.MeshStandardMaterial({ color: '#dcc189', roughness: 0.9 })
      const ribbonMat = new THREE.MeshStandardMaterial({ color: style.cloak, roughness: 0.82 })
      const hatGroup = new THREE.Group()
      hatGroup.position.set(0, 0.24, -0.01)
      hatGroup.rotation.x = -0.08
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.025, 22), strawMat)
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.165, 0.13, 18), strawMat)
      crown.position.y = 0.065
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.032, 18), ribbonMat)
      ribbon.position.y = 0.025
      brim.castShadow = crown.castShadow = true
      hatGroup.add(brim, crown, ribbon)
      headBone.add(hatGroup)
    }
  }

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
  root.userData.baseScale = root.scale.clone()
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
