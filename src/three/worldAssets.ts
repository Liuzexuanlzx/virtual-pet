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

function findBone(root: THREE.Object3D, name: string) {
  const object = root.getObjectByName(name)
  return object && object.type === 'Bone' ? object as THREE.Bone : null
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
  private look = new THREE.Quaternion()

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

  update(dt: number, options: { lookYaw?: number; lookPitch?: number; blink?: boolean } = {}) {
    this.mixer.update(dt)
    if (this.currentName !== 'Sleep') {
      const yaw = THREE.MathUtils.clamp(options.lookYaw ?? 0, -0.6, 0.6)
      const pitch = THREE.MathUtils.clamp(options.lookPitch ?? 0, -0.2, 0.2)
      this.look.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
      if (this.headBone) this.headBone.quaternion.multiply(this.look)
      const eyeScale = options.blink ? 0.16 : 1
      for (const eye of this.eyeBones) eye.scale.setScalar(eyeScale)
    }
    if (this.jawBone) {
      this.jawBone.scale.y = THREE.MathUtils.clamp(this.jawBone.scale.y, 0.7, 1.5)
    }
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
  return new AnimatedWorldRig(root, gltf.animations)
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
  return new AnimatedWorldRig(root, gltf.animations)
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
