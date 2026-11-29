import { execFileSync } from 'node:child_process'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage', '.cache', '.vite', 'outputs', 'work', `CSC4130 \u5efa\u6a21`])
const textExtensions = new Set([
  '.c', '.cc', '.cpp', '.css', '.csv', '.h', '.html', '.js', '.json', '.jsx',
  '.md', '.mjs', '.py', '.sh', '.sql', '.svg', '.toml', '.ts', '.tsx', '.txt',
  '.xml', '.yaml', '.yml',
])
const extraTextNames = new Set(['.editorconfig', '.gitignore', 'Dockerfile', 'LICENSE', 'Makefile'])
const cjkPattern = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/
const legacyCommitExceptions = new Set(['bae58f049d3e9a95f08bca1edd1e605a4425a780'])
const violations = []

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    const absolute = path.join(directory, entry.name)
    const relative = path.relative(root, absolute)
    if (cjkPattern.test(entry.name)) {
      violations.push(`${relative}: non-English filename`)
      continue
    }
    if (entry.isDirectory()) {
      await walk(absolute)
      continue
    }
    if (!entry.isFile()) continue
    const info = await stat(absolute)
    if (info.size > 4 * 1024 * 1024) continue
    if (!textExtensions.has(path.extname(entry.name)) && !extraTextNames.has(entry.name)) continue
    const text = await readFile(absolute, 'utf8')
    const lines = text.split(/\r?\n/)
    for (let index = 0; index < lines.length; index++) {
      if (cjkPattern.test(lines[index])) violations.push(`${relative}:${index + 1}: ${lines[index].trim().slice(0, 160)}`)
    }
  }
}

await walk(root)

try {
  const commits = execFileSync('git', ['log', 'HEAD', '--format=%H%x09%s'], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })
  for (const line of commits.split(/\r?\n/)) {
    if (!line) continue
    const [hash, ...subjectParts] = line.split('\t')
    const subject = subjectParts.join('\t')
    if (cjkPattern.test(subject) && !legacyCommitExceptions.has(hash)) violations.push(`commit ${hash.slice(0, 12)}: ${subject}`)
  }
} catch {
  // Standalone archive snapshots may not include Git metadata.
}

if (violations.length) {
  console.error('Repository English-only check failed:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exit(1)
}
console.log('Repository English-only check passed.')
