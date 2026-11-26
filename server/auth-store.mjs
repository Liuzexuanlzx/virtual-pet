import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url))

export class SaveConflictError extends Error {
  constructor(currentRevision, currentUpdatedAt) {
    super('The cloud save has changed on another device.')
    this.name = 'SaveConflictError'
    this.currentRevision = currentRevision
    this.currentUpdatedAt = currentUpdatedAt
  }
}

function emptyData() {
  return {
    version: 1,
    users: {},
    usersByEmail: {},
    sessions: {},
    tokens: {},
    oauthAccounts: {},
    saves: {},
    audits: [],
  }
}

function normalizeData(raw) {
  const base = emptyData()
  if (!raw || typeof raw !== 'object') return base
  return {
    ...base,
    ...raw,
    users: raw.users && typeof raw.users === 'object' ? raw.users : {},
    usersByEmail: raw.usersByEmail && typeof raw.usersByEmail === 'object' ? raw.usersByEmail : {},
    sessions: raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {},
    tokens: raw.tokens && typeof raw.tokens === 'object' ? raw.tokens : {},
    oauthAccounts: raw.oauthAccounts && typeof raw.oauthAccounts === 'object' ? raw.oauthAccounts : {},
    saves: raw.saves && typeof raw.saves === 'object' ? raw.saves : {},
    audits: Array.isArray(raw.audits) ? raw.audits.slice(-2000) : [],
  }
}

function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export class FileAuthStore {
  constructor({ dataDir }) {
    this.kind = 'file'
    this.dataDir = dataDir
    this.filePath = path.join(dataDir, 'auth-store.json')
    this.data = emptyData()
    this.writeQueue = Promise.resolve()
  }

  async init() {
    await mkdir(this.dataDir, { recursive: true })
    try {
      this.data = normalizeData(JSON.parse(await readFile(this.filePath, 'utf8')))
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error(`Cannot read auth store: ${error.message}`)
    }
  }

  async persist() {
    const payload = JSON.stringify(this.data)
    this.writeQueue = this.writeQueue.then(async () => {
      const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
      await writeFile(tempPath, payload, 'utf8')
      await rename(tempPath, this.filePath)
    })
    return this.writeQueue
  }

  async getOrCreateUserByEmail(email, profile = {}) {
    const normalized = email.trim().toLowerCase()
    const existingId = this.data.usersByEmail[normalized]
    const at = Date.now()
    if (existingId && this.data.users[existingId]) {
      const user = this.data.users[existingId]
      if (profile.displayName) user.displayName = profile.displayName
      if (profile.avatarUrl) user.avatarUrl = profile.avatarUrl
      user.updatedAt = at
      await this.persist()
      return publicUser(user)
    }
    const user = {
      id: randomUUID(),
      email: normalized,
      displayName: String(profile.displayName || normalized.split('@')[0] || 'Pet friend').slice(0, 80),
      avatarUrl: String(profile.avatarUrl || ''),
      createdAt: at,
      updatedAt: at,
    }
    this.data.users[user.id] = user
    this.data.usersByEmail[user.email] = user.id
    await this.persist()
    return publicUser(user)
  }

  async getUserById(userId) {
    return publicUser(this.data.users[userId])
  }

  async getUserByOAuth(provider, providerAccountId) {
    const userId = this.data.oauthAccounts[`${provider}:${providerAccountId}`]
    return userId ? this.getUserById(userId) : null
  }

  async linkOAuthAccount(provider, providerAccountId, userId) {
    if (!this.data.users[userId]) throw new Error('Cannot link OAuth to a missing user')
    this.data.oauthAccounts[`${provider}:${providerAccountId}`] = userId
    await this.persist()
  }

  async providersForUser(userId) {
    const providers = new Set(['email'])
    for (const [key, owner] of Object.entries(this.data.oauthAccounts)) {
      if (owner === userId) providers.add(key.split(':')[0])
    }
    return [...providers]
  }

  async createToken({ tokenHash, kind, email = null, userId = null, expiresAt, meta = {} }) {
    this.data.tokens[tokenHash] = {
      tokenHash,
      kind,
      email,
      userId,
      expiresAt,
      usedAt: null,
      meta,
      createdAt: Date.now(),
    }
    await this.persist()
  }

  async consumeToken(tokenHash, kind) {
    const token = this.data.tokens[tokenHash]
    if (!token || token.kind !== kind || token.usedAt || token.expiresAt <= Date.now()) return null
    token.usedAt = Date.now()
    await this.persist()
    return { ...token }
  }

  async createSession({ sessionHash, userId, csrfToken, expiresAt, userAgent = '', ipHash = '' }) {
    this.data.sessions[sessionHash] = {
      sessionHash,
      userId,
      csrfToken,
      expiresAt,
      userAgent: String(userAgent).slice(0, 240),
      ipHash: String(ipHash).slice(0, 96),
      createdAt: Date.now(),
      revokedAt: null,
    }
    await this.persist()
  }

  async getSession(sessionHash) {
    const session = this.data.sessions[sessionHash]
    if (!session || session.revokedAt || session.expiresAt <= Date.now()) return null
    const user = this.data.users[session.userId]
    if (!user) return null
    return { session: { ...session }, user: publicUser(user) }
  }

  async revokeSession(sessionHash) {
    const session = this.data.sessions[sessionHash]
    if (!session) return
    session.revokedAt = Date.now()
    await this.persist()
  }

  async revokeUserSessions(userId) {
    let changed = false
    for (const session of Object.values(this.data.sessions)) {
      if (session.userId === userId && !session.revokedAt) {
        session.revokedAt = Date.now()
        changed = true
      }
    }
    if (changed) await this.persist()
  }

  async getSave(userId) {
    const save = this.data.saves[userId]
    return save ? structuredClone(save) : null
  }

  async putSave(userId, state, world, expectedRevision = 0) {
    const current = this.data.saves[userId]
    if (current && Number(expectedRevision) !== current.revision) {
      throw new SaveConflictError(current.revision, current.updatedAt)
    }
    if (!current && Number(expectedRevision) !== 0) {
      throw new SaveConflictError(0, null)
    }
    const next = {
      userId,
      revision: (current?.revision || 0) + 1,
      state,
      world,
      updatedAt: Date.now(),
    }
    this.data.saves[userId] = next
    await this.persist()
    return structuredClone(next)
  }

  async deleteSave(userId) {
    if (!this.data.saves[userId]) return
    delete this.data.saves[userId]
    await this.persist()
  }

  async deleteUser(userId) {
    const user = this.data.users[userId]
    if (!user) return
    for (const [tokenHash, token] of Object.entries(this.data.tokens)) {
      if (token.userId === userId || token.email === user.email) delete this.data.tokens[tokenHash]
    }
    for (const [sessionHash, session] of Object.entries(this.data.sessions)) {
      if (session.userId === userId) delete this.data.sessions[sessionHash]
    }
    for (const [key, owner] of Object.entries(this.data.oauthAccounts)) {
      if (owner === userId) delete this.data.oauthAccounts[key]
    }
    delete this.data.saves[userId]
    delete this.data.usersByEmail[user.email]
    delete this.data.users[userId]
    this.data.audits = this.data.audits.filter(item => item.userId !== userId)
    await this.persist()
  }

  async exportUser(userId) {
    const user = this.data.users[userId]
    if (!user) return null
    return {
      user: publicUser(user),
      providers: await this.providersForUser(userId),
      save: this.data.saves[userId] ? structuredClone(this.data.saves[userId]) : null,
    }
  }

  async audit(userId, action, metadata = {}) {
    this.data.audits.push({ userId, action, metadata, at: Date.now() })
    if (this.data.audits.length > 2000) this.data.audits = this.data.audits.slice(-2000)
    await this.persist()
  }

  async cleanup() {
    const now = Date.now()
    let changed = false
    for (const [tokenHash, token] of Object.entries(this.data.tokens)) {
      if (token.expiresAt < now - 24 * 60 * 60 * 1000) {
        delete this.data.tokens[tokenHash]
        changed = true
      }
    }
    for (const [sessionHash, session] of Object.entries(this.data.sessions)) {
      if (session.expiresAt < now - 7 * 24 * 60 * 60 * 1000) {
        delete this.data.sessions[sessionHash]
        changed = true
      }
    }
    if (changed) await this.persist()
  }

  status() {
    return {
      storage: 'file',
      users: Object.keys(this.data.users).length,
      sessions: Object.values(this.data.sessions).filter(session => !session.revokedAt && session.expiresAt > Date.now()).length,
    }
  }

  async close() {}
}

function fromDbUser(row) {
  if (!row) return null
  return publicUser({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  })
}

function fromDbSave(row) {
  if (!row) return null
  return {
    userId: row.user_id,
    revision: Number(row.revision),
    state: row.state,
    world: row.world,
    updatedAt: new Date(row.updated_at).getTime(),
  }
}

export class PostgresAuthStore {
  constructor({ connectionString, autoMigrate = true, poolMax = 10 }) {
    this.kind = 'postgres'
    this.pool = new Pool({ connectionString, max: poolMax })
    this.autoMigrate = autoMigrate
  }

  async init() {
    await this.pool.query('SELECT 1')
    if (this.autoMigrate) await this.pool.query(await readFile(schemaPath, 'utf8'))
  }

  async getOrCreateUserByEmail(email, profile = {}) {
    const normalized = email.trim().toLowerCase()
    const providedDisplayName = String(profile.displayName || '').trim().slice(0, 80)
    const displayName = providedDisplayName || normalized.split('@')[0] || 'Pet friend'
    const result = await this.pool.query(
      `INSERT INTO app_users (id, email, display_name, avatar_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET
         display_name = COALESCE(NULLIF($5, ''), app_users.display_name),
         avatar_url = COALESCE(NULLIF(EXCLUDED.avatar_url, ''), app_users.avatar_url),
         updated_at = NOW()
       RETURNING *`,
      [randomUUID(), normalized, displayName, String(profile.avatarUrl || ''), providedDisplayName],
    )
    return fromDbUser(result.rows[0])
  }

  async getUserById(userId) {
    const result = await this.pool.query('SELECT * FROM app_users WHERE id = $1', [userId])
    return fromDbUser(result.rows[0])
  }

  async getUserByOAuth(provider, providerAccountId) {
    const result = await this.pool.query(
      `SELECT u.* FROM oauth_accounts a JOIN app_users u ON u.id = a.user_id
       WHERE a.provider = $1 AND a.provider_account_id = $2`,
      [provider, providerAccountId],
    )
    return fromDbUser(result.rows[0])
  }

  async linkOAuthAccount(provider, providerAccountId, userId) {
    await this.pool.query(
      `INSERT INTO oauth_accounts (provider, provider_account_id, user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (provider, provider_account_id) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         updated_at = NOW()`,
      [provider, providerAccountId, userId],
    )
  }

  async providersForUser(userId) {
    const result = await this.pool.query('SELECT provider FROM oauth_accounts WHERE user_id = $1', [userId])
    return ['email', ...new Set(result.rows.map(row => row.provider))]
  }

  async createToken({ tokenHash, kind, email = null, userId = null, expiresAt, meta = {} }) {
    await this.pool.query(
      `INSERT INTO auth_tokens (token_hash, kind, email, user_id, expires_at, meta)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tokenHash, kind, email, userId, new Date(expiresAt), meta],
    )
  }

  async consumeToken(tokenHash, kind) {
    const result = await this.pool.query(
      `UPDATE auth_tokens SET used_at = NOW()
       WHERE token_hash = $1 AND kind = $2 AND used_at IS NULL AND expires_at > NOW()
       RETURNING token_hash, kind, email, user_id, expires_at, meta, created_at`,
      [tokenHash, kind],
    )
    const row = result.rows[0]
    if (!row) return null
    return {
      tokenHash: row.token_hash,
      kind: row.kind,
      email: row.email,
      userId: row.user_id,
      expiresAt: new Date(row.expires_at).getTime(),
      meta: row.meta,
      createdAt: new Date(row.created_at).getTime(),
    }
  }

  async createSession({ sessionHash, userId, csrfToken, expiresAt, userAgent = '', ipHash = '' }) {
    await this.pool.query(
      `INSERT INTO auth_sessions
       (session_hash, user_id, csrf_token, expires_at, user_agent, ip_hash)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [sessionHash, userId, csrfToken, new Date(expiresAt), String(userAgent).slice(0, 240), String(ipHash).slice(0, 96)],
    )
  }

  async getSession(sessionHash) {
    const result = await this.pool.query(
      `SELECT s.session_hash, s.user_id, s.csrf_token, s.expires_at, s.created_at,
              u.id, u.email, u.display_name, u.avatar_url, u.created_at AS user_created_at, u.updated_at AS user_updated_at
       FROM auth_sessions s JOIN app_users u ON u.id = s.user_id
       WHERE s.session_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
      [sessionHash],
    )
    const row = result.rows[0]
    if (!row) return null
    return {
      session: {
        sessionHash: row.session_hash,
        userId: row.user_id,
        csrfToken: row.csrf_token,
        expiresAt: new Date(row.expires_at).getTime(),
        createdAt: new Date(row.created_at).getTime(),
        revokedAt: null,
      },
      user: publicUser({
        id: row.id,
        email: row.email,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        createdAt: new Date(row.user_created_at).getTime(),
        updatedAt: new Date(row.user_updated_at).getTime(),
      }),
    }
  }

  async revokeSession(sessionHash) {
    await this.pool.query('UPDATE auth_sessions SET revoked_at = NOW() WHERE session_hash = $1 AND revoked_at IS NULL', [sessionHash])
  }

  async revokeUserSessions(userId) {
    await this.pool.query('UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId])
  }

  async getSave(userId) {
    const result = await this.pool.query('SELECT * FROM user_saves WHERE user_id = $1', [userId])
    return fromDbSave(result.rows[0])
  }

  async putSave(userId, state, world, expectedRevision = 0) {
    let result
    if (Number(expectedRevision) === 0) {
      result = await this.pool.query(
        `INSERT INTO user_saves (user_id, revision, state, world)
         VALUES ($1, 1, $2, $3)
         ON CONFLICT (user_id) DO NOTHING
         RETURNING *`,
        [userId, state, world],
      )
    } else {
      result = await this.pool.query(
        `UPDATE user_saves SET revision = revision + 1, state = $2, world = $3, updated_at = NOW()
         WHERE user_id = $1 AND revision = $4
         RETURNING *`,
        [userId, state, world, expectedRevision],
      )
    }
    if (!result.rows[0]) {
      const current = await this.getSave(userId)
      throw new SaveConflictError(current?.revision || 0, current?.updatedAt || null)
    }
    return fromDbSave(result.rows[0])
  }

  async deleteSave(userId) {
    await this.pool.query('DELETE FROM user_saves WHERE user_id = $1', [userId])
  }

  async deleteUser(userId) {
    await this.pool.query('DELETE FROM app_users WHERE id = $1', [userId])
  }

  async exportUser(userId) {
    const user = await this.getUserById(userId)
    if (!user) return null
    return {
      user,
      providers: await this.providersForUser(userId),
      save: await this.getSave(userId),
    }
  }

  async audit(userId, action, metadata = {}) {
    await this.pool.query('INSERT INTO audit_log (user_id, action, metadata) VALUES ($1, $2, $3)', [userId, action, metadata])
  }

  async cleanup() {
    await this.pool.query("DELETE FROM auth_tokens WHERE expires_at < NOW() - INTERVAL '1 day'")
    await this.pool.query("DELETE FROM auth_sessions WHERE expires_at < NOW() - INTERVAL '7 days'")
  }

  status() {
    return { storage: 'postgres' }
  }

  async close() {
    await this.pool.end()
  }
}

export async function createAuthStore({ dataDir, connectionString, autoMigrate = true }) {
  if (connectionString) {
    const store = new PostgresAuthStore({ connectionString, autoMigrate })
    await store.init()
    return store
  }
  const store = new FileAuthStore({ dataDir })
  await store.init()
  return store
}
