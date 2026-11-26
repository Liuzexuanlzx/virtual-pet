import { readFile } from 'node:fs/promises'
import { Pool } from 'pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is required to migrate the account database.')
  process.exit(1)
}

const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8')
const pool = new Pool({ connectionString, max: 1 })
try {
  await pool.query(schema)
  console.log('Account schema is up to date.')
} finally {
  await pool.end()
}
