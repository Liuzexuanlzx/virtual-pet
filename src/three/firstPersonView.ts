import * as THREE from 'three'
import type { WorldAction } from '../world/worldData'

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
  fingers: THREE.Mesh[]
  thumb: THREE.Mesh
  restX: number
}

function material(color: string, roughness = 0.72, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function createArm(side: -1 | 1, shirtColor: string, skinColor: string) {
  const root = new THREE.Group()
  root.position.set(side * 0.31, -0.32, -0.45)
  root.rotation.set(-0.16, side * 0.06, side * -0.07)

  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.058, 0.19, 5, 10),
    material(shirtColor, 0.82),
  )
  sleeve.rotation.x = Math.PI / 2
  sleeve.position.set(0, -0.01, -0.12)
  sleeve.scale.set(1, 1.08, 0.92)
  sleeve.castShadow = false

  const cuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.012, 7, 18),
    material('#efe3cc', 0.7),
  )
  cuff.rotation.x = Math.PI / 2
  cuff.position.z = -0.23
  cuff.castShadow = false

  const forearm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.037, 0.15, 4, 9),
    material(skinColor, 0.8),
  )
  forearm.rotation.x = Math.PI / 2
  forearm.position.set(side * 0.01, -0.016, -0.34)
  forearm.castShadow = false

  const hand = new THREE.Group()
  hand.position.set(side * 0.015, -0.02, -0.46)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 9), material(skinColor, 0.78))
  palm.scale.set(0.82, 0.72, 1.2)
  palm.castShadow = false
  hand.add(palm)
  const fingers: THREE.Mesh[] = []
  for (let finger = 0; finger < 4; finger++) {
    const tip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.009, 0.045, 3, 6),
      material(skinColor, 0.8),
    )
    tip.rotation.x = Math.PI / 2
    tip.position.set((finger - 1.5) * 0.019, -0.008, -0.052)
    tip.castShadow = false
    hand.add(tip)
    fingers.push(tip)
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.042, 3, 6), material(skinColor, 0.8))
  thumb.rotation.z = side * 0.9
  thumb.rotation.x = 0.55
  thumb.position.set(-side * 0.05, 0.004, -0.02)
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

  constructor(shirtColor: string) {
    this.group.name = 'FirstPersonView'
    this.group.scale.setScalar(0.55)
    this.group.position.set(0, -0.06, -0.1)
    this.group.renderOrder = 50
    this.group.add(this.left.root, this.right.root)
    for (const material of [this.left.sleeve.material, this.right.sleeve.material]) {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.set(shirtColor)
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

  setShirtColor(color: string) {
    for (const arm of [this.left, this.right]) {
      const mat = arm.sleeve.material
      if (mat instanceof THREE.MeshStandardMaterial) mat.color.set(color)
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
      const leftTarget = Math.PI / 2 + leftCurl * (0.65 + index * 0.08) + stride * 0.012
      const rightTarget = Math.PI / 2 + rightCurl * (0.65 + index * 0.08) - stride * 0.012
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
