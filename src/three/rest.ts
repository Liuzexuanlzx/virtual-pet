import * as THREE from 'three'
import type { Species } from '../types/pet'

// Upright pets settle onto their side; the low spider and axolotl curl down gently.
export const REST_POSE: Record<Species, { roll: number; flatten: number }> = {
  Fox: { roll: -1.48, flatten: .94 }, Bear: { roll: -1.42, flatten: .94 },
  Rabbit: { roll: -1.50, flatten: .94 }, Chubby: { roll: -1.36, flatten: .94 },
  Calico: { roll: -1.40, flatten: .94 }, Boo: { roll: -1.50, flatten: .85 },
  Wisp: { roll: -1.45, flatten: .9 }, Bunny: { roll: -1.50, flatten: .94 },
  Axolotl: { roll: -.65, flatten: .82 }, Bitsy: { roll: -.24, flatten: .70 },
}

/** Transform the cached upright bounds too, keeping the lowest point on the floor. */
export function applyRestPose(group: THREE.Group, bounds: THREE.Box3, species: Species, progress: number) {
  const pose = REST_POSE[species]
  group.rotation.z = pose.roll * progress
  group.scale.y = 1 + (pose.flatten - 1) * progress
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(), group.quaternion, group.scale)
  const lying = bounds.clone().applyMatrix4(matrix)
  group.position.set(.3 - lying.getCenter(new THREE.Vector3()).x * progress, Math.max(0, -lying.min.y) + .01 * progress, .45)
}
