import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const manifest = JSON.parse(await readFile('assets/external-assets.json', 'utf8'))
const cacheRoot = path.join(root, '.cache', 'external-assets')
const outputRoot = path.join(root, 'public', 'models', 'world', 'props')
await mkdir(cacheRoot, { recursive: true })
await mkdir(outputRoot, { recursive: true })

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
await MeshoptSimplifier.ready
const onlyAssets = new Set(String(process.env.EXTERNAL_ASSET_IDS || '').split(',').map(value => value.trim()).filter(Boolean))
const assetsToProcess = onlyAssets.size ? manifest.assets.filter(asset => onlyAssets.has(asset.id)) : manifest.assets

async function fetchWithRetry(url, attempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetch(url, { signal: AbortSignal.timeout(60_000) })
    } catch (error) {
      lastError = error
      if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, attempt * 1_000))
    }
  }
  throw lastError
}

for (const asset of assetsToProcess) {
  const fileListResponse = await fetchWithRetry(`https://api.polyhaven.com/files/${asset.id}`)
  if (!fileListResponse.ok) throw new Error(`Poly Haven file list failed for ${asset.id}: ${fileListResponse.status}`)
  const files = await fileListResponse.json()
  const resolution = asset.resolution ?? manifest.resolution
  const gltfEntry = files.gltf?.[resolution]?.gltf
  if (!gltfEntry) throw new Error(`Poly Haven ${asset.id} has no ${resolution} glTF`)
  const directory = path.join(cacheRoot, asset.id)
  await mkdir(path.join(directory, 'textures'), { recursive: true })
  const mainName = path.basename(new URL(gltfEntry.url).pathname)
  const mainPath = path.join(directory, mainName)
  const downloads = [
    [gltfEntry.url, mainPath, Number(gltfEntry.size) || 0],
    ...Object.entries(gltfEntry.include ?? {}).map(([relative, info]) => [info.url, path.join(directory, relative), Number(info.size) || 0]),
  ]
  for (const [url, target, expectedSize] of downloads) {
    try {
      const existing = await stat(target)
      if (expectedSize > 0 && existing.size === expectedSize) continue
    } catch { /* download when the cached file is missing */ }
    const response = await fetchWithRetry(url)
    if (!response.ok) throw new Error(`Download failed for ${url}: ${response.status}`)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, Buffer.from(await response.arrayBuffer()))
  }
  const document = await io.read(mainPath)
  if (Number(asset.simplifyRatio) > 0) {
    await document.transform(
      weld(),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: Math.max(0.005, Math.min(1, Number(asset.simplifyRatio))),
        error: 0.002,
      }),
    )
  }
  const output = path.join(outputRoot, asset.output)
  await io.write(output, document)
  console.log(`${asset.name}: ${(await stat(output)).size} bytes -> ${path.relative(root, output)}`)
}
