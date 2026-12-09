import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { MeshoptDecoder } from 'meshoptimizer'

const root = process.cwd()
const characters = path.join(root, 'public/models/world/characters')
const pets = path.join(root, 'public/models/world/pets')
const source = path.join(root, 'assets/blender-source')

const playerClips = ['Idle', 'Walk', 'Run', 'Wave', 'Pet', 'Play', 'Sit', 'Sleep', 'Speak', 'PhotoPose', 'Dance', 'Cheer', 'Point', 'Throw']
const petClips = ['Idle', 'Walk', 'Run', 'Sit', 'Sleep', 'Greet', 'Play', 'Pet', 'Speak', 'Dance', 'Beg', 'Spin']
const playerFiles = ['player_a', 'player_b', 'player_c']
const petFiles = ['pet_fox', 'pet_rabbit', 'pet_bear', 'pet_cat']
await MeshoptDecoder.ready

async function decodeBufferViews(json, bin) {
  const views = []
  for (const [index, view] of (json.bufferViews || []).entries()) {
    const extension = view.extensions?.EXT_meshopt_compression
    if (!extension) {
      if ((view.buffer ?? 0) !== 0) throw new Error(`Buffer view ${index} references unsupported external buffer ${view.buffer}`)
      views.push(bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength))
      continue
    }
    if (extension.buffer !== 0) throw new Error(`Compressed buffer view ${index} references unsupported buffer ${extension.buffer}`)
    const compressed = bin.subarray(extension.byteOffset, extension.byteOffset + extension.byteLength)
    const decoded = new Uint8Array(view.byteLength)
    await MeshoptDecoder.decodeGltfBuffer(decoded, extension.count, extension.byteStride, compressed, extension.mode, extension.filter)
    views.push(Buffer.from(decoded))
  }
  return views
}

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
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  const bin = bytes.subarray(binOffset, binOffset + binLength)
  return {
    version,
    json,
    bin,
    views: await decodeBufferViews(json, bin),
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

function readAccessor(json, views, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex]
  if (!accessor) throw new Error(`Missing accessor ${accessorIndex}`)
  if (accessor.sparse) throw new Error(`Sparse accessor ${accessorIndex} is not supported by this validator`)
  const view = json.bufferViews?.[accessor.bufferView]
  if (!view) throw new Error(`Accessor ${accessorIndex} has no buffer view`)
  const viewData = views[accessor.bufferView]
  if (!viewData) throw new Error(`Accessor ${accessorIndex} has no decoded buffer view`)
  const info = componentInfo[accessor.componentType]
  if (!info) throw new Error(`Unsupported component type ${accessor.componentType}`)
  const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[accessor.type]
  if (!componentCount) throw new Error(`Unsupported accessor type ${accessor.type}`)
  const elementBytes = info.bytes * componentCount
  const stride = view.byteStride || elementBytes
  const start = accessor.byteOffset || 0
  const values = []
  for (let index = 0; index < accessor.count; index++) {
    const elementOffset = start + index * stride
    for (let component = 0; component < componentCount; component++) {
      let value = info.read(viewData, elementOffset + component * info.bytes)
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

async function validateAsset(base, directory, requiredClips, requiredBones, minimumJointCount) {
  const glb = path.join(directory, base + '.glb')
  const blend = path.join(source, base + '.blend')
  await stat(glb)
  await stat(blend)
  const { version, json, views, bytes } = await readGlb(glb)
  const animations = (json.animations || []).map(animation => animation.name)
  const skins = json.skins || []
  const materials = (json.materials || []).map(material => material.name)
  const jointCount = skins[0]?.joints?.length ?? 0
  const jointNames = (skins[0]?.joints ?? []).map(index => json.nodes?.[index]?.name ?? '')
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
  if (jointCount < minimumJointCount) throw new Error(`${base}: ${jointCount} joints is below the required ${minimumJointCount}`)
  const missingBones = requiredBones.filter(name => !jointNames.includes(name))
  if (missingBones.length) throw new Error(`${base}: missing required joints ${missingBones.join(', ')}`)
  const missing = requiredClips.filter(clip => !animations.includes(clip))
  if (missing.length) throw new Error(`${base}: missing clips ${missing.join(', ')}`)
  if (!materials.length) throw new Error(`${base}: missing materials`)
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      if (!primitive.attributes?.JOINTS_0 || !primitive.attributes?.WEIGHTS_0 || !primitive.attributes?.TEXCOORD_0) {
        throw new Error(`${base}: primitive missing skinning or texture-coordinate attributes`)
      }
      const positions = readAccessor(json, views, primitive.attributes.POSITION)
      const joints = readAccessor(json, views, primitive.attributes.JOINTS_0)
      const weights = readAccessor(json, views, primitive.attributes.WEIGHTS_0)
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
    clipNames: animations,
    materials: materials.length,
    triangles,
    weightedVertices,
    weightSum: `${minWeightSum.toFixed(4)}-${maxWeightSum.toFixed(4)}`,
    sourceBlend: path.relative(root, blend).split(path.sep).join('/'),
  }
}

const playerJoints = [
  'clavicle.L', 'clavicle.R',
  'finger0.L.01', 'finger0.L.02', 'finger0.R.01', 'finger0.R.02',
  'thumb.L.01', 'thumb.L.02', 'thumb.R.01', 'thumb.R.02',
  'toe.L', 'toe.R',
]
const petJoints = [
  'spine.02', 'neck.02', 'tail.01', 'tail.02', 'tail.03', 'tail.04', 'tail.05',
  'ear.L.tip', 'ear.R.tip',
  'toe.FL.0', 'toe.FL.1', 'toe.FL.2', 'toe.BR.0', 'toe.BR.1', 'toe.BR.2',
]

function textureDimensions(bytes) {
  if (bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = bytes.toString('ascii', 12, 16)
    if (chunk === 'VP8X') return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) }
    if (chunk === 'VP8L') {
      const bits = bytes.readUInt32LE(21)
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) }
    }
    if (chunk === 'VP8 ') {
      const frame = bytes.indexOf(Buffer.from([0x9d, 0x01, 0x2a]), 20)
      if (frame >= 0 && frame + 6 <= bytes.length) return { width: bytes.readUInt16LE(frame + 3) & 0x3fff, height: bytes.readUInt16LE(frame + 5) & 0x3fff }
    }
  }
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue }
      const marker = bytes[offset + 1]
      offset += 2
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue
      if (offset + 2 > bytes.length) break
      const length = bytes.readUInt16BE(offset)
      const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
      if (isFrame && offset + 7 <= bytes.length) {
        return { width: bytes.readUInt16BE(offset + 5), height: bytes.readUInt16BE(offset + 3) }
      }
      offset += length
    }
  }
  return null
}

async function validateExternalAssets() {
  const manifestPath = path.join(root, 'assets/external-assets.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  if (manifest.version !== 1) throw new Error(`External asset manifest version is invalid: ${manifest.version}`)
  if (manifest.provider !== 'Poly Haven') throw new Error(`External asset provider must be Poly Haven, got ${manifest.provider}`)
  if (manifest.license !== 'CC0-1.0') throw new Error(`External assets must be CC0-1.0, got ${manifest.license}`)
  if (!['1k', '2k'].includes(manifest.resolution)) throw new Error(`External runtime assets must use 1k or 2k textures, got ${manifest.resolution}`)
  if (!Array.isArray(manifest.assets) || manifest.assets.length < 3) throw new Error('External asset manifest is incomplete.')

  const roleBudget = {
    bench: { triangles: 5_000, bytes: 9 * 1024 * 1024 },
    'hero-lamp': { triangles: 40_000, bytes: 3 * 1024 * 1024 },
    'hero-rock': { triangles: 25_000, bytes: 6 * 1024 * 1024 },
    'hero-tree': { triangles: 80_000, bytes: 11 * 1024 * 1024 },
    'seating-set': { triangles: 20_000, bytes: 3 * 1024 * 1024 },
    'ground-fern': { triangles: 20_000, bytes: 4 * 1024 * 1024 },
    'hero-shrub': { triangles: 28_000, bytes: 6 * 1024 * 1024 },
    'ground-grass': { triangles: 12_000, bytes: 4 * 1024 * 1024 },
    'moss-rock': { triangles: 20_000, bytes: 5 * 1024 * 1024 },
  }
  const results = []
  const ids = new Set()
  for (const asset of manifest.assets) {
    for (const field of ['id', 'name', 'author', 'source', 'output', 'role']) {
      if (typeof asset[field] !== 'string' || !asset[field].trim()) throw new Error(`External asset is missing ${field}.`)
    }
    if (ids.has(asset.id)) throw new Error(`Duplicate external asset id: ${asset.id}`)
    ids.add(asset.id)
    if (!asset.source.startsWith('https://polyhaven.com/a/')) throw new Error(`${asset.id}: untrusted source URL.`)
    if (path.basename(asset.output) !== asset.output || !asset.output.endsWith('.glb')) throw new Error(`${asset.id}: unsafe output filename.`)
    const budget = roleBudget[asset.role]
    if (!budget) throw new Error(`${asset.id}: unsupported runtime role ${asset.role}`)
    const resolution = asset.resolution ?? manifest.resolution
    if (!['1k', '2k'].includes(resolution)) throw new Error(`${asset.id}: unsupported texture resolution ${resolution}`)
    const textureCompression = asset.textureCompression ?? 'webp'
    if (!['jpeg', 'webp'].includes(textureCompression)) throw new Error(`${asset.id}: unsupported texture compression ${textureCompression}`)
    const file = path.join(root, 'public/models/world/props', asset.output)
    const info = await stat(file)
    if (info.size > budget.bytes) throw new Error(`${asset.id}: ${(info.size / 1024 / 1024).toFixed(1)} MiB exceeds the ${(budget.bytes / 1024 / 1024).toFixed(0)} MiB budget.`)
    let lodSummary = null
    const impostor = asset.lod?.impostor
    if (asset.role === 'hero-tree' && !impostor) throw new Error(`${asset.id}: hero tree is missing its impostor LOD metadata.`)
    if (impostor) {
      for (const field of ['output', 'views', 'tileSize', 'maxBytes']) {
        if (!impostor[field]) throw new Error(`${asset.id}: impostor LOD is missing ${field}.`)
      }
      if (path.basename(impostor.output) !== impostor.output || !impostor.output.endsWith('.png')) {
        throw new Error(`${asset.id}: unsafe impostor LOD filename.`)
      }
      if (impostor.views !== 4 || impostor.tileSize !== 256) throw new Error(`${asset.id}: unexpected impostor atlas layout.`)
      const lodFile = path.join(root, 'public/models/world/props', impostor.output)
      const lodInfo = await stat(lodFile)
      if (lodInfo.size < 32 * 1024 || lodInfo.size > impostor.maxBytes) {
        throw new Error(`${asset.id}: impostor atlas is ${lodInfo.size} bytes; expected 32768-${impostor.maxBytes} bytes.`)
      }
      const lodBytes = await readFile(lodFile)
      const dimensions = textureDimensions(lodBytes)
      if (!dimensions || dimensions.width !== impostor.views * impostor.tileSize || dimensions.height !== impostor.tileSize) {
        throw new Error(`${asset.id}: impostor atlas dimensions are invalid: ${JSON.stringify(dimensions)}.`)
      }
      if (lodBytes[24] !== 8 || lodBytes[25] !== 6) throw new Error(`${asset.id}: impostor atlas must be 8-bit RGBA PNG.`)
      lodSummary = `${dimensions.width}x${dimensions.height} ${Math.round(lodInfo.size / 1024)} KiB`
    }
    const glb = await readGlb(file)
    if (glb.version !== 2) throw new Error(`${asset.id}: expected glTF 2, got ${glb.version}`)
    if (!glb.json.extensionsUsed?.includes('EXT_meshopt_compression')) throw new Error(`${asset.id}: runtime GLB is missing Meshopt compression.`)
    if (!glb.json.materials?.length) throw new Error(`${asset.id}: runtime GLB has no PBR materials.`)
    if (!glb.json.images?.length) throw new Error(`${asset.id}: runtime GLB has no embedded PBR textures.`)
    if ((glb.json.buffers || []).some(buffer => buffer.uri) || (glb.json.images || []).some(image => image.uri)) {
      throw new Error(`${asset.id}: runtime GLB contains external buffer or image URIs.`)
    }
    const imageTypes = (glb.json.images || []).map(image => image.mimeType)
    if (textureCompression === 'jpeg' && imageTypes.some(type => type !== 'image/jpeg')) {
      throw new Error(`${asset.id}: JPEG performance exception contains non-JPEG textures.`)
    }
    if (textureCompression === 'jpeg' && glb.json.extensionsUsed?.includes('EXT_texture_webp')) {
      throw new Error(`${asset.id}: JPEG performance exception still declares EXT_texture_webp.`)
    }
    if (textureCompression === 'webp' && !imageTypes.includes('image/webp')) {
      throw new Error(`${asset.id}: expected WebP color/ORM textures.`)
    }
    const dimensions = (glb.json.images || []).map(image => {
      const viewIndex = image.bufferView
      const view = glb.json.bufferViews?.[viewIndex]
      if (!Number.isInteger(viewIndex) || !view) return null
      return textureDimensions(glb.views[viewIndex].subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength))
    }).filter(Boolean)
    const expectedTextureSize = resolution === '2k' ? 2048 : 1024
    const maxTextureDimension = dimensions.length ? Math.max(...dimensions.map(size => Math.max(size.width, size.height))) : 0
    if (!dimensions.length || maxTextureDimension < expectedTextureSize) {
      throw new Error(`${asset.id}: embedded textures are below the ${resolution} budget.`)
    }
    let triangles = 0
    for (const mesh of glb.json.meshes || []) {
      for (const primitive of mesh.primitives || []) {
        const mode = primitive.mode ?? 4
        const accessorIndex = primitive.indices ?? primitive.attributes?.POSITION
        const count = accessorIndex !== undefined ? glb.json.accessors?.[accessorIndex]?.count ?? 0 : 0
        triangles += mode === 4 ? Math.floor(count / 3) : 0
      }
    }
    if (triangles > budget.triangles) throw new Error(`${asset.id}: ${triangles} triangles exceeds the ${budget.triangles} budget.`)
    results.push({
      asset: asset.id,
      role: asset.role,
      megabytes: Number((info.size / 1024 / 1024).toFixed(2)),
      triangles,
      materials: glb.json.materials.length,
      textures: glb.json.images.length,
      license: manifest.license,
      resolution,
      textureCompression,
      maxTextureDimension,
      lod: lodSummary,
    })
  }
  return results
}

async function validateWorldManifest(assetResults) {
  const manifest = JSON.parse(await readFile(path.join(root, 'public/models/world/asset-manifest.json'), 'utf8'))
  const entries = [...(manifest.players || []), ...(manifest.pets || [])]
  if (entries.length !== assetResults.length) {
    throw new Error(`World asset manifest lists ${entries.length} assets; validator found ${assetResults.length}.`)
  }
  for (const result of assetResults) {
    const entry = entries.find(candidate => candidate.id === result.asset)
    if (!entry) throw new Error(`World asset manifest is missing ${result.asset}.`)
    const expectedGlb = `${result.asset.startsWith('player_') ? 'characters' : 'pets'}/${result.asset}.glb`
    if (entry.glb !== expectedGlb) throw new Error(`${result.asset}: manifest glb path is stale.`)
    if (entry.bones !== result.bones) throw new Error(`${result.asset}: manifest bones ${entry.bones} != runtime ${result.bones}.`)
    if (entry.triangles !== result.triangles) throw new Error(`${result.asset}: manifest triangles ${entry.triangles} != runtime ${result.triangles}.`)
    const manifestClips = [...(entry.clips || [])].sort()
    const runtimeClips = [...result.clipNames].sort()
    if (manifestClips.length !== runtimeClips.length || manifestClips.some((clip, index) => clip !== runtimeClips[index])) {
      throw new Error(`${result.asset}: manifest clip list differs from the runtime GLB.`)
    }
    if (entry.source !== result.sourceBlend) throw new Error(`${result.asset}: manifest source path is stale.`)
  }
}

const results = []
for (const base of playerFiles) results.push(await validateAsset(base, characters, playerClips, playerJoints, 45))
for (const base of petFiles) results.push(await validateAsset(base, pets, petClips, petJoints, 43))
const externalResults = await validateExternalAssets()
await validateWorldManifest(results)

const printableResults = results.map(result => {
  const row = { ...result }
  delete row.clipNames
  return row
})
console.table(printableResults)
console.log(`Validated ${results.length} Blender-authored world assets.`)
console.table(externalResults)
console.log(`Validated ${externalResults.length} CC0 external world props, embedded textures, Meshopt compression, and size budgets.`)
