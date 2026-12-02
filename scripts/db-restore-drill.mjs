import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const backupPath = path.resolve(process.env.BACKUP_PATH || '')
if (!process.env.BACKUP_PATH) throw new Error('Set BACKUP_PATH to a backup directory created by npm run db:backup.')
const manifestPath = path.join(backupPath, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
if (manifest.format !== 'virtual-pet-database-backup' || manifest.version !== 1) throw new Error('Unsupported backup manifest.')

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

async function verifyFileBackup() {
  const root = path.join(backupPath, 'data')
  for (const file of manifest.files || []) {
    const fullPath = path.join(root, file.path)
    const buffer = await readFile(fullPath)
    if (buffer.byteLength !== file.bytes || sha256(buffer) !== file.sha256) {
      throw new Error(`Backup checksum mismatch for ${file.path}`)
    }
  }
  const restoredDir = await mkdtemp(path.join(os.tmpdir(), 'virtual-pet-restore-drill-'))
  try {
    const parsed = JSON.parse(await readFile(path.join(root, 'auth-store.json'), 'utf8'))
    const counts = {
      users: Object.keys(parsed.users || {}).length,
      saves: Object.keys(parsed.saves || {}).length,
      sessions: Object.keys(parsed.sessions || {}).length,
      reports: Object.keys(parsed.reports || {}).length,
      sanctions: Object.keys(parsed.sanctions || {}).length,
    }
    if (JSON.stringify(counts) !== JSON.stringify(manifest.counts)) {
      throw new Error(`Restored counts differ from manifest: ${JSON.stringify({ expected: manifest.counts, actual: counts })}`)
    }
    return { restoredDir, counts }
  } finally {
    await rm(restoredDir, { recursive: true, force: true })
  }
}

async function verifyPostgresBackup() {
  const dumpPath = path.join(backupPath, manifest.dump)
  const dump = await readFile(dumpPath)
  if (dump.byteLength !== manifest.bytes || sha256(dump) !== manifest.sha256) throw new Error('Postgres backup checksum mismatch.')
  const restoreUrl = process.env.RESTORE_DATABASE_URL
  if (!restoreUrl) {
    return { restoreSkipped: true, reason: 'RESTORE_DATABASE_URL is not set; checksum verification passed.' }
  }
  if (restoreUrl === process.env.DATABASE_URL) throw new Error('RESTORE_DATABASE_URL must point at a scratch database, not the source database.')
  const restore = spawnSync('pg_restore', ['--clean', '--if-exists', '--no-owner', '--dbname', restoreUrl, dumpPath], {
    encoding: 'utf8',
    env: process.env,
  })
  if (restore.status !== 0) throw new Error(`pg_restore failed: ${restore.stderr || restore.stdout}`)
  const probe = spawnSync('psql', [restoreUrl, '--no-psqlrc', '--tuples-only', '--command', "SELECT COUNT(*) FROM app_users; SELECT COUNT(*) FROM user_saves; SELECT COUNT(*) FROM moderation_reports;"], {
    encoding: 'utf8',
    env: process.env,
  })
  if (probe.status !== 0) throw new Error(`Restored database validation failed: ${probe.stderr || probe.stdout}`)
  return { restoreSkipped: false, tableCounts: probe.stdout.trim().split(/\s+/).filter(Boolean).map(Number) }
}

const result = manifest.storage === 'postgres'
  ? await verifyPostgresBackup()
  : await verifyFileBackup()
console.log(JSON.stringify({
  ok: true,
  storage: manifest.storage,
  backupPath,
  verifiedFiles: manifest.storage === 'file' ? manifest.files?.length ?? 0 : 1,
  ...result,
}, null, 2))
