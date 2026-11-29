import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const ignoredWorkspacePrefix = `CSC4130 \u5efa\u6a21/`
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
  .filter(file => !file.startsWith(ignoredWorkspacePrefix))
const failures = []
const largeFileLimit = 12 * 1024 * 1024
const duplicateFileLimit = 64 * 1024
const textExtensions = new Set(['.md', '.ts', '.tsx', '.js', '.mjs', '.html', '.json', '.txt', '.yml', '.yaml', '.css'])
const generatedPatterns = [
  /^scripts\/\..*-export\.mjs$/,
  /\.blend1$/,
  /^public\/models\/open-mouth\/(?!.*\.mouth\.glb$).+\.glb$/,
  /^public\/models\/world\/source\/.+\.blend$/,
]

const hashes = new Map()
const textFiles = []
for (const relative of tracked) {
  const absolute = path.join(root, relative)
  const info = await stat(absolute).catch(() => null)
  if (!info) continue
  if (generatedPatterns.some(pattern => pattern.test(relative))) failures.push(`generated or development-only file is tracked: ${relative}`)
  if (info.size > largeFileLimit) failures.push(`tracked file is too large (${(info.size / 1024 / 1024).toFixed(1)} MiB): ${relative}`)
  if (textExtensions.has(path.extname(relative))) textFiles.push([relative, await readFile(absolute, 'utf8')])
  if (info.size >= duplicateFileLimit) {
    const hash = createHash('sha256').update(await readFile(absolute)).digest('hex')
    const previous = hashes.get(hash)
    if (previous) failures.push(`duplicate large file: ${previous} and ${relative}`)
    else hashes.set(hash, relative)
  }
}

for (const relative of tracked.filter(file => file.startsWith('docs/screenshots/') && existsSync(path.join(root, file)))) {
  const name = path.basename(relative)
  const referenced = textFiles.some(([other, text]) => other !== relative && (text.includes(relative) || text.includes(name)))
  if (!referenced) failures.push(`unreferenced documentation screenshot: ${relative}`)
}

if (failures.length) {
  console.error('Repository hygiene checks failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(`Repository hygiene checks passed: ${tracked.length} tracked files, no generated exports, duplicate large files, or unreferenced screenshots.`)
