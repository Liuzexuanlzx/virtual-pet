import * as THREE from 'three'
import type { Species } from '../types/pet'

// Sleeping pets stay upright in place, close their eyes, and softly squish down vertically like a cozy loaf.
export const REST_POSE: Record<Species, { roll: number; flatten: number }> = {
  Fox: { roll: 0, flatten: .80 }, Bear: { roll: 0, flatten: .80 },
  Rabbit: { roll: 0, flatten: .80 }, Chubby: { roll: 0, flatten: .78 },
  Calico: { roll: 0, flatten: .80 }, Boo: { roll: 0, flatten: .78 },
  Wisp: { roll: 0, flatten: .80 }, Bunny: { roll: 0, flatten: .80 },
  Axolotl: { roll: 0, flatten: .78 }, Bitsy: { roll: 0, flatten: .74 },
  Fish: { roll: 0, flatten: .9 },
  MochiOrange: { roll: 0, flatten: .78 }, MochiCalico: { roll: 0, flatten: .78 }, MochiCocoa: { roll: 0, flatten: .78 },
  MochiCheeseMouse: { roll: 0, flatten: .78 }, MochiSilverMouse: { roll: 0, flatten: .78 }, MochiBerryMouse: { roll: 0, flatten: .78 },
  MochiSamoyed: { roll: 0, flatten: .78 }, MochiCorgi: { roll: 0, flatten: .78 }, MochiCocoaPup: { roll: 0, flatten: .78 },
  MochiLopBunny: { roll: 0, flatten: .78 }, MochiSnowBunny: { roll: 0, flatten: .78 }, MochiCreamBunny: { roll: 0, flatten: .78 },
}

/** Squish vertically in place without tipping or sliding, keeping the lowest point flush with the floor. */
export function applyRestPose(group: THREE.Group, bounds: THREE.Box3, species: Species, progress: number) {
  const pose = REST_POSE[species]
  const squishY = 1 + (pose.flatten - 1) * progress
  const widen = 1 + (1 - pose.flatten) * 0.32 * progress
  group.rotation.z = pose.roll * progress
  group.scale.set(widen, squishY, widen)
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(), group.quaternion, group.scale)
  const lying = bounds.clone().applyMatrix4(matrix)
  group.position.set(.3, Math.max(0, -lying.min.y), .45)
}
