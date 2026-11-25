import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'

await fs.mkdir('.cache', { recursive: true })
const restBundle = '.cache/rest-export.mjs'
await build({
  entryPoints: ['src/three/rest.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile: restBundle,
})
const { applyRestPose, REST_POSE } = await import(`${pathToFileURL(path.resolve(restBundle)).href}?v=${Date.now()}`)
await MeshoptDecoder.ready
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// Real exported pet geometries, not placeholder boxes: check the whole transition
// at each supported user size, and verify waking restores the original transform.
let samples = 0
for (const species of Object.keys(REST_POSE)) {
  const bytes = await fs.readFile(`public/models/open-mouth/${species}.glb`).catch(() => {
    throw new Error(`Full mouth export is missing for ${species}. Run MOUTH_FULL_EXPORT=1 npm run assets:mouths first.`)
  })
  const gltf=await gltfLoader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  const pose=new T.Group(),model=gltf.scene
  pose.add(model)
  model.rotation.y=species==='Wisp'?Math.PI/2-.27:-.15
  for(const size of [.7,1,1.4]) {
    pose.position.set(0,0,0);pose.rotation.set(0,0,0);pose.scale.setScalar(1)
    model.scale.setScalar(size);pose.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model)
    for(const progress of [0,.1,.25,.5,.75,1,.5,0]) {
      applyRestPose(pose,bounds,species,progress);pose.updateMatrixWorld(true)
      const actual=new T.Box3().setFromObject(model)
      assert(actual.min.y>=-.0001,`${species}: below floor at ${progress}`)
      assert(Number.isFinite(actual.max.y),`${species}: invalid pose`)
      samples++
    }
    assert(Math.abs(pose.rotation.z)<1e-8)
    assert.equal(pose.scale.y,1)
    assert(Math.abs(pose.position.x-.3)<1e-8)
    assert(Math.abs(pose.position.y-Math.max(0,-bounds.min.y))<1e-5)
  }
  console.log(`${species}: lie down / floor clearance / wake passed`)
}
console.log(`${samples} geometry checks passed`)
