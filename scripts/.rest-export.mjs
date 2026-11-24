// src/three/rest.ts
import * as THREE from "three";
var REST_POSE = {
  Fox: { roll: -1.48, flatten: 0.94 },
  Bear: { roll: -1.42, flatten: 0.94 },
  Rabbit: { roll: -1.5, flatten: 0.94 },
  Chubby: { roll: -1.36, flatten: 0.94 },
  Calico: { roll: -1.4, flatten: 0.94 },
  Boo: { roll: -1.5, flatten: 0.85 },
  Wisp: { roll: -1.45, flatten: 0.9 },
  Bunny: { roll: -1.5, flatten: 0.94 },
  Axolotl: { roll: -0.65, flatten: 0.82 },
  Bitsy: { roll: -0.24, flatten: 0.7 }
};
function applyRestPose(group, bounds, species, progress) {
  const pose = REST_POSE[species];
  group.rotation.z = pose.roll * progress;
  group.scale.y = 1 + (pose.flatten - 1) * progress;
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(), group.quaternion, group.scale);
  const lying = bounds.clone().applyMatrix4(matrix);
  group.position.set(0.3 - lying.getCenter(new THREE.Vector3()).x * progress, Math.max(0, -lying.min.y) + 0.01 * progress, 0.45);
}
export {
  REST_POSE,
  applyRestPose
};
