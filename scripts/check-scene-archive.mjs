import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const scenes = [
  ['outputs/pittura/spring-art-studio.html', 'dist/pittura/spring-art-studio.html'],
  ['outputs/pittura/summer-jacaranda-station.html', 'dist/pittura/summer-jacaranda-station.html'],
  ['outputs/pittura/autumn-maple-island.html', 'dist/pittura/autumn-maple-island.html'],
  ['outputs/pittura/desktop-pet-room.html', 'dist/pittura/desktop-pet-room.html'],
  ['outputs/pittura/fluffy-mochi-studio.html', 'dist/pittura/fluffy-mochi-studio.html'],
  ['outputs/snow-night-hot-spring.html', 'dist/pittura/winter-hot-spring.html'],
  ['outputs/two_pets_place_1_sakura.html', 'dist/pittura/sakura-waterside-room.html'],
]

for (const [source, output] of scenes) {
  const sourceInfo = await stat(path.join(root, source))
  const outputInfo = await stat(path.join(root, output))
  if (sourceInfo.size < 1024 || outputInfo.size < 1024) {
    throw new Error(`Scene archive mismatch: ${source} -> ${output}`)
  }
  const outputHtml = await readFile(path.join(root, output), 'utf8')
  const head = outputHtml.slice(0, 80).trimStart().toLowerCase()
  if (!head.startsWith('<!doctype html>')) throw new Error(`Scene archive output is not standalone HTML: ${output}`)
  if (!outputHtml.includes('./vendor/three/build/three.module.js') || !outputHtml.includes('./vendor/gsap/')) {
    throw new Error(`Scene archive output is not localized to vendor assets: ${output}`)
  }
  if (/https:\/\/cdn\.jsdelivr\.net|https:\/\/fonts\.(?:googleapis|gstatic)\.com/i.test(outputHtml)) {
    throw new Error(`Scene archive output still has an external runtime dependency: ${output}`)
  }
}
const index = await readFile(path.join(root, 'dist/pittura/index.html'), 'utf8')
for (const file of ['spring-art-studio.html', 'summer-jacaranda-station.html', 'autumn-maple-island.html', 'desktop-pet-room.html', 'fluffy-mochi-studio.html']) {
  if (!index.includes(file)) throw new Error(`Scene archive index is missing ${file}`)
}
console.log(`Scene archive checks passed: ${scenes.length} prototypes copied into dist/pittura.`)
