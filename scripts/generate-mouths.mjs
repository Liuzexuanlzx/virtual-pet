import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { MeshoptDecoder } from 'meshoptimizer'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(v => { this.result = v; this.onloadend?.() }) }
  readAsDataURL(blob) { blob.arrayBuffer().then(v => { this.result = `data:${blob.type};base64,${Buffer.from(v).toString('base64')}`; this.onloadend?.() }) }
}
await fs.mkdir('.cache', { recursive: true })
const petBundle = '.cache/pet-export.mjs'
await build({
  entryPoints: ['src/three/pet.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile: petBundle,
})
const { buildPetRig, GLB_SPECIES } = await import(`${pathToFileURL(path.resolve(petBundle)).href}?v=${Date.now()}`)
await MeshoptDecoder.ready
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

const colors = {
  Fox: '#ebab63', Bear: '#b08872', Rabbit: '#e6e2dc', Chubby: '#f5f2ec', Calico: '#ffffff',
  Boo: '#eceae6', Wisp: '#d2e7ce', Bunny: '#fdf1da', Axolotl: '#ff9ed4', Bitsy: '#e8e4de',
  MochiOrange: '#ffffff', MochiCalico: '#ffffff', MochiCocoa: '#ffffff',
  MochiCheeseMouse: '#ffffff', MochiSilverMouse: '#ffffff', MochiBerryMouse: '#ffffff',
  MochiSamoyed: '#ffffff', MochiCorgi: '#ffffff', MochiCocoaPup: '#ffffff',
  MochiLopBunny: '#ffffff', MochiSnowBunny: '#ffffff', MochiCreamBunny: '#ffffff',
}
// In normalized model coordinates; each face has its own proportions and direction.
const faces = {
  Fox: [0.80, 0.09, 0.085, 0], Bear: [0.80, 0.085, 0.08, 0], Rabbit: [0.79, 0.065, 0.075, 0],
  Chubby: [0.65, 0.10, 0.075, 0], Calico: [0.63, 0.14, 0.085, 0],
  Boo: [0.65, 0.09, 0.13, 0], Wisp: [0.60, 0.075, 0.085, -Math.PI / 2],
  Bunny: [0.85, 0.065, 0.075, 0], Axolotl: [0.38, 0.12, 0.07, 0], Bitsy: [0.14, 0.065, 0.045, 0],
  MochiOrange: [0.22, 0.065, 0.065, 0], MochiCalico: [0.22, 0.065, 0.065, 0], MochiCocoa: [0.22, 0.065, 0.065, 0],
  MochiCheeseMouse: [0.22, 0.065, 0.065, 0], MochiSilverMouse: [0.22, 0.065, 0.065, 0], MochiBerryMouse: [0.22, 0.065, 0.065, 0],
  MochiSamoyed: [0.22, 0.065, 0.065, 0], MochiCorgi: [0.22, 0.065, 0.065, 0], MochiCocoaPup: [0.22, 0.065, 0.065, 0],
  MochiLopBunny: [0.22, 0.065, 0.065, 0], MochiSnowBunny: [0.22, 0.065, 0.065, 0], MochiCreamBunny: [0.22, 0.065, 0.065, 0],
}
await fs.mkdir('public/models/open-mouth', { recursive: true })
for (const [species, color] of Object.entries(colors)) {
  const spec = GLB_SPECIES[species]
  const root = new T.Group()
  if (spec) {
    const bytes = await fs.readFile('public/models/' + spec.file)
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    const scene = spec.file.endsWith('.fbx') ? new FBXLoader().parse(ab, '') : (await gltfLoader.parseAsync(ab, '')).scene
    const holder = new T.Group()
    holder.rotation.set(spec.rotX ?? 0, spec.rotY ?? 0, spec.rotZ ?? 0)
    holder.add(scene)
    holder.updateMatrixWorld(true)
    const bb = new T.Box3().setFromObject(holder), size = bb.getSize(new T.Vector3()), center = bb.getCenter(new T.Vector3())
    const scale = Math.min(spec.height / size.y, 1.65 / size.x)
    holder.scale.setScalar(scale)
    holder.position.set(-center.x * scale, -bb.min.y * scale, -center.z * scale)
    root.add(holder)
  } else {
    const rig = buildPetRig({ name: species, species, color, accessory: 'None', accessoryPos: {x: 0, y: 0.85}, size: 1, pronouns: 'they / them', traits: [50,50,50,50] })
    rig.root.rotation.y = 0
    rig.closedMouth?.forEach(o => { o.visible = false })
    root.add(rig.root)
  }
  root.updateMatrixWorld(true)
  const [faceY, rx, ry, angle] = faces[species]
  const direction = new T.Vector3(Math.sin(angle), 0, Math.cos(angle))
  const ray = new T.Raycaster(direction.clone().multiplyScalar(4).add(new T.Vector3(species === 'Calico' ? 0.22 : 0, faceY, 0)), direction.clone().negate())
  const hits = ray.intersectObject(root, true)
  const point = hits[0]?.point ?? new T.Vector3(0, faceY, 0.5)
  const mouth = new T.Group()
  mouth.name = 'FeedingMouth'
  mouth.position.copy(point).addScaledVector(direction, 0.012)
  mouth.rotation.y = angle
  const cavity = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshStandardMaterial({color: '#321721', roughness: 0.85}))
  cavity.name = 'MouthCavity'
  cavity.scale.set(rx, ry, 0.024)
  mouth.add(cavity)
  const tongue = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshStandardMaterial({color: '#ed8595', roughness: 0.7}))
  tongue.name = 'Tongue'
  tongue.position.set(0, -ry * 0.42, 0.022)
  tongue.scale.set(rx * 0.64, ry * 0.34, 0.009)
  mouth.add(tongue)
  root.add(mouth)
  root.name = `${species}_OpenMouth`
  root.userData.description = 'Stylized open-mouth variant with separate cavity and tongue meshes; source model credits remain applicable.'
  if (process.env.MOUTH_FULL_EXPORT === '1') {
    const result = await new GLTFExporter().parseAsync(root, {binary: true})
    await fs.writeFile(`public/models/open-mouth/${species}.glb`, Buffer.from(result))
  }
  const mouthScene = new T.Group()
  mouthScene.add(mouth.clone(true))
  const mouthOnly = await new GLTFExporter().parseAsync(mouthScene, {binary: true})
  await fs.writeFile(`public/models/open-mouth/${species}.mouth.glb`, Buffer.from(mouthOnly))
  console.log(species, 'mouth', mouth.position.toArray().map(n=>n.toFixed(3)).join(','), 'bytes', mouthOnly.byteLength)
}
