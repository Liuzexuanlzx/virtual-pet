import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const budgets = [
  { label: 'public/models', directory: 'public/models', limitBytes: 24 * 1024 * 1024 },
  { label: 'public', directory: 'public', limitBytes: 27 * 1024 * 1024 },
  { label: 'dist', directory: 'dist', limitBytes: 45 * 1024 * 1024 },
]

async function directoryBytes(directory) {
  let total = 0
  for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
    const absolute = path.join(root, directory, entry.name)
    if (entry.isDirectory()) total += await directoryBytes(path.join(directory, entry.name))
    else total += (await stat(absolute)).size
  }
  return total
}

const results = []
for (const budget of budgets) {
  const bytes = await directoryBytes(budget.directory)
  results.push({ label: budget.label, megabytes: Number((bytes / 1024 / 1024).toFixed(2)), limit: Number((budget.limitBytes / 1024 / 1024).toFixed(1)), ok: bytes <= budget.limitBytes })
}
console.table(results)
if (results.some(result => !result.ok)) {
  throw new Error(`Payload budget exceeded: ${JSON.stringify(results)}`)
}
console.log('Payload budget check passed: public/models 24 MiB, public 27 MiB, dist 45 MiB.')
