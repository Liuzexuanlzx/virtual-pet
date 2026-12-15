import * as THREE from 'three'
import type { Species } from '../types/pet'

// Sleeping pets stay upright in place, close their eyes, and softly settle down without looking squished flat.
export const REST_POSE: Record<Species, { roll: number; flatten: number }> = {
  Fox: { roll: 0, flatten: .88 }, Bear: { roll: 0, flatten: .88 },
  Rabbit: { roll: 0, flatten: .88 }, Chubby: { roll: 0, flatten: .88 },
  Calico: { roll: 0, flatten: .88 }, Boo: { roll: 0, flatten: .88 },
  Wisp: { roll: 0, flatten: .88 }, Bunny: { roll: 0, flatten: .88 },
  Axolotl: { roll: 0, flatten: .88 }, Bitsy: { roll: 0, flatten: .86 },
  Fish: { roll: 0, flatten: .92 },
  MochiOrange: { roll: 0, flatten: .90 }, MochiCalico: { roll: 0, flatten: .90 }, MochiCocoa: { roll: 0, flatten: .90 },
  MochiCheeseMouse: { roll: 0, flatten: .90 }, MochiSilverMouse: { roll: 0, flatten: .90 }, MochiBerryMouse: { roll: 0, flatten: .90 },
  MochiSamoyed: { roll: 0, flatten: .90 }, MochiCorgi: { roll: 0, flatten: .90 }, MochiCocoaPup: { roll: 0, flatten: .90 },
  MochiLopBunny: { roll: 0, flatten: .90 }, MochiSnowBunny: { roll: 0, flatten: .90 }, MochiCreamBunny: { roll: 0, flatten: .90 },
}

/** Settle gently vertically in place without squishing flat, keeping the lowest point flush with the surface. */
export function applyRestPose(group: THREE.Group, bounds: THREE.Box3, species: Species, progress: number) {
  const pose = REST_POSE[species]
  const squishY = 1 + (pose.flatten - 1) * progress
  const widen = 1 + (1 - pose.flatten) * 0.24 * progress
  group.rotation.z = pose.roll * progress
  group.scale.set(widen, squishY, widen)
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(), group.quaternion, group.scale)
  const lying = bounds.clone().applyMatrix4(matrix)
  group.position.set(.3, Math.max(0, -lying.min.y), .45)
}
