import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { readFile, rename, stat } from 'node:fs/promises'
import path from 'node:path'

const checkOnly = process.argv.includes('--check')
const force = process.argv.includes('--force')
const explicitFiles = process.argv.slice(2).filter(value => !value.startsWith('--')).map(value => path.resolve(value))
const minimumBytes = 128 * 1024
const modelRoot = path.resolve('public/models')

async function walk(directory) {
  const entries = []
  const { readdir } = await import('node:fs/promises')
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) entries.push(...await walk(absolute))
    else if (entry.isFile() && entry.name.endsWith('.glb')) entries.push(absolute)
  }
  return entries
}

function usesMeshopt(bytes) {
  if (bytes.toString('utf8', 0, 4) !== 'glTF') return false
  const jsonLength = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  return json.extensionsUsed?.includes('EXT_meshopt_compression') ?? false
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
})

let beforeBytes = 0
let afterBytes = 0
let changed = 0
const failures = []
for (const file of (explicitFiles.length ? explicitFiles : (await walk(modelRoot)).sort())) {
  const info = await stat(file)
  if (info.size < minimumBytes) continue
  const bytes = await readFile(file)
  const relative = path.relative(process.cwd(), file)
  if (checkOnly) {
    if (!usesMeshopt(bytes)) failures.push(relative)
    continue
  }
  if (!force && usesMeshopt(bytes)) {
    console.log(`${relative}: already Meshopt-compressed, skipped`)
    continue
  }
  const document = await io.read(file)
  await document.transform(prune({ keepAttributes: true }), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
  const temporary = `${file}.optimized.glb`
  await io.write(temporary, document)
  const optimizedSize = (await stat(temporary)).size
  await rename(temporary, file)
  beforeBytes += info.size
  afterBytes += optimizedSize
  changed += 1
  console.log(`${relative}: ${(info.size / 1024).toFixed(0)} KiB -> ${(optimizedSize / 1024).toFixed(0)} KiB`)
}

if (checkOnly) {
  if (failures.length) {
    console.error('Meshopt compression is missing from large GLBs:')
    for (const failure of failures) console.error(`- ${failure}`)
    process.exit(1)
  }
  console.log('Model compression check passed: all runtime GLBs above 128 KiB use Meshopt.')
} else {
  const ratio = beforeBytes ? afterBytes / beforeBytes : 1
  console.log(`Optimized ${changed} GLBs: ${(beforeBytes / 1024 / 1024).toFixed(2)} MiB -> ${(afterBytes / 1024 / 1024).toFixed(2)} MiB (${((1 - ratio) * 100).toFixed(1)}% reduction).`)
}
