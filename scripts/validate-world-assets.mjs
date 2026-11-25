import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const characters = path.join(root, 'public/models/world/characters')
const pets = path.join(root, 'public/models/world/pets')
const source = path.join(root, 'public/models/world/source')

const playerClips = ['Idle', 'Walk', 'Run', 'Wave', 'Pet', 'Play', 'Sit', 'Sleep', 'Speak', 'PhotoPose', 'Dance', 'Cheer', 'Point', 'Throw']
const petClips = ['Idle', 'Walk', 'Run', 'Sit', 'Sleep', 'Greet', 'Play', 'Pet', 'Speak', 'Dance', 'Beg', 'Spin']
const playerFiles = ['player_a', 'player_b', 'player_c']
const petFiles = ['pet_fox', 'pet_rabbit', 'pet_bear', 'pet_cat']

async function readGlb(file) {
  const bytes = await readFile(file)
  if (bytes.toString('utf8', 0, 4) !== 'glTF') throw new Error(`${file} is not a GLB`)
  const version = bytes.readUInt32LE(4)
  const jsonLength = bytes.readUInt32LE(12)
  const jsonType = bytes.readUInt32LE(16)
  if (jsonType !== 0x4E4F534A) throw new Error(`${file} has no JSON chunk`)
  return { version, json: JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)), bytes: bytes.length }
}

async function validateAsset(base, directory, requiredClips) {
  const glb = path.join(directory, base + '.glb')
  const blend = path.join(source, base + '.blend')
  await stat(glb)
  await stat(blend)
  const { version, json, bytes } = await readGlb(glb)
  const animations = (json.animations || []).map(animation => animation.name)
  const skins = json.skins || []
  const materials = (json.materials || []).map(material => material.name)
  let triangles = 0
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      const mode = primitive.mode ?? 4
      const accessorIndex = primitive.indices ?? primitive.attributes?.POSITION
      const count = accessorIndex !== undefined ? json.accessors?.[accessorIndex]?.count ?? 0 : 0
      triangles += mode === 4 ? Math.floor(count / 3) : 0
    }
  }
  if (version !== 2) throw new Error(`${base}: expected glTF 2, got ${version}`)
  const triangleBudget = base.startsWith('player_') ? 35000 : 25000
  if (triangles > triangleBudget) throw new Error(`${base}: ${triangles} triangles exceeds budget ${triangleBudget}`)
  if (!skins.length) throw new Error(`${base}: missing skin`)
  const missing = requiredClips.filter(clip => !animations.includes(clip))
  if (missing.length) throw new Error(`${base}: missing clips ${missing.join(', ')}`)
  if (!materials.length) throw new Error(`${base}: missing materials`)
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      if (!primitive.attributes?.JOINTS_0 || !primitive.attributes?.WEIGHTS_0) {
        throw new Error(`${base}: primitive missing skinning attributes`)
      }
    }
  }
  return {
    asset: base,
    kilobytes: Math.round(bytes / 1024),
    skins: skins.length,
    bones: skins[0]?.joints?.length ?? 0,
    clips: animations.length,
    materials: materials.length,
    triangles,
    sourceBlend: path.relative(root, blend),
  }
}

const results = []
for (const base of playerFiles) results.push(await validateAsset(base, characters, playerClips))
for (const base of petFiles) results.push(await validateAsset(base, pets, petClips))

console.table(results)
console.log(`Validated ${results.length} Blender-authored world assets.`)
