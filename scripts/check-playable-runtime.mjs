import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const dist = path.join(root, 'dist')
const externalRuntimePatterns = [
  /https:\/\/cdn\.jsdelivr\.net/i,
  /https:\/\/unpkg\.com/i,
  /https:\/\/esm\.sh/i,
  /https:\/\/fonts\.googleapis\.com/i,
  /https:\/\/fonts\.gstatic\.com/i,
]
const htmlFiles = []

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await walk(absolute)
      continue
    }
    if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(absolute)
  }
}

await walk(dist)
const failures = []
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8')
  for (const pattern of externalRuntimePatterns) {
    if (pattern.test(html)) failures.push(`${path.relative(root, file)}: ${pattern}`)
  }
}

const vendorRoot = path.join(dist, 'pittura', 'vendor')
for (const required of [
  'three/build/three.module.js',
  'three/examples/jsm/controls/OrbitControls.js',
  'three/examples/jsm/loaders/GLTFLoader.js',
  'gsap/index.js',
  'gsap/dist/gsap.min.js',
]) {
  try {
    const info = await stat(path.join(vendorRoot, required))
    if (!info.isFile() || info.size < 100) failures.push(`dist/pittura/vendor/${required}: missing or empty`)
  } catch {
    failures.push(`dist/pittura/vendor/${required}: missing`)
  }
}

if (failures.length) {
  console.error('Playable runtime check failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(`Playable runtime check passed: ${htmlFiles.length} HTML files use local runtime assets.`)
