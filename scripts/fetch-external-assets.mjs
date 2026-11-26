import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { simplify } from '@gltf-transform/functions'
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
for (const asset of manifest.assets) {
  const fileListResponse = await fetch(`https://api.polyhaven.com/files/${asset.id}`)
  if (!fileListResponse.ok) throw new Error(`Poly Haven file list failed for ${asset.id}: ${fileListResponse.status}`)
  const files = await fileListResponse.json()
  const resolution = asset.resolution ?? manifest.resolution
  const gltfEntry = files.gltf?.[resolution]?.gltf
  if (!gltfEntry) throw new Error(`Poly Haven ${asset.id} has no ${resolution} glTF`)
  const directory = path.join(cacheRoot, asset.id)
  await mkdir(path.join(directory, 'textures'), { recursive: true })
  const mainName = path.basename(new URL(gltfEntry.url).pathname)
  const mainPath = path.join(directory, mainName)
  const downloads = [[gltfEntry.url, mainPath], ...Object.entries(gltfEntry.include ?? {}).map(([relative, info]) => [info.url, path.join(directory, relative)])]
  for (const [url, target] of downloads) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Download failed for ${url}: ${response.status}`)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, Buffer.from(await response.arrayBuffer()))
  }
  const document = await io.read(mainPath)
  if (Number(asset.simplifyRatio) > 0) {
    await document.transform(simplify({
      simplifier: MeshoptSimplifier,
      ratio: Math.max(0.005, Math.min(1, Number(asset.simplifyRatio))),
      error: 0.002,
    }))
  }
  const output = path.join(outputRoot, asset.output)
  await io.write(output, document)
  console.log(`${asset.name}: ${(await stat(output)).size} bytes -> ${path.relative(root, output)}`)
}
