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

  headWorldPosition(target = new THREE.Vector3()) {
    return this.headBone ? this.headBone.getWorldPosition(target) : this.root.getWorldPosition(target)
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
