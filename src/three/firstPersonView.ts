import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { WorldAction } from '../world/worldData'
import { auditSurfaceMaterials, getSurfaceNormalTexture } from './surfaceDetail'

interface FirstPersonState {
  action: WorldAction
  moving: boolean
  running: boolean
  walkPhase: number
  elapsed: number
  reduced: boolean
}

interface ArmRig {
  root: THREE.Group
  sleeve: THREE.Mesh
  cuff: THREE.Mesh
  forearm: THREE.Mesh
  hand: THREE.Group
  fingers: THREE.Group[]
  thumb: THREE.Mesh
  restX: number
}

function material(color: string, roughness = 0.72, metalness = 0, detail?: 'skin' | 'fabric' | 'leather') {
  const next = new THREE.MeshStandardMaterial({ color, roughness, metalness })
  if (detail) {
    next.normalMap = getSurfaceNormalTexture(detail, detail === 'fabric' ? [3, 3] : [2, 2], detail === 'skin' ? 7 : 11)
    next.normalScale.set(detail === 'skin' ? 0.16 : 0.24, detail === 'skin' ? 0.16 : 0.24)
    next.userData.surfaceDetail = detail
  }
  return next
}

function createArm(side: -1 | 1, _shirtColor: string, skinColor: string) {
  const root = new THREE.Group()
  root.position.set(side * 0.31, -0.32, -0.45)
  root.rotation.set(-0.16, side * 0.06, side * -0.07)

  const shirtMaterial = material('#5e7d5d', 0.86, 0, 'fabric')
  const skinMaterial = material(skinColor, 0.78, 0, 'skin')
  const trimMaterial = material('#7d5437', 0.78, 0.04, 'leather')

  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.06, 0.2, 5, 12),
    shirtMaterial,
  )
  sleeve.rotation.x = Math.PI / 2
  sleeve.position.set(0, -0.01, -0.12)
  sleeve.scale.set(1, 1.08, 0.92)
  sleeve.castShadow = false

  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.05, 0.035, 14, 1, true),
    trimMaterial,
  )
  cuff.rotation.x = Math.PI / 2
  cuff.position.z = -0.235
  cuff.castShadow = false

  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.047, 0.18, 12, 1),
    skinMaterial,
  )
  forearm.rotation.x = Math.PI / 2
  forearm.position.set(side * 0.01, -0.016, -0.345)
  forearm.castShadow = false

  const hand = new THREE.Group()
  hand.position.set(side * 0.015, -0.02, -0.46)
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.065, 4, 12), skinMaterial)
  palm.rotation.x = Math.PI / 2
  palm.scale.set(1.04, 0.78, 0.98)
  palm.castShadow = false
  hand.add(palm)

  const fingers: THREE.Group[] = []
  for (let finger = 0; finger < 4; finger++) {
    const fingerRoot = new THREE.Group()
    fingerRoot.position.set((finger - 1.5) * 0.021, -0.006, -0.045)
    const proximal = new THREE.CapsuleGeometry(0.0085, 0.032, 3, 6)
    proximal.rotateX(Math.PI / 2)
    proximal.translate(0, 0, -0.018)
    const knuckle = new THREE.SphereGeometry(0.0105, 8, 6)
    knuckle.translate(0, 0, -0.036)
    const distal = new THREE.CapsuleGeometry(0.007, 0.028, 3, 6)
    distal.rotateX(Math.PI / 2)
    distal.translate(0, 0, -0.055)
    const merged = mergeGeometries([proximal, knuckle, distal], false)
    proximal.dispose()
    knuckle.dispose()
    distal.dispose()
    if (merged) {
      const fingerMesh = new THREE.Mesh(merged, skinMaterial)
      fingerMesh.castShadow = false
      fingerRoot.add(fingerMesh)
    }
    hand.add(fingerRoot)
    fingers.push(fingerRoot)
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.052, 3, 7), skinMaterial)
  thumb.rotation.z = side * 0.9
  thumb.rotation.x = 0.55
  thumb.position.set(-side * 0.052, 0.004, -0.02)
  thumb.castShadow = false
  hand.add(thumb)

  root.add(sleeve, cuff, forearm, hand)
  return { root, sleeve, cuff, forearm, hand, fingers, thumb, restX: root.rotation.x } satisfies ArmRig
}

/**
 * Lightweight first-person body. It is intentionally detached from the
 * networked avatar so remote players still see the skinned player mesh.
 */
export class FirstPersonView {
  readonly group = new THREE.Group()
  private left = createArm(-1, '#72558d', '#e7b38e')
  private right = createArm(1, '#72558d', '#e7b38e')
  private pouch: THREE.Mesh

  constructor(_shirtColor: string) {
    this.group.name = 'FirstPersonView'
    this.group.scale.setScalar(0.55)
    this.group.position.set(0, -0.06, -0.1)
    this.group.renderOrder = 50
    this.group.add(this.left.root, this.right.root)
    for (const material of [this.left.sleeve.material, this.right.sleeve.material]) {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.set('#5e7d5d')
        material.emissive.set('#000000')
      }
    }

    const pouch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.054, 0.07, 12),
      material('#b88a5c', 0.78),
    )
    pouch.position.set(0.35, -0.43, -0.42)
    pouch.rotation.z = -0.32
    pouch.castShadow = false
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.009, 6, 18), material('#7b624b', 0.72))
    strap.rotation.y = Math.PI / 2
    strap.position.set(0.35, -0.4, -0.42)
    this.group.add(pouch, strap)
    this.pouch = pouch
  }

  setShirtColor(_color: string) {
    for (const arm of [this.left, this.right]) {
      const mat = arm.sleeve.material
      if (mat instanceof THREE.MeshStandardMaterial) mat.color.set('#5e7d5d')
    }
  }

  debugState() {
    let handMeshes = 0
    this.group.traverse(object => { if ((object as THREE.Mesh).isMesh) handMeshes += 1 })
    return {
      fingerGroups: this.left.fingers.length + this.right.fingers.length,
      handMeshes,
      surfaceDetail: auditSurfaceMaterials(this.group),
    }
  }

  update(dt: number, state: FirstPersonState) {
    const speed = state.reduced ? 0.15 : state.running ? 1.8 : state.moving ? 1.1 : 0.32
    const phase = state.walkPhase
    const step = Math.sin(phase) * speed
    const sway = Math.cos(phase * 0.5) * speed * 0.35
    const breath = Math.sin(state.elapsed * 1.35) * 0.004
    const action = state.action
    const alpha = 1 - Math.pow(0.0005, dt)

    const target = {
      leftX: -0.18 + step * 0.08,
      leftY: -0.08,
      leftZ: -0.08 + sway * 0.04,
      rightX: -0.18 - step * 0.08,
      rightY: -0.08,
      rightZ: -0.08 - sway * 0.04,
    }

    if (action === 'dance' || action === 'cheer' || action === 'play') {
      target.leftX = -0.22 + Math.sin(state.elapsed * 7) * 0.08
      target.rightX = -0.22 - Math.sin(state.elapsed * 7) * 0.08
      target.leftY = 0.1 + Math.cos(state.elapsed * 6) * 0.05
      target.rightY = 0.1 - Math.cos(state.elapsed * 6) * 0.05
    } else if (action === 'wave') {
      target.rightX = -1.4
      target.rightY = 0.18
      target.rightZ = -0.28
    } else if (action === 'pet' || action === 'trick') {
      target.rightX = -0.92
      target.rightY = -0.16
      target.rightZ = -0.22
    } else if (action === 'point') {
      target.rightX = -1.05
      target.rightY = 0.03
      target.rightZ = -0.4
    } else if (action === 'throw') {
      target.rightX = -0.95 + Math.sin(state.elapsed * 8) * 0.3
      target.rightY = 0.04
      target.rightZ = -0.36
    } else if (action === 'jump') {
      target.leftX = -0.04
      target.rightX = -0.04
      target.leftY = 0.055
      target.rightY = 0.055
      target.leftZ = -0.18
      target.rightZ = -0.18
    }

    this.left.root.rotation.x = THREE.MathUtils.lerp(this.left.root.rotation.x, target.leftX, alpha)
    this.left.root.rotation.y = THREE.MathUtils.lerp(this.left.root.rotation.y, -0.08, alpha)
    this.left.root.rotation.z = THREE.MathUtils.lerp(this.left.root.rotation.z, target.leftZ, alpha)
    this.left.root.position.y = -0.32 + target.leftY + breath
    this.left.root.position.x = -0.31 + (state.action === 'dance' ? Math.sin(state.elapsed * 5) * 0.04 : 0)

    this.right.root.rotation.x = THREE.MathUtils.lerp(this.right.root.rotation.x, target.rightX, alpha)
    this.right.root.rotation.y = THREE.MathUtils.lerp(this.right.root.rotation.y, 0.08, alpha)
    this.right.root.rotation.z = THREE.MathUtils.lerp(this.right.root.rotation.z, -target.rightZ, alpha)
    this.right.root.position.y = -0.32 + target.rightY + breath
    this.right.root.position.x = 0.31 + (state.action === 'dance' ? Math.sin(state.elapsed * 5 + Math.PI) * 0.04 : 0)

    const stride = state.moving ? Math.sin(phase) : 0
    const idleFlex = Math.sin(state.elapsed * 0.74) * 0.018
    const leftCurl = state.action === 'pet' || state.action === 'trick' ? 0.08 : 0.025
    const rightCurl = state.action === 'wave' ? 0.03 : state.action === 'pet' || state.action === 'trick' ? 0.2 : 0.03
    this.left.forearm.rotation.x = THREE.MathUtils.lerp(this.left.forearm.rotation.x, Math.PI / 2 + idleFlex - stride * 0.045, alpha)
    this.right.forearm.rotation.x = THREE.MathUtils.lerp(this.right.forearm.rotation.x, Math.PI / 2 - idleFlex + stride * 0.045, alpha)
    this.left.hand.rotation.x = THREE.MathUtils.lerp(this.left.hand.rotation.x, stride * 0.12 + idleFlex, alpha)
    this.right.hand.rotation.x = THREE.MathUtils.lerp(this.right.hand.rotation.x, -stride * 0.12 - idleFlex, alpha)
    this.left.hand.rotation.z = THREE.MathUtils.lerp(this.left.hand.rotation.z, -0.025 + idleFlex * 0.5, alpha)
    this.right.hand.rotation.z = THREE.MathUtils.lerp(this.right.hand.rotation.z, 0.035 - idleFlex * 0.5, alpha)
    for (let index = 0; index < this.left.fingers.length; index++) {
      const leftTarget = leftCurl * (0.65 + index * 0.08) + stride * 0.012
      const rightTarget = rightCurl * (0.65 + index * 0.08) - stride * 0.012
      this.left.fingers[index].rotation.x = THREE.MathUtils.lerp(this.left.fingers[index].rotation.x, leftTarget, alpha)
      this.right.fingers[index].rotation.x = THREE.MathUtils.lerp(this.right.fingers[index].rotation.x, rightTarget, alpha)
    }
    this.left.thumb.rotation.x = THREE.MathUtils.lerp(this.left.thumb.rotation.x, 0.55 + leftCurl * 0.8, alpha)
    this.right.thumb.rotation.x = THREE.MathUtils.lerp(this.right.thumb.rotation.x, 0.55 + rightCurl * 0.8, alpha)

    this.group.position.set(
      Math.cos(phase * 0.5) * (state.moving ? 0.012 : 0.004),
      Math.sin(phase * 0.25) * (state.moving ? 0.009 : 0.002),
      -0.1 + Math.sin(state.elapsed * 1.1) * (state.moving ? 0.002 : 0.001),
    )
    this.pouch.position.y = -0.5 + Math.sin(state.elapsed * 1.8) * 0.004
    this.pouch.rotation.z = -0.32 + stride * 0.025
  }
}
