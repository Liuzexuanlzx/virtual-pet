import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Rig } from './pet'

/** Full GLB variants are also usable independently in a 3D editor.
 * Reuse their mouth meshes on the live rig to retain all custom dyes/accessories.
 */
export function prepareMouth(rig: Rig) {
  if (!rig.species) return
  new GLTFLoader().load(`/models/open-mouth/${rig.species}.mouth.glb`, gltf => {
    if (rig.root.userData.disposed) {
      gltf.scene.traverse(o => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach(m => m.dispose())
      })
      return
    }
    const mouth = gltf.scene.getObjectByName('FeedingMouth')
    if (!mouth) return
    gltf.scene.updateMatrixWorld(true)
    const position = mouth.getWorldPosition(new THREE.Vector3())
    const rotation = mouth.getWorldQuaternion(new THREE.Quaternion())
    mouth.removeFromParent()
    mouth.position.copy(position)
    mouth.quaternion.copy(rotation)
    mouth.visible = false
    rig.root.add(mouth)
    rig.feedingMouth = mouth
    // The unused full body shares no resources with the live rig.
    gltf.scene.traverse(o => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.dispose()
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach(m => m.dispose())
    })
  }, undefined, error => console.warn('Open-mouth model failed to load', error))
}

export function setMouthOpening(rig: Rig, opening: number) {
  if (!rig.feedingMouth) return
  rig.feedingMouth.visible = opening > 0
  rig.feedingMouth.scale.y = Math.max(0.12, opening)
  rig.closedMouth?.forEach(o => { o.visible = opening === 0 })
}
