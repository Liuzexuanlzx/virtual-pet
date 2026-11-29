import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Batch fixed sibling meshes with individually owned geometry, in the parent's local space. */
export function mergeStaticChildren(root: THREE.Group) {
  const batches = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>()
  for (const child of root.children) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue
    const key = [child.material.uuid, child.castShadow, child.receiveShadow, !!child.geometry.index].join('/')
    const batch = batches.get(key)
    if (batch) batch.push(child)
    else batches.set(key, [child])
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue
    const geometries = meshes.map(mesh => {
      mesh.updateMatrix()
      return mesh.geometry.clone().applyMatrix4(mesh.matrix)
    })
    const merged = mergeGeometries(geometries)
    for (const geometry of geometries) geometry.dispose()
    if (!merged) continue
    const first = meshes[0]
    const batch = new THREE.Mesh(merged, first.material)
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    for (const mesh of meshes) {
      root.remove(mesh)
      mesh.geometry.dispose()
    }
    root.add(batch)
  }
}
