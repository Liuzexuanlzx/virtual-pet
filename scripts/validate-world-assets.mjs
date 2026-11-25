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
  const binHeader = 20 + jsonLength
  const binLength = bytes.readUInt32LE(binHeader)
  const binType = bytes.readUInt32LE(binHeader + 4)
  if (binType !== 0x004E4942) throw new Error(`${file} has no BIN chunk`)
  const binOffset = binHeader + 8
  if (binOffset + binLength > bytes.length) throw new Error(`${file} has a truncated BIN chunk`)
  return {
    version,
    json: JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)),
    bin: bytes.subarray(binOffset, binOffset + binLength),
    bytes: bytes.length,
  }
}

const componentInfo = {
  5120: { bytes: 1, read: (buffer, offset) => buffer.readInt8(offset) },
  5121: { bytes: 1, read: (buffer, offset) => buffer.readUInt8(offset) },
  5122: { bytes: 2, read: (buffer, offset) => buffer.readInt16LE(offset) },
  5123: { bytes: 2, read: (buffer, offset) => buffer.readUInt16LE(offset) },
  5125: { bytes: 4, read: (buffer, offset) => buffer.readUInt32LE(offset) },
  5126: { bytes: 4, read: (buffer, offset) => buffer.readFloatLE(offset) },
}

function readAccessor(json, bin, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex]
  if (!accessor) throw new Error(`Missing accessor ${accessorIndex}`)
  if (accessor.sparse) throw new Error(`Sparse accessor ${accessorIndex} is not supported by this validator`)
  const view = json.bufferViews?.[accessor.bufferView]
  if (!view) throw new Error(`Accessor ${accessorIndex} has no buffer view`)
  const info = componentInfo[accessor.componentType]
  if (!info) throw new Error(`Unsupported component type ${accessor.componentType}`)
  const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[accessor.type]
  if (!componentCount) throw new Error(`Unsupported accessor type ${accessor.type}`)
  const elementBytes = info.bytes * componentCount
  const stride = view.byteStride || elementBytes
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0)
  const values = []
  for (let index = 0; index < accessor.count; index++) {
    const elementOffset = start + index * stride
    for (let component = 0; component < componentCount; component++) {
      let value = info.read(bin, elementOffset + component * info.bytes)
      if (accessor.normalized) {
        if (accessor.componentType === 5121) value /= 255
        else if (accessor.componentType === 5123) value /= 65535
        else if (accessor.componentType === 5120) value = Math.max(value / 127, -1)
        else if (accessor.componentType === 5122) value = Math.max(value / 32767, -1)
      }
      values.push(value)
    }
  }
  return { accessor, values, componentCount }
}

async function validateAsset(base, directory, requiredClips) {
  const glb = path.join(directory, base + '.glb')
  const blend = path.join(source, base + '.blend')
  await stat(glb)
  await stat(blend)
  const { version, json, bin, bytes } = await readGlb(glb)
  const animations = (json.animations || []).map(animation => animation.name)
  const skins = json.skins || []
  const materials = (json.materials || []).map(material => material.name)
  const jointCount = skins[0]?.joints?.length ?? 0
  let weightedVertices = 0
  let minWeightSum = Number.POSITIVE_INFINITY
  let maxWeightSum = 0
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
      const positions = readAccessor(json, bin, primitive.attributes.POSITION)
      const joints = readAccessor(json, bin, primitive.attributes.JOINTS_0)
      const weights = readAccessor(json, bin, primitive.attributes.WEIGHTS_0)
      if (joints.accessor.count !== positions.accessor.count || weights.accessor.count !== positions.accessor.count) {
        throw new Error(`${base}: skinning accessor count mismatch`)
      }
      for (let vertex = 0; vertex < positions.accessor.count; vertex++) {
        const weightOffset = vertex * 4
        const jointOffset = vertex * 4
        const sum = weights.values[weightOffset] + weights.values[weightOffset + 1] + weights.values[weightOffset + 2] + weights.values[weightOffset + 3]
        const influences = [0, 1, 2, 3].filter(index => weights.values[weightOffset + index] > 0.0001).length
        if (influences < 1 || influences > 4) throw new Error(`${base}: invalid active influence count ${influences}`)
        if (Math.abs(sum - 1) > 0.02) throw new Error(`${base}: vertex weight sum ${sum} is not normalized`)
        for (let index = 0; index < 4; index++) {
          const joint = joints.values[jointOffset + index]
          if (!Number.isInteger(joint) || joint < 0 || joint >= jointCount) {
            throw new Error(`${base}: invalid joint index ${joint}`)
          }
        }
        weightedVertices++
        minWeightSum = Math.min(minWeightSum, sum)
        maxWeightSum = Math.max(maxWeightSum, sum)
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
    weightedVertices,
    weightSum: `${minWeightSum.toFixed(4)}-${maxWeightSum.toFixed(4)}`,
    sourceBlend: path.relative(root, blend),
  }
}

const results = []
for (const base of playerFiles) results.push(await validateAsset(base, characters, playerClips))
for (const base of petFiles) results.push(await validateAsset(base, pets, petClips))

console.table(results)
console.log(`Validated ${results.length} Blender-authored world assets.`)
