import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { cp, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const dataDir = path.resolve(process.env.AUTH_DATA_DIR || 'server-data')
const databaseUrl = process.env.DATABASE_URL || ''
const backupRoot = path.resolve(process.env.BACKUP_DIR || 'backups')
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const target = path.join(backupRoot, stamp)

async function hashFile(filePath) {
  return createHash('sha256').update(await readFile(filePath)).digest('hex')
}

async function fileManifest(root) {
  const files = []
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) await walk(fullPath)
      else if (entry.isFile()) {
        const info = await stat(fullPath)
        files.push({ path: path.relative(root, fullPath), bytes: info.size, sha256: await hashFile(fullPath) })
      }
    }
  }
  await walk(root)
  return files
}

await mkdir(target, { recursive: true })
if (databaseUrl) {
  const version = spawnSync('pg_dump', ['--version'], { encoding: 'utf8' })
  if (version.status !== 0) throw new Error('pg_dump is required for Postgres backups. Install the PostgreSQL client tools.')
  const dumpPath = path.join(target, 'database.dump')
  const result = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--file', dumpPath, databaseUrl], {
    encoding: 'utf8',
    env: process.env,
  })
  if (result.status !== 0) throw new Error(`pg_dump failed: ${result.stderr || result.stdout}`)
  const manifest = {
    format: 'virtual-pet-database-backup',
    version: 1,
    storage: 'postgres',
    createdAt: new Date().toISOString(),
    source: 'DATABASE_URL',
    dump: 'database.dump',
    bytes: (await stat(dumpPath)).size,
    sha256: await hashFile(dumpPath),
  }
  await writeFile(path.join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(JSON.stringify({ ok: true, ...manifest, target }, null, 2))
} else {
  const storePath = path.join(dataDir, 'auth-store.json')
  const parsed = JSON.parse(await readFile(storePath, 'utf8'))
  await cp(dataDir, path.join(target, 'data'), { recursive: true })
  const manifest = {
    format: 'virtual-pet-database-backup',
    version: 1,
    storage: 'file',
    createdAt: new Date().toISOString(),
    source: dataDir,
    files: await fileManifest(path.join(target, 'data')),
    counts: {
      users: Object.keys(parsed.users || {}).length,
      saves: Object.keys(parsed.saves || {}).length,
      sessions: Object.keys(parsed.sessions || {}).length,
      reports: Object.keys(parsed.reports || {}).length,
      sanctions: Object.keys(parsed.sanctions || {}).length,
    },
  }
  await writeFile(path.join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(JSON.stringify({ ok: true, ...manifest, target }, null, 2))
}
