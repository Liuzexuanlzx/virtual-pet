import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { DOODLE_LIMIT, HABITAT_DOODLE_LIMIT } from './shared-doodles.mjs'
import { REPORT_STATUSES, createModerationReport, createModerationSanction, moderationReportIsOpen, publicModerationReport, sanctionIsActive } from './moderation.mjs'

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
    sharedDoodles: {},
    audits: [],
    reports: {},
    sanctions: {},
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
    sharedDoodles: raw.sharedDoodles && typeof raw.sharedDoodles === 'object' ? raw.sharedDoodles : {},
    audits: Array.isArray(raw.audits) ? raw.audits.slice(-2000) : [],
    reports: raw.reports && typeof raw.reports === 'object' ? raw.reports : {},
    sanctions: raw.sanctions && typeof raw.sanctions === 'object' ? raw.sanctions : {},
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
      if (error?.code !== 'ENOENT') throw new Error(`Cannot read auth store: ${error.message}`, { cause: error })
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
    delete this.data.sharedDoodles[userId]
    delete this.data.users[userId]
    this.data.audits = this.data.audits.filter(item => item.userId !== userId)
    for (const report of Object.values(this.data.reports)) {
      if (report.reporterUserId === userId) {
        report.reporterUserId = null
        report.reporterName = 'Deleted account'
        report.updatedAt = Date.now()
      }
    }
    await this.persist()
  }

  async exportUser(userId) {
    const user = this.data.users[userId]
    if (!user) return null
    return {
      user: publicUser(user),
      providers: await this.providersForUser(userId),
      sharedDoodles: Object.values(this.data.sharedDoodles[userId] ?? {}).map(item => item.drawing),
      save: this.data.saves[userId] ? structuredClone(this.data.saves[userId]) : null,
      reports: (await this.listReports({ reporterUserId: userId, limit: 500 })).map(publicModerationReport),
    }
  }

  async audit(userId, action, metadata = {}) {
    this.data.audits.push({ userId, action, metadata, at: Date.now() })
    if (this.data.audits.length > 2000) this.data.audits = this.data.audits.slice(-2000)
    await this.persist()
  }

  listSharedDoodles(sceneId) {
    return Object.values(this.data.sharedDoodles).flatMap(Object.values)
      .filter(item => item.drawing.worldZoneId === sceneId)
      .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, HABITAT_DOODLE_LIMIT)
      .map(item => item.drawing)
  }

  async writeSharedDoodle(userId, id, drawing) {
    if (!this.data.users[userId]) return 'account'
    const items = this.data.sharedDoodles[userId] ??= Object.create(null)
    if (drawing && !Object.hasOwn(items, id) && Object.keys(items).length >= DOODLE_LIMIT) return 'account'
    if (drawing && items[id]?.drawing?.worldZoneId !== drawing.worldZoneId &&
      this.listSharedDoodles(drawing.worldZoneId).length >= HABITAT_DOODLE_LIMIT) return 'scene'
    if (drawing) items[id] = { drawing, updatedAt: Date.now() }
    else delete items[id]
    await this.persist()
    return 'ok'
  }

  async createReport(input) {
    const report = createModerationReport(input)
    this.data.reports[report.id] = report
    await this.persist()
    return structuredClone(report)
  }

  async listReports({ status = null, reporterUserId = null, targetKey = null, limit = 100 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100))
    return Object.values(this.data.reports)
      .filter(report => !status || report.status === status)
      .filter(report => !reporterUserId || report.reporterUserId === reporterUserId)
      .filter(report => !targetKey || report.targetKey === targetKey)
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, safeLimit)
      .map(report => structuredClone(report))
  }

  async getReport(reportId) {
    const report = this.data.reports[reportId]
    return report ? structuredClone(report) : null
  }

  async updateReport(reportId, patch = {}) {
    const report = this.data.reports[reportId]
    if (!report) return null
    if (REPORT_STATUSES.has(patch.status)) report.status = patch.status
    if (Array.isArray(patch.actions)) report.actions = patch.actions.slice(-100)
    if (patch.appeal && typeof patch.appeal === 'object') report.appeal = structuredClone(patch.appeal)
    if (typeof patch.note === 'string' && patch.note.trim()) {
      report.actions = [...report.actions.slice(-99), { type: 'note', note: patch.note.trim().slice(0, 500), at: Date.now() }]
    }
    report.updatedAt = Date.now()
    await this.persist()
    return structuredClone(report)
  }

  async createSanction(input) {
    const sanction = createModerationSanction(input)
    this.data.sanctions[sanction.id] = sanction
    await this.persist()
    return structuredClone(sanction)
  }

  async listSanctions({ activeOnly = false, limit = 200 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200))
    return Object.values(this.data.sanctions)
      .filter(sanction => !activeOnly || sanctionIsActive(sanction))
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, safeLimit)
      .map(sanction => structuredClone(sanction))
  }

  async revokeSanction(sanctionId, revokedBy, note = '') {
    const sanction = this.data.sanctions[sanctionId]
    if (!sanction) return null
    sanction.revokedAt = Date.now()
    sanction.revokedBy = revokedBy || null
    sanction.revokeNote = String(note || '').trim().slice(0, 500)
    await this.persist()
    return structuredClone(sanction)
  }

  async activeSanctionsForTarget(targetKey) {
    return Object.values(this.data.sanctions)
      .filter(sanction => sanction.targetKey === targetKey && sanctionIsActive(sanction))
      .map(sanction => structuredClone(sanction))
  }

  async cleanup() {
    const now = Date.now()
    const retentionCutoff = now - 180 * 24 * 60 * 60 * 1000
    for (const [reportId, report] of Object.entries(this.data.reports)) {
      if (!moderationReportIsOpen(report) && report.updatedAt < retentionCutoff) delete this.data.reports[reportId]
    }
    for (const [sanctionId, sanction] of Object.entries(this.data.sanctions)) {
      if (sanction.createdAt < retentionCutoff && !sanctionIsActive(sanction, now)) delete this.data.sanctions[sanctionId]
    }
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
      reports: Object.values(this.data.reports).filter(report => report.status === 'open').length,
      sanctions: Object.values(this.data.sanctions).filter(sanction => sanctionIsActive(sanction)).length,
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
function fromDbReport(row) {
  if (!row) return null
  return {
    id: row.id,
    reporterUserId: row.reporter_user_id,
    reporterName: row.reporter_name,
    targetName: row.target_name,
    targetKey: row.target_key,
    zoneId: row.zone_id,
    reason: row.reason,
    status: row.status,
    evidence: row.evidence || {},
    actions: Array.isArray(row.actions) ? row.actions : [],
    appeal: row.appeal || null,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  }
}

function fromDbSanction(row) {
  if (!row) return null
  return {
    id: row.id,
    targetName: row.target_name,
    targetKey: row.target_key,
    type: row.type,
    reason: row.reason,
    reportId: row.report_id,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).getTime(),
    expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).getTime() : null,
    revokedBy: row.revoked_by,
    revokeNote: row.revoke_note || '',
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
      sharedDoodles: (await this.pool.query('SELECT drawing FROM shared_doodles WHERE user_id = $1', [userId])).rows.map(row => row.drawing),
      reports: (await this.listReports({ reporterUserId: userId, limit: 500 })).map(publicModerationReport),
    }
  }

  async audit(userId, action, metadata = {}) {
    await this.pool.query('INSERT INTO audit_log (user_id, action, metadata) VALUES ($1, $2, $3)', [userId, action, metadata])
  }

  async listSharedDoodles(sceneId) {
    const result = await this.pool.query(
      "SELECT drawing FROM shared_doodles WHERE drawing->>'worldZoneId' = $1 ORDER BY updated_at DESC, user_id, doodle_id LIMIT $2",
      [sceneId, HABITAT_DOODLE_LIMIT],
    )
    return result.rows.map(row => row.drawing)
  }

  async writeSharedDoodle(userId, id, drawing) {
    if (!drawing) {
      await this.pool.query('DELETE FROM shared_doodles WHERE user_id = $1 AND doodle_id = $2', [userId, id])
      return 'ok'
    }
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT id FROM app_users WHERE id = $1 FOR UPDATE', [userId])
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), 12429)', [drawing.worldZoneId])
      const scene = await client.query(
        "SELECT COUNT(*)::int AS count FROM shared_doodles WHERE drawing->>'worldZoneId' = $1 AND (user_id, doodle_id) <> ($2, $3)",
        [drawing.worldZoneId, userId, id],
      )
      if (scene.rows[0].count >= HABITAT_DOODLE_LIMIT) {
        await client.query('ROLLBACK')
        return 'scene'
      }
      const result = await client.query(
        `INSERT INTO shared_doodles (user_id, doodle_id, drawing)
         SELECT $1, $2, $3 WHERE EXISTS (SELECT 1 FROM shared_doodles WHERE user_id = $1 AND doodle_id = $2)
          OR (SELECT COUNT(*) FROM shared_doodles WHERE user_id = $1) < $4
         ON CONFLICT (user_id, doodle_id) DO UPDATE SET drawing = $3, updated_at = NOW()`,
        [userId, id, drawing, DOODLE_LIMIT],
      )
      await client.query('COMMIT')
      return result.rowCount > 0 ? 'ok' : 'account'
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async createReport(input) {
    const report = createModerationReport(input)
    const result = await this.pool.query(
      `INSERT INTO moderation_reports
       (id, reporter_user_id, reporter_name, target_name, target_key, zone_id, reason, status, evidence, actions, appeal, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [report.id, report.reporterUserId, report.reporterName, report.targetName, report.targetKey, report.zoneId, report.reason,
        report.status, report.evidence, report.actions, report.appeal, new Date(report.createdAt), new Date(report.updatedAt)],
    )
    return fromDbReport(result.rows[0])
  }

  async listReports({ status = null, reporterUserId = null, targetKey = null, limit = 100 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100))
    const conditions = []
    const values = []
    if (status) { values.push(status); conditions.push(`status = $${values.length}`) }
    if (reporterUserId) { values.push(reporterUserId); conditions.push(`reporter_user_id = $${values.length}`) }
    if (targetKey) { values.push(targetKey); conditions.push(`target_key = $${values.length}`) }
    values.push(safeLimit)
    const result = await this.pool.query(
      `SELECT * FROM moderation_reports
       ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       ORDER BY created_at DESC LIMIT $${values.length}`,
      values,
    )
    return result.rows.map(fromDbReport)
  }

  async getReport(reportId) {
    const result = await this.pool.query('SELECT * FROM moderation_reports WHERE id = $1', [reportId])
    return fromDbReport(result.rows[0])
  }

  async updateReport(reportId, patch = {}) {
    const current = await this.getReport(reportId)
    if (!current) return null
    const status = REPORT_STATUSES.has(patch.status) ? patch.status : current.status
    let actions = Array.isArray(patch.actions) ? patch.actions.slice(-100) : current.actions
    if (typeof patch.note === 'string' && patch.note.trim()) {
      actions = [...actions.slice(-99), { type: 'note', note: patch.note.trim().slice(0, 500), at: Date.now() }]
    }
    const appeal = patch.appeal && typeof patch.appeal === 'object' ? patch.appeal : current.appeal
    const result = await this.pool.query(
      `UPDATE moderation_reports SET status = $2, actions = $3, appeal = $4, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [reportId, status, actions, appeal],
    )
    return fromDbReport(result.rows[0])
  }

  async createSanction(input) {
    const sanction = createModerationSanction(input)
    const result = await this.pool.query(
      `INSERT INTO moderation_sanctions
       (id, target_name, target_key, type, reason, report_id, created_by, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [sanction.id, sanction.targetName, sanction.targetKey, sanction.type, sanction.reason, sanction.reportId,
        sanction.createdBy, sanction.expiresAt ? new Date(sanction.expiresAt) : null, new Date(sanction.createdAt)],
    )
    return fromDbSanction(result.rows[0])
  }

  async listSanctions({ activeOnly = false, limit = 200 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200))
    const result = await this.pool.query(
      `SELECT * FROM moderation_sanctions
       ${activeOnly ? 'WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())' : ''}
       ORDER BY created_at DESC LIMIT $1`,
      [safeLimit],
    )
    return result.rows.map(fromDbSanction)
  }

  async revokeSanction(sanctionId, revokedBy, note = '') {
    const result = await this.pool.query(
      `UPDATE moderation_sanctions
       SET revoked_at = NOW(), revoked_by = $2, revoke_note = $3
       WHERE id = $1 AND revoked_at IS NULL
       RETURNING *`,
      [sanctionId, revokedBy || null, String(note || '').trim().slice(0, 500)],
    )
    return fromDbSanction(result.rows[0])
  }

  async activeSanctionsForTarget(targetKey) {
    const result = await this.pool.query(
      `SELECT * FROM moderation_sanctions
       WHERE target_key = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC`,
      [targetKey],
    )
    return result.rows.map(fromDbSanction)
  }

  async cleanup() {
    await this.pool.query("DELETE FROM auth_tokens WHERE expires_at < NOW() - INTERVAL '1 day'")
    await this.pool.query("DELETE FROM auth_sessions WHERE expires_at < NOW() - INTERVAL '7 days'")
    await this.pool.query("DELETE FROM moderation_reports WHERE status <> 'open' AND updated_at < NOW() - INTERVAL '180 days'")
    await this.pool.query("DELETE FROM moderation_sanctions WHERE created_at < NOW() - INTERVAL '180 days' AND revoked_at IS NOT NULL")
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
