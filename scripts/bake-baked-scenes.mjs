import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, mergeDocuments, meshopt, normals, prune, quantize, simplifyPrimitive, weld } from '@gltf-transform/functions'
import esbuild from 'esbuild'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

function installNodeDomStubs() {
  const ctxProxy = new Proxy(
    {
      fillStyle: '#ffffff',
      strokeStyle: '#000000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      measureText: () => ({ width: 24 }),
      getImageData: (_x, _y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop]
        return () => undefined
      },
    },
  )
  const makeCanvas = () => ({
    width: 128,
    height: 128,
    style: {},
    getContext: () => ctxProxy,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })
  globalThis.document = {
    createElement: () => makeCanvas(),
    visibilityState: 'visible',
    hidden: false,
  }
  globalThis.window = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }
  globalThis.HTMLCanvasElement = function HTMLCanvasElement() {}
  globalThis.Image = function Image() {}
}

function normalizeGeometryForMerge(THREE, source, matrixWorld) {
  const geometry = source.index ? source.toNonIndexed() : source.clone()
  geometry.applyMatrix4(matrixWorld)
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const count = geometry.getAttribute('position').count
  if (!geometry.getAttribute('uv')) {
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  }
  const keep = new Set(['position', 'normal', 'uv', 'color'])
  for (const attr of Object.keys(geometry.attributes)) {
    if (!keep.has(attr)) geometry.deleteAttribute(attr)
  }
  return geometry
}

function slotForMaterial(THREE, material) {
  if (!material) return 'solid'
  const slot = material.userData?.surfaceSlot
  if (slot === 'wood' || slot === 'stone' || slot === 'path' || slot === 'bark' || slot === 'grass') {
    return slot
  }
  const emissive = material.emissive
  const emissiveIntensity = material.emissiveIntensity ?? 0
  if (emissive && emissiveIntensity > 0.25 && emissive.getHex() !== 0) {
    return 'emissive'
  }
  if (material.side === THREE.DoubleSide) return 'double'
  return 'solid'
}

function bakeSkyLightingAndAo(THREE, meshes, isIndoor) {
  meshes.forEach(mesh => mesh.updateMatrixWorld(true))
  const occluders = meshes
    .map((mesh, index) => {
      const box = new THREE.Box3().setFromObject(mesh)
      const size = box.getSize(new THREE.Vector3())
      return { index, box, size }
    })
    .filter(item => item.size.x > 0.08 && item.size.y > 0.08 && item.size.z > 0.08)

  const buckets = new Map()
  const sunDir = new THREE.Vector3(-0.55, 0.72, 0.38).normalize()
  const pos = new THREE.Vector3()
  const norm = new THREE.Vector3()
  const normalMatrix = new THREE.Matrix3()
  const baseColor = new THREE.Color()
  const emissiveColor = new THREE.Color()

  meshes.forEach((mesh, meshIndex) => {
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    if (!material) return
    const slot = slotForMaterial(THREE, material)
    const geo = normalizeGeometryForMerge(THREE, mesh.geometry, new THREE.Matrix4())
    const isCurved = Math.round(geo.getAttribute('position').count / 3) > 48
    const positionAttr = geo.getAttribute('position')
    const normalAttr = geo.getAttribute('normal')
    const existingColor = geo.getAttribute('color')

    if (material.color) baseColor.copy(material.color)
    else baseColor.setHex(0xffffff)

    const hasEmissive = material.emissive && (material.emissiveIntensity ?? 0) > 0
    if (hasEmissive) {
      emissiveColor.copy(material.emissive).multiplyScalar(Math.min(0.65, (material.emissiveIntensity ?? 0) * 0.45))
    } else {
      emissiveColor.setRGB(0, 0, 0)
    }

    // Simplify only high-segment curved meshes (>48 tris) before merging so low-poly roofs/walls stay 100% crisp.
    const triCount = Math.round(positionAttr.count / 3)
    const isOrganicHighPoly = triCount > 48
    if (isOrganicHighPoly) {
      geo.userData.simplifyMe = true
    }

    normalMatrix.getNormalMatrix(mesh.matrixWorld)
    const colors = new Float32Array(positionAttr.count * 3)

    for (let i = 0; i < positionAttr.count; i++) {
      pos.fromBufferAttribute(positionAttr, i).applyMatrix4(mesh.matrixWorld)
      norm.fromBufferAttribute(normalAttr, i).applyMatrix3(normalMatrix).normalize()

      const px = pos.x + norm.x * 0.05
      const py = pos.y + norm.y * 0.05
      const pz = pos.z + norm.z * 0.05

      let ceilOcclusion = 1.0
      let cornerOcclusion = 1.0
      for (const occ of occluders) {
        if (occ.index === meshIndex) continue
        const { box } = occ
        if (box.min.y > py + 0.08 && box.min.y < py + 5.2) {
          if (px >= box.min.x - 0.35 && px <= box.max.x + 0.35 && pz >= box.min.z - 0.35 && pz <= box.max.z + 0.35) {
            ceilOcclusion = Math.min(ceilOcclusion, 0.74)
          }
        }
        if (py >= box.min.y - 0.25 && py <= box.max.y + 0.25) {
          const cx = Math.max(box.min.x, Math.min(px, box.max.x))
          const cy = Math.max(box.min.y, Math.min(py, box.max.y))
          const cz = Math.max(box.min.z, Math.min(pz, box.max.z))
          const dx = px - cx
          const dy = py - cy
          const dz = pz - cz
          const distSq = dx * dx + dy * dy + dz * dz
          if (distSq < 0.09) {
            cornerOcclusion = Math.min(cornerOcclusion, 0.87)
          }
        }
      }

      const groundAo = isIndoor
        ? 0.86 + 0.14 * Math.min(1, Math.max(0, pos.y) / 0.55)
        : 0.82 + 0.18 * Math.min(1, Math.max(0, pos.y) / 1.1)
      const skyTerm = 0.72 + 0.28 * Math.max(0, Math.min(1, norm.y * 0.5 + 0.5))
      const sunDot = Math.max(0, norm.x * sunDir.x + norm.y * sunDir.y + norm.z * sunDir.z)
      const sunTerm = sunDot * (isIndoor ? 0.18 : 0.26) * (0.35 + 0.65 * ceilOcclusion)
      const shade = (skyTerm * ceilOcclusion + sunTerm) * groundAo * cornerOcclusion

      const srcR = existingColor ? existingColor.getX(i) : 1
      const srcG = existingColor ? existingColor.getY(i) : 1
      const srcB = existingColor ? existingColor.getZ(i) : 1

      colors[i * 3] = Math.min(1, Math.max(0, baseColor.r * srcR * shade + emissiveColor.r))
      colors[i * 3 + 1] = Math.min(1, Math.max(0, baseColor.g * srcG * shade + emissiveColor.g))
      colors[i * 3 + 2] = Math.min(1, Math.max(0, baseColor.b * srcB * shade + emissiveColor.b))
    }

    const bakedGeo = normalizeGeometryForMerge(THREE, mesh.geometry, mesh.matrixWorld)
    // Quantize baked color to smooth 64-step levels so weld() merges shared corners cleanly.
    for (let i = 0; i < colors.length; i++) {
      colors[i] = Math.round(colors[i] * 63) / 63
    }
    bakedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const bakedUv = bakedGeo.getAttribute('uv')
    if (bakedUv && bakedUv.count > 0) {
      let minU = Infinity
      let minV = Infinity
      for (let i = 0; i < bakedUv.count; i++) {
        minU = Math.min(minU, bakedUv.getX(i))
        minV = Math.min(minV, bakedUv.getY(i))
      }
      const shiftU = Number.isFinite(minU) ? Math.floor(minU) : 0
      const shiftV = Number.isFinite(minV) ? Math.floor(minV) : 0
      if (shiftU !== 0 || shiftV !== 0) {
        for (let i = 0; i < bakedUv.count; i++) {
          bakedUv.setXY(i, bakedUv.getX(i) - shiftU, bakedUv.getY(i) - shiftV)
        }
      }
    }
    geo.dispose()

    const outSlot = isCurved && slot === 'stone' ? 'solid' : slot
    const bucketKey = `${outSlot}:${isCurved ? 'curved' : 'crisp'}`
    let list = buckets.get(bucketKey)
    if (!list) {
      list = []
      buckets.set(bucketKey, list)
    }
    list.push(bakedGeo)
  })

  return buckets
}

async function writeBakedGlb(io, mergeGeometries, outPath, buckets, simplifyRatio = 0.5, simplifyError = 0.065) {
  const doc = new Document()
  const crispBuffer = doc.createBuffer()
  const crispScene = doc.createScene(path.basename(outPath, '.glb'))
  const curvedDoc = new Document()
  const curvedBuffer = curvedDoc.createBuffer()
  const curvedScene = curvedDoc.createScene('curved')
  const texturedSlots = new Set(['wood', 'stone', 'path', 'bark', 'grass'])
  let hasCurved = false

  for (const [bucketKey, geometries] of buckets.entries()) {
    if (!geometries.length) continue
    const [slot, kind] = bucketKey.split(':')
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false)
    if (geometries.length > 1) geometries.forEach(g => g.dispose())
    if (!merged) continue

    const targetDoc = kind === 'curved' ? curvedDoc : doc
    const targetBuf = kind === 'curved' ? curvedBuffer : crispBuffer
    const targetScene = kind === 'curved' ? curvedScene : crispScene
    if (kind === 'curved') hasCurved = true

    const posAttr = merged.getAttribute('position')
    const normAttr = merged.getAttribute('normal')
    const uvAttr = merged.getAttribute('uv')
    const colAttr = merged.getAttribute('color')

    const quantColors = new Uint8Array(colAttr.count * 3)
    for (let i = 0; i < colAttr.count * 3; i++) {
      quantColors[i] = Math.round(Math.min(1, Math.max(0, colAttr.array[i])) * 255)
    }

    const primitive = targetDoc.createPrimitive()
    primitive.setAttribute('POSITION', targetDoc.createAccessor().setType('VEC3').setArray(new Float32Array(posAttr.array)).setBuffer(targetBuf))
    if (kind !== 'curved') {
      primitive.setAttribute('NORMAL', targetDoc.createAccessor().setType('VEC3').setArray(new Float32Array(normAttr.array)).setBuffer(targetBuf))
    }
    if (texturedSlots.has(slot)) {
      const uvScaled = new Float32Array(uvAttr.count * 2)
      const uvScale = 32
      for (let i = 0; i < uvAttr.count; i++) {
        uvScaled[i * 2] = Math.min(1, Math.max(0, uvAttr.getX(i) / uvScale))
        uvScaled[i * 2 + 1] = Math.min(1, Math.max(0, uvAttr.getY(i) / uvScale))
      }
      primitive.setAttribute('TEXCOORD_0', targetDoc.createAccessor().setType('VEC2').setArray(uvScaled).setBuffer(targetBuf))
    }
    primitive.setAttribute('COLOR_0', targetDoc.createAccessor().setType('VEC3').setNormalized(true).setArray(quantColors).setBuffer(targetBuf))

    const mat = targetDoc.createMaterial(`baked-slot-${slot}`)
      .setBaseColorFactor([1, 1, 1, 1])
      .setRoughnessFactor(0.92)
      .setMetallicFactor(0)
      .setDoubleSided(slot === 'double')
    if (slot === 'emissive') mat.setEmissiveFactor([0.22, 0.16, 0.1])
    primitive.setMaterial(mat)

    const mesh = targetDoc.createMesh(`baked-mesh-${slot}-${kind}`).addPrimitive(primitive)
    const node = targetDoc.createNode(`baked-node-${slot}-${kind}`).setMesh(mesh)
    targetScene.addChild(node)
    merged.dispose()
  }

  await doc.transform(prune({ keepAttributes: true }), dedup(), weld())
  if (hasCurved) {
    await curvedDoc.transform(
      prune({ keepAttributes: true }),
      dedup(),
      weld(),
    )
    for (const mesh of curvedDoc.getRoot().listMeshes()) {
      const isFoliageSheet = mesh.getName().includes('double-curved')
      for (const prim of mesh.listPrimitives()) {
        simplifyPrimitive(prim, {
          simplifier: MeshoptSimplifier,
          ratio: isFoliageSheet ? 0.16 : simplifyRatio,
          error: isFoliageSheet ? 0.065 : simplifyError,
          lockBorder: false,
        })
      }
    }
    await curvedDoc.transform(
      prune({ keepAttributes: true }),
      normals({ overwrite: true }),
    )
    mergeDocuments(doc, curvedDoc)
    const scenes = doc.getRoot().listScenes()
    for (let i = 1; i < scenes.length; i++) {
      for (const child of [...scenes[i].listChildren()]) crispScene.addChild(child)
      scenes[i].dispose()
    }
    for (const acc of doc.getRoot().listAccessors()) acc.setBuffer(crispBuffer)
    for (const buf of doc.getRoot().listBuffers()) {
      if (buf !== crispBuffer) buf.dispose()
    }
  }
  await doc.transform(
    prune({ keepAttributes: true }),
    dedup(),
    quantize({ quantizePosition: 10, quantizeNormal: 8, quantizeTexcoord: 9, quantizeColor: 8 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  )
  await mkdir(path.dirname(outPath), { recursive: true })
  await io.write(outPath, doc)
  const info = await stat(outPath)
  let totalTriangles = 0
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices()
      totalTriangles += Math.round((idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3)
    }
  }
  return { file: path.relative(process.cwd(), outPath), kib: Number((info.size / 1024).toFixed(1)), triangles: totalTriangles }
}

installNodeDomStubs()
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
})

const bundleEntry = `
  import * as THREE from 'three'
  export { THREE }
  export { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
  export { buildWorldEnvironment } from './src/three/worldBuilders.ts'
  export { buildPitturaCottage } from './src/three/pitturaCottage.ts'
`
const tempModulePath = path.join(os.tmpdir(), `virtual-pet-baker-${process.pid}.mjs`)
const built = await esbuild.build({
  stdin: { contents: bundleEntry, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
})
await writeFile(tempModulePath, built.outputFiles[0].text, 'utf8')

try {
  const { THREE, mergeGeometries, buildWorldEnvironment, buildPitturaCottage } = await import(pathToFileURL(tempModulePath).href)
  const scene = new THREE.Scene()
  const env = buildWorldEnvironment(scene, { skipZoneMerge: true })
  const outputs = []

  const ratioByZone = {
    'spring-art-studio': [0.09, 0.11],
    'jacaranda-station': [0.13, 0.11],
    'autumn-maple-island': [0.04, 0.26],
    'winter-hot-spring': [0.08, 0.14],
    'sakura-waterside-room': [0.09, 0.13],
  }
  for (const [zoneId, chunk] of Object.entries(env.zoneChunks)) {
    const meshes = []
    chunk.staticShell.traverse(object => {
      if (object.isMesh) meshes.push(object)
    })
    const buckets = bakeSkyLightingAndAo(THREE, meshes, false)
    const outPath = path.resolve(`public/baked-scenes/world/${zoneId}.glb`)
    const [ratio, err] = ratioByZone[zoneId] ?? [0.12, 0.1]
    outputs.push(await writeBakedGlb(io, mergeGeometries, outPath, buckets, ratio, err))
  }

  const cottage = buildPitturaCottage(-1.6, -2.3, '#e6f2ec', 0)
  const cottageShell = cottage.userData.cottageStaticShell
  const cottageMeshes = []
  cottageShell.traverse(object => {
    if (object.isMesh) cottageMeshes.push(object)
  })
  const cottageBuckets = bakeSkyLightingAndAo(THREE, cottageMeshes, true)
  const cottagePath = path.resolve('public/baked-scenes/room/fairy_cottage.glb')
  outputs.push(await writeBakedGlb(io, mergeGeometries, cottagePath, cottageBuckets, 0.04, 0.17))

  console.table(outputs)
} finally {
  await unlink(tempModulePath).catch(() => undefined)
}
