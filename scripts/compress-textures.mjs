import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { mkdir, readdir, stat, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const rawInputs = process.argv.slice(2)
if (rawInputs.length === 0) {
  console.error('Usage: node scripts/compress-textures.mjs <model.glb> [...more.glb]')
  process.exit(1)
}

const quality = Math.max(1, Math.min(100, Number(process.env.WEBP_QUALITY || 80)))
const inputs = []
for (const input of rawInputs) {
  const info = await stat(input)
  if (info.isDirectory()) {
    for (const entry of await readdir(input, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.glb')) inputs.push(path.join(input, entry.name))
    }
  } else {
    inputs.push(input)
  }
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

for (const input of inputs) {
  const before = await stat(input)
  const document = await io.read(input)
  await document.transform(textureCompress({
    encoder: sharp,
    targetFormat: 'webp',
    quality,
    effort: 5,
    slots: /^(?!normalTexture).*$/,
  }))
  const temp = `${input}.webp.tmp`
  await mkdir(path.dirname(input), { recursive: true })
  const bytes = await io.writeBinary(document)
  await writeFile(temp, bytes)
  await rename(temp, input)
  const after = await stat(input)
  console.log(`${input}: ${(before.size / 1024).toFixed(0)} KiB -> ${(after.size / 1024).toFixed(0)} KiB`)
}
