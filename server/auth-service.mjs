import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { SaveConflictError } from './auth-store.mjs'
import { normalizePlayerName, publicModerationReport } from './moderation.mjs'
import { loadWorldCollisionAuthority } from './world-collision.mjs'
import { DOODLE_BODY_LIMIT, sharedDoodle } from './shared-doodles.mjs'

const doodleWorld = loadWorldCollisionAuthority()

const SESSION_COOKIE = 'vp_session'
const OAUTH_COOKIE = 'vp_oauth_state'
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const MAGIC_LINK_MAX_AGE_MS = 15 * 60 * 1000
const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000
const WS_TICKET_MAX_AGE_MS = 90 * 1000
const MAX_AUTH_BODY_BYTES = 32 * 1024
const MAX_SAVE_BODY_BYTES = 768 * 1024
const MAX_MAGIC_LINKS_PER_WINDOW = 6
const AUTH_WINDOW_MS = 15 * 60 * 1000

class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function getClientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return forwarded || req.socket?.remoteAddress || 'unknown'
}

function requestOrigin(req) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim()
  const protocol = forwardedProto || (req.socket?.encrypted ? 'https' : 'http')
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '127.0.0.1')
  return `${protocol}://${host}`
}

function safePath(value, fallback = '/settings') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback
  return value.slice(0, 240)
}

function parseCookies(req) {
  const cookies = {}
  for (const part of String(req.headers.cookie || '').split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    const name = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    if (name) cookies[name] = value
  }
  return cookies
}

function serializeCookie(name, value, { maxAge, secure, httpOnly = true }) {
  const parts = [`${name}=${value}`, 'Path=/', `Max-Age=${Math.max(0, Math.floor(maxAge / 1000))}`, 'SameSite=Lax']
  if (httpOnly) parts.push('HttpOnly')
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function base64Url(buffer) {
  return Buffer.from(buffer).toString('base64url')
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left))
  const b = Buffer.from(String(right))
  return a.length === b.length && timingSafeEqual(a, b)
}

async function readBody(req, maxBytes) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new HttpError(413, 'body-too-large', 'Request body is too large.')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return null
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'invalid-json', 'Request body must be valid JSON.')
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

function redirect(res, location, cookies = []) {
  const headers = { location, 'cache-control': 'no-store' }
  if (cookies.length) headers['set-cookie'] = cookies
  res.writeHead(302, headers)
  res.end()
}

function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'invalid-save', `${name} must be an object.`)
  return value
}

function validateSaveState(raw) {
  const state = requireObject(raw, 'state')
  if (state.version !== 4) throw new HttpError(400, 'invalid-save-version', 'Unsupported save version.')
  const custom = requireObject(state.custom, 'state.custom')
  if (typeof custom.name !== 'string' || !custom.name.trim() || custom.name.length > 24) {
    throw new HttpError(400, 'invalid-save-name', 'Companion name is invalid.')
  }
  if (!Array.isArray(state.memories) || state.memories.length > 500) throw new HttpError(400, 'invalid-save-memories', 'Memory list is invalid.')
  if (!Array.isArray(state.room) || state.room.length > 80) throw new HttpError(400, 'invalid-save-room', 'Room list is invalid.')
  const encoded = JSON.stringify(state)
  if (Buffer.byteLength(encoded) > MAX_SAVE_BODY_BYTES) throw new HttpError(413, 'save-too-large', 'Cloud save is too large.')
  return state
}

function validateSaveWorld(raw) {
  const world = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const discovery = Array.isArray(world.discovery)
    ? world.discovery.filter(value => typeof value === 'string').slice(0, 100)
    : []
  const blockedPlayers = Array.isArray(world.blockedPlayers)
    ? world.blockedPlayers.filter(value => typeof value === 'string').slice(0, 100)
    : []
  const trailStep = Number(world.meadowTrail?.step)
  const trailRun = Number(world.meadowTrail?.run)
  const meadowTrail = world.meadowTrail && typeof world.meadowTrail === 'object' && !Array.isArray(world.meadowTrail) && world.meadowTrail.version === 1
    ? {
        version: 1,
        step: [0, 1, 2, 3].includes(trailStep) ? trailStep : 0,
        run: Number.isSafeInteger(trailRun) && trailRun > 0 && trailRun <= 100_000 ? trailRun : 1,
        startedAt: Number.isFinite(Number(world.meadowTrail.startedAt)) && Number(world.meadowTrail.startedAt) > 0 ? Number(world.meadowTrail.startedAt) : null,
        updatedAt: Number.isFinite(Number(world.meadowTrail.updatedAt)) && Number(world.meadowTrail.updatedAt) > 0 ? Number(world.meadowTrail.updatedAt) : null,
        completedAt: Number.isFinite(Number(world.meadowTrail.completedAt)) && Number(world.meadowTrail.completedAt) > 0 ? Number(world.meadowTrail.completedAt) : null,
        rewardMemoryId: typeof world.meadowTrail.rewardMemoryId === 'string' ? world.meadowTrail.rewardMemoryId.slice(0, 96) : null,
      }
    : null
  return {
    discovery,
    blockedPlayers,
    playerName: typeof world.playerName === 'string' ? world.playerName.normalize('NFKC').trim().slice(0, 18) : '',
    allowPetting: world.allowPetting !== false,
    meadowTrail,
  }
}

function publicAccount(user, providers = ['email'], moderator = false) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    providers,
    moderator,
  }
}

function emailIsValid(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export async function createAuthService({ store, env = process.env, onSessionsRevoked = async () => undefined, onModerationAction = async () => undefined }) {
  const protectedMode = env.NODE_ENV === 'production'
  const devMode = env.AUTH_DEV_MODE === 'true' || (!protectedMode && env.AUTH_DEV_MODE !== 'false')
  const configuredSecret = env.AUTH_SECRET || env.SESSION_SECRET
  const authSecret = configuredSecret || randomBytes(32).toString('hex')
  const cookieSecure = env.AUTH_COOKIE_SECURE === 'true' || protectedMode
  const resendApiKey = env.RESEND_API_KEY || ''
  const emailFrom = env.AUTH_EMAIL_FROM || 'Virtual Pet <login@example.com>'
  const githubClientId = env.GITHUB_CLIENT_ID || ''
  const githubClientSecret = env.GITHUB_CLIENT_SECRET || ''
  const githubRedirectUri = env.GITHUB_REDIRECT_URI || ''
  const publicOrigin = env.AUTH_PUBLIC_ORIGIN || env.PUBLIC_ORIGIN || ''
  const authRequiredForWorld = env.AUTH_REQUIRED_FOR_WORLD === 'true'
  const moderatorEmails = new Set(String(env.MODERATOR_EMAILS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean))
  const allowedOrigins = new Set(String(env.AUTH_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean))
  const magicLinkRate = new Map()
  const telemetry = {
    magicLinksRequested: 0,
    magicLinksVerified: 0,
    githubStarts: 0,
    githubVerified: 0,
    sessionsCreated: 0,
    sessionsRevoked: 0,
    saveReads: 0,
    saveWrites: 0,
    saveConflicts: 0,
    accountDeletes: 0,
    reportsReceived: 0,
    moderationActions: 0,
    moderationAppeals: 0,
    wsTickets: 0,
    rejectedOrigins: 0,
  }

  if (protectedMode && !configuredSecret) {
    throw new Error('AUTH_SECRET is required when NODE_ENV=production.')
  }
  if (protectedMode && !resendApiKey) {
    console.warn('[auth] RESEND_API_KEY is not set; email magic links are disabled in production.')
  }

  function protocolOrigin(req) {
    return publicOrigin || requestOrigin(req)
  }

  function isAllowedOrigin(req) {
    const origin = String(req.headers.origin || '')
    if (!origin) return true
    if (origin === requestOrigin(req) || origin === publicOrigin) return true
    return allowedOrigins.has(origin)
  }

  function hashToken(kind, token) {
    return createHmac('sha256', authSecret).update(`${kind}:${token}`).digest('hex')
  }

  function hashIp(req) {
    return hashToken('ip', getClientIp(req)).slice(0, 32)
  }
  function isModerator(user) {
    return Boolean(user?.email && moderatorEmails.has(String(user.email).toLowerCase()))
  }

  async function requireModerator(req) {
    const context = await requireAccount(req)
    if (!isModerator(context.user)) throw new HttpError(403, 'moderator-required', 'Moderator access is required.')
    return context
  }


  function rateLimit(key, limit, windowMs) {
    const now = Date.now()
    const current = magicLinkRate.get(key)
    if (!current || current.resetAt <= now) {
      magicLinkRate.set(key, { count: 1, resetAt: now + windowMs })
      return true
    }
    if (current.count >= limit) return false
    current.count += 1
    return true
  }

  function sessionCookie(token, maxAge = SESSION_MAX_AGE_MS) {
    return serializeCookie(SESSION_COOKIE, token, { maxAge, secure: cookieSecure })
  }

  function expiredSessionCookie() {
    return serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: cookieSecure })
  }

  async function currentSession(req) {
    const token = parseCookies(req)[SESSION_COOKIE]
    if (!token) return null
    return store.getSession(hashToken('session', token))
  }

  async function createSession(req, userId) {
    const token = randomBytes(32).toString('base64url')
    const csrfToken = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + SESSION_MAX_AGE_MS
    await store.createSession({
      sessionHash: hashToken('session', token),
      userId,
      csrfToken,
      expiresAt,
      userAgent: String(req.headers['user-agent'] || ''),
      ipHash: hashIp(req),
    })
    telemetry.sessionsCreated += 1
    return { token, csrfToken, expiresAt }
  }

  function requireCsrf(req, session) {
    const supplied = String(req.headers['x-csrf-token'] || '')
    if (!supplied || !safeEqual(supplied, session.csrfToken)) {
      throw new HttpError(403, 'csrf-invalid', 'A valid CSRF token is required.')
    }
  }

  async function requireAccount(req) {
    if (!isAllowedOrigin(req)) {
      telemetry.rejectedOrigins += 1
      throw new HttpError(403, 'origin-invalid', 'Cross-origin requests are not allowed.')
    }
    const context = await currentSession(req)
    if (!context) throw new HttpError(401, 'authentication-required', 'Sign in to use this account.')
    return context
  }

  async function sessionPayload(req) {
    const context = await currentSession(req)
    if (!context) {
      return {
        authenticated: false,
        user: null,
        csrfToken: '',
        providers: { email: devMode || Boolean(resendApiKey), github: Boolean(githubClientId && githubClientSecret) },
        authRequiredForWorld,
        devMode,
        sessionExpiresAt: null,
      }
    }
    return {
      authenticated: true,
      user: publicAccount(context.user, await store.providersForUser(context.user.id), isModerator(context.user)),
      csrfToken: context.session.csrfToken,
      providers: { email: devMode || Boolean(resendApiKey), github: Boolean(githubClientId && githubClientSecret) },
      authRequiredForWorld,
      devMode,
      sessionExpiresAt: context.session.expiresAt,
    }
  }

  async function sendMagicEmail(email, link) {
    if (!resendApiKey) throw new HttpError(503, 'email-not-configured', 'Email delivery is not configured.')
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${resendApiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [email],
        subject: 'Your Virtual Pet sign-in link',
        text: `Open this link to sign in to Virtual Pet. It expires in 15 minutes:\n\n${link}`,
        html: `<p>Open the link below to sign in to Virtual Pet.</p><p><a href="${escapeHtml(link)}">Sign in to Virtual Pet</a></p><p>This link expires in 15 minutes.</p>`,
      }),
    })
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300)
      throw new HttpError(502, 'email-delivery-failed', `Email delivery failed (${response.status}): ${detail}`)
    }
  }

  async function githubJson(pathname, accessToken) {
    const response = await fetch(`https://api.github.com${pathname}`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${accessToken}`,
        'user-agent': 'virtual-pet-auth',
        'x-github-api-version': '2022-11-28',
      },
    })
    if (!response.ok) throw new HttpError(502, 'github-error', 'GitHub account lookup failed.')
    return response.json()
  }

  function signWsTicket(userId, authSessionHash) {
    const payload = {
      sub: userId,
      sid: `account-${userId}`,
      ash: authSessionHash,
      exp: Date.now() + WS_TICKET_MAX_AGE_MS,
      jti: randomBytes(12).toString('base64url'),
    }
    const encoded = base64Url(JSON.stringify(payload))
    const signature = createHmac('sha256', authSecret).update(`ws:${encoded}`).digest('base64url')
    telemetry.wsTickets += 1
    return `${encoded}.${signature}`
  }

  function verifyWsTicket(token) {
    if (typeof token !== 'string' || !token.includes('.')) return null
    const [encoded, signature] = token.split('.')
    if (!encoded || !signature) return null
    const expected = createHmac('sha256', authSecret).update(`ws:${encoded}`).digest('base64url')
    if (!safeEqual(signature, expected)) return null
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
      if (!payload?.sub || typeof payload.sid !== 'string' || typeof payload.ash !== 'string' || payload.exp <= Date.now()) return null
      return { userId: payload.sub, sessionId: payload.sid, authSessionHash: payload.ash, expiresAt: payload.exp }
    } catch {
      return null
    }
  }

  async function handleHttp(req, res, pathname, url) {
    if (!pathname.startsWith('/api/')) return false
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'no-referrer')
    if (!isAllowedOrigin(req)) {
      telemetry.rejectedOrigins += 1
      sendJson(res, 403, { ok: false, code: 'origin-invalid', message: 'Cross-origin requests are not allowed.' })
      return true
    }

    try {
      if (pathname === '/api/auth/session' && req.method === 'GET') {
        sendJson(res, 200, await sessionPayload(req))
        return true
      }

      if (pathname === '/api/auth/magic-link' && req.method === 'POST') {
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        const email = String(body?.email || '').trim().toLowerCase()
        if (!emailIsValid(email)) throw new HttpError(400, 'invalid-email', 'Enter a valid email address.')
        if (!devMode && !resendApiKey) throw new HttpError(503, 'email-not-configured', 'Email sign-in is not configured.')
        const key = `magic:${getClientIp(req)}:${email}`
        if (!rateLimit(key, MAX_MAGIC_LINKS_PER_WINDOW, AUTH_WINDOW_MS)) {
          throw new HttpError(429, 'rate-limited', 'Too many sign-in links. Try again later.')
        }
        const token = randomBytes(32).toString('base64url')
        const expiresAt = Date.now() + MAGIC_LINK_MAX_AGE_MS
        await store.createToken({
          tokenHash: hashToken('magic', token),
          kind: 'magic',
          email,
          expiresAt,
          meta: { returnTo: safePath(body?.returnTo) },
        })
        telemetry.magicLinksRequested += 1
        const link = `${protocolOrigin(req)}/api/auth/magic-link/verify?token=${encodeURIComponent(token)}`
        if (devMode) {
          sendJson(res, 200, {
            ok: true,
            devMode: true,
            message: 'Development sign-in link created.',
            devLink: link,
          })
        } else {
          await sendMagicEmail(email, link)
          sendJson(res, 200, { ok: true, devMode: false, message: 'Check your inbox for a sign-in link.' })
        }
        return true
      }

      if (pathname === '/api/auth/magic-link/verify' && req.method === 'GET') {
        const token = String(url.searchParams.get('token') || '')
        if (!token) throw new HttpError(400, 'invalid-token', 'Sign-in token is missing.')
        const record = await store.consumeToken(hashToken('magic', token), 'magic')
        if (!record?.email) throw new HttpError(401, 'invalid-token', 'This sign-in link is invalid or expired.')
        const user = await store.getOrCreateUserByEmail(record.email)
        const session = await createSession(req, user.id)
        telemetry.magicLinksVerified += 1
        await store.audit(user.id, 'magic-link-login', { ipHash: hashIp(req) })
        redirect(res, safePath(record.meta?.returnTo), [sessionCookie(session.token)])
        return true
      }

      if (pathname === '/api/auth/github/start' && req.method === 'GET') {
        if (!githubClientId || !githubClientSecret) throw new HttpError(503, 'github-not-configured', 'GitHub sign-in is not configured.')
        const state = randomBytes(24).toString('base64url')
        const expiresAt = Date.now() + OAUTH_STATE_MAX_AGE_MS
        await store.createToken({
          tokenHash: hashToken('oauth-state', state),
          kind: 'oauth-state',
          expiresAt,
          meta: { returnTo: safePath(url.searchParams.get('returnTo')) },
        })
        telemetry.githubStarts += 1
        const callback = githubRedirectUri || `${protocolOrigin(req)}/api/auth/github/callback`
        const authUrl = new URL('https://github.com/login/oauth/authorize')
        authUrl.searchParams.set('client_id', githubClientId)
        authUrl.searchParams.set('redirect_uri', callback)
        authUrl.searchParams.set('scope', 'read:user user:email')
        authUrl.searchParams.set('state', state)
        const oauthCookie = serializeCookie(OAUTH_COOKIE, state, { maxAge: OAUTH_STATE_MAX_AGE_MS, secure: cookieSecure })
        redirect(res, authUrl.toString(), [oauthCookie])
        return true
      }

      if (pathname === '/api/auth/github/callback' && req.method === 'GET') {
        const state = String(url.searchParams.get('state') || '')
        const cookieState = parseCookies(req)[OAUTH_COOKIE]
        if (!state || !cookieState || !safeEqual(state, cookieState)) throw new HttpError(401, 'oauth-state-invalid', 'GitHub sign-in state is invalid.')
        const record = await store.consumeToken(hashToken('oauth-state', state), 'oauth-state')
        if (!record) throw new HttpError(401, 'oauth-state-expired', 'GitHub sign-in state is expired.')
        const code = String(url.searchParams.get('code') || '')
        if (!code) throw new HttpError(401, 'oauth-code-missing', 'GitHub did not return an authorization code.')
        const callback = githubRedirectUri || `${protocolOrigin(req)}/api/auth/github/callback`
        const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: githubClientId, client_secret: githubClientSecret, code, redirect_uri: callback }),
        })
        const tokenPayload = await tokenResponse.json()
        if (!tokenResponse.ok || !tokenPayload.access_token) throw new HttpError(502, 'github-token-error', 'GitHub could not complete sign-in.')
        const profile = await githubJson('/user', tokenPayload.access_token)
        const emails = await githubJson('/user/emails', tokenPayload.access_token)
        const verified = Array.isArray(emails)
          ? emails.find(item => item.primary && item.verified) || emails.find(item => item.verified)
          : null
        if (!verified?.email) throw new HttpError(403, 'github-email-unverified', 'GitHub must provide a verified email address.')
        let user = await store.getUserByOAuth('github', String(profile.id))
        if (!user) {
          user = await store.getOrCreateUserByEmail(verified.email, {
            displayName: profile.name || profile.login || verified.email.split('@')[0],
            avatarUrl: profile.avatar_url || '',
          })
          await store.linkOAuthAccount('github', String(profile.id), user.id)
        }
        const session = await createSession(req, user.id)
        telemetry.githubVerified += 1
        await store.audit(user.id, 'github-login', { ipHash: hashIp(req) })
        redirect(res, safePath(record.meta?.returnTo), [
          sessionCookie(session.token),
          serializeCookie(OAUTH_COOKIE, '', { maxAge: 0, secure: cookieSecure }),
        ])
        return true
      }

      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        await store.revokeSession(session.sessionHash)
        await onSessionsRevoked(user.id, session.sessionHash)
        telemetry.sessionsRevoked += 1
        res.setHeader('set-cookie', expiredSessionCookie())
        sendJson(res, 200, { ok: true })
        return true
      }

      if (pathname === '/api/auth/logout-all' && req.method === 'POST') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        await store.revokeUserSessions(user.id)
        await onSessionsRevoked(user.id, null)
        telemetry.sessionsRevoked += 1
        res.setHeader('set-cookie', expiredSessionCookie())
        sendJson(res, 200, { ok: true })
        return true
      }

      if (pathname === '/api/auth/ws-ticket' && req.method === 'GET') {
        const { session, user } = await requireAccount(req)
        sendJson(res, 200, { ok: true, ticket: signWsTicket(user.id, session.sessionHash), sessionId: `account-${user.id}`, expiresInMs: WS_TICKET_MAX_AGE_MS })
        return true
      }

      if (pathname === '/api/account/export' && req.method === 'GET') {
        const { user } = await requireAccount(req)
        sendJson(res, 200, { ok: true, exportedAt: new Date().toISOString(), account: await store.exportUser(user.id) })
        return true
      }

      if (pathname === '/api/account' && req.method === 'DELETE') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        if (body?.confirmation !== 'DELETE') throw new HttpError(400, 'confirmation-required', 'Type DELETE to confirm account deletion.')
        await store.deleteUser(user.id)
        await onSessionsRevoked(user.id, null)
        telemetry.accountDeletes += 1
        res.setHeader('set-cookie', expiredSessionCookie())
        sendJson(res, 200, { ok: true, deleted: true })
        return true
      }

      if (pathname === '/api/reports' && req.method === 'POST') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        const targetName = String(body?.targetName || '').normalize('NFKC').trim().slice(0, 80)
        const zoneId = String(body?.zoneId || '').trim().slice(0, 64)
        const targetSessionId = String(body?.targetSessionId || '').trim().slice(0, 64)
        const reason = String(body?.reason || '').trim().slice(0, 240)
        if (!targetName || !reason) throw new HttpError(400, 'invalid-report', 'A target and reason are required.')
        const report = await store.createReport({
          reporterUserId: user.id,
          reporterName: user.displayName,
          targetName,
          zoneId,
          reason,
          evidence: {
            source: 'in-world-selection',
            targetSessionId: targetSessionId || null,
            receivedAt: Date.now(),
            userAgentHash: hashToken('report-agent', String(req.headers['user-agent'] || '')).slice(0, 32),
          },
        })
        await store.audit(user.id, 'player-report', { reportId: report.id, targetName, zoneId, reason })
        telemetry.reportsReceived += 1
        sendJson(res, 201, { ok: true, reportId: report.id, status: report.status })
        return true
      }

      if (pathname === '/api/reports/mine' && req.method === 'GET') {
        const { user } = await requireAccount(req)
        const reports = await store.listReports({ reporterUserId: user.id, limit: 100 })
        const targetKey = normalizePlayerName(user.displayName)
        const appeals = targetKey ? await store.listReports({ targetKey, limit: 100 }) : []
        const merged = [...reports, ...appeals].filter((report, index, all) => all.findIndex(item => item.id === report.id) === index)
          .sort((left, right) => right.createdAt - left.createdAt)
          .map(publicModerationReport)
        sendJson(res, 200, { ok: true, reports: merged })
        return true
      }

      const appealMatch = pathname.match(/^\/api\/reports\/([0-9a-f-]{36})\/appeal$/)
      if (appealMatch && req.method === 'POST') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        const report = await store.getReport(appealMatch[1])
        if (!report) throw new HttpError(404, 'report-not-found', 'That report does not exist.')
        if (report.targetKey !== normalizePlayerName(user.displayName)) {
          throw new HttpError(403, 'appeal-not-allowed', 'Only the reported player can appeal this report.')
        }
        if (report.appeal) throw new HttpError(409, 'appeal-already-submitted', 'An appeal has already been submitted.')
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        const message = String(body?.message || '').trim().slice(0, 1000)
        if (message.length < 10) throw new HttpError(400, 'invalid-appeal', 'Appeal message must contain at least 10 characters.')
        const updated = await store.updateReport(report.id, {
          appeal: { message, submittedBy: user.id, submittedAt: Date.now(), status: 'pending' },
        })
        await store.audit(user.id, 'moderation-appeal', { reportId: report.id })
        telemetry.moderationAppeals += 1
        sendJson(res, 200, { ok: true, report: publicModerationReport(updated) })
        return true
      }

      if (pathname === '/api/moderation/queue' && req.method === 'GET') {
        await requireModerator(req)
        const status = url.searchParams.get('status') || 'open'
        const reports = await store.listReports({ status: status === 'all' ? null : status, limit: 200 })
        sendJson(res, 200, { ok: true, reports: reports.map(publicModerationReport) })
        return true
      }

      if (pathname === '/api/moderation/sanctions' && req.method === 'GET') {
        await requireModerator(req)
        const sanctions = await store.listSanctions({ limit: 300 })
        sendJson(res, 200, { ok: true, sanctions })
        return true
      }

      const moderationActionMatch = pathname.match(/^\/api\/moderation\/reports\/([0-9a-f-]{36})\/actions$/)
      if (moderationActionMatch && req.method === 'POST') {
        const { session, user } = await requireModerator(req)
        requireCsrf(req, session)
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        const report = await store.getReport(moderationActionMatch[1])
        if (!report) throw new HttpError(404, 'report-not-found', 'That report does not exist.')
        const action = String(body?.action || '')
        const note = String(body?.note || '').trim().slice(0, 500)
        const durationMinutes = Math.max(0, Math.min(525_600, Number(body?.durationMinutes) || 0))
        const allowed = new Set(['resolve', 'dismiss', 'reopen', 'mute', 'kick', 'ban'])
        if (!allowed.has(action)) throw new HttpError(400, 'invalid-moderation-action', 'Choose a valid moderation action.')
        let sanction = null
        if (action === 'mute' || action === 'ban') {
          sanction = await store.createSanction({
            targetName: report.targetName,
            type: action,
            reason: note || report.reason,
            reportId: report.id,
            createdBy: user.id,
            expiresAt: durationMinutes > 0 ? Date.now() + durationMinutes * 60_000 : null,
          })
        }
        const nextStatus = action === 'resolve' || action === 'dismiss'
          ? action === 'resolve' ? 'resolved' : 'dismissed'
          : action === 'reopen' ? 'open' : report.status
        const actionRecord = {
          type: action,
          note,
          moderatorName: user.displayName,
          sanctionId: sanction?.id || null,
          expiresAt: sanction?.expiresAt || null,
          at: Date.now(),
        }
        const updated = await store.updateReport(report.id, {
          status: nextStatus,
          actions: [...report.actions, actionRecord],
        })
        await store.audit(user.id, 'moderation-action', { reportId: report.id, action, sanctionId: sanction?.id || null })
        telemetry.moderationActions += 1
        await onModerationAction({ action, report: updated, sanction })
        sendJson(res, 200, { ok: true, report: publicModerationReport(updated), sanction })
        return true
      }

      const revokeSanctionMatch = pathname.match(/^\/api\/moderation\/sanctions\/([0-9a-f-]{36})\/revoke$/)
      if (revokeSanctionMatch && req.method === 'POST') {
        const { session, user } = await requireModerator(req)
        requireCsrf(req, session)
        const body = await readBody(req, MAX_AUTH_BODY_BYTES)
        const sanction = await store.revokeSanction(revokeSanctionMatch[1], user.id, String(body?.note || ''))
        if (!sanction) throw new HttpError(404, 'sanction-not-found', 'That sanction does not exist or was already revoked.')
        await store.audit(user.id, 'moderation-sanction-revoke', { sanctionId: sanction.id })
        await onModerationAction({ action: 'revoke-sanction', sanction })
        sendJson(res, 200, { ok: true, sanction })
        return true
      }

      if (pathname === '/api/shared-doodles' && req.method === 'GET') {
        const sceneId = url.searchParams.get('scene')
        if (!doodleWorld.isKnownZone(sceneId)) throw new HttpError(400, 'invalid-scene', 'Choose a Sunny Meadow landmark.')
        sendJson(res, 200, { animals: await store.listSharedDoodles(sceneId) })
        return true
      }

      const doodleMatch = pathname.match(/^\/api\/shared-doodles\/([a-z0-9][a-z0-9_-]{0,119})$/i)
      if (doodleMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        const localId = doodleMatch[1]
        const id = createHash('sha256').update(JSON.stringify([user.id, localId])).digest('hex')
        const drawing = req.method === 'PUT' ? sharedDoodle(await readBody(req, DOODLE_BODY_LIMIT), id, zone => doodleWorld.isKnownZone(zone)) : null
        if (req.method === 'PUT' && !drawing) throw new HttpError(400, 'invalid-doodle', 'This drawing could not be shared. Check its skeleton and use at most 4,000 pen points.')
        const result = await store.writeSharedDoodle(user.id, localId, drawing)
        if (result === 'scene') throw new HttpError(409, 'doodle-scene-full', 'This landmark is full. Choose another landmark or save your drawing privately.')
        if (result !== 'ok') throw new HttpError(409, 'doodle-limit', 'You can share up to 20 animals.')
        sendJson(res, 200, { ok: true })
        return true
      }

      if (pathname === '/api/save' && req.method === 'GET') {
        const { user } = await requireAccount(req)
        const save = await store.getSave(user.id)
        telemetry.saveReads += 1
        if (!save) {
          sendJson(res, 404, { ok: false, code: 'save-not-found', message: 'No cloud save exists yet.' })
        } else {
          sendJson(res, 200, { ok: true, revision: save.revision, state: save.state, world: save.world, updatedAt: save.updatedAt })
        }
        return true
      }

      if (pathname === '/api/save' && req.method === 'PUT') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        const body = await readBody(req, MAX_SAVE_BODY_BYTES + 32 * 1024)
        const state = validateSaveState(body?.state)
        const world = validateSaveWorld(body?.world)
        const expectedRevision = Number(body?.revision || 0)
        if (!Number.isInteger(expectedRevision) || expectedRevision < 0) throw new HttpError(400, 'invalid-revision', 'Save revision is invalid.')
        try {
          const save = await store.putSave(user.id, state, world, expectedRevision)
          telemetry.saveWrites += 1
          await store.audit(user.id, 'cloud-save-write', { revision: save.revision })
          sendJson(res, 200, { ok: true, revision: save.revision, updatedAt: save.updatedAt })
        } catch (error) {
          if (!(error instanceof SaveConflictError)) throw error
          telemetry.saveConflicts += 1
          sendJson(res, 409, {
            ok: false,
            code: 'save-conflict',
            message: error.message,
            currentRevision: error.currentRevision,
            currentUpdatedAt: error.currentUpdatedAt,
          })
        }
        return true
      }

      if (pathname === '/api/save' && req.method === 'DELETE') {
        const { session, user } = await requireAccount(req)
        requireCsrf(req, session)
        await store.deleteSave(user.id)
        await store.audit(user.id, 'cloud-save-delete')
        sendJson(res, 200, { ok: true, deleted: true })
        return true
      }

      sendJson(res, 404, { ok: false, code: 'not-found', message: 'API endpoint not found.' })
      return true
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(res, error.status, { ok: false, code: error.code, message: error.message })
      } else {
        console.error('[auth] request failed:', error?.message || error)
        sendJson(res, 500, { ok: false, code: 'internal-error', message: 'The account service could not complete that request.' })
      }
      return true
    }
  }

  function status() {
    return {
      ...store.status(),
      authRequiredForWorld,
      emailEnabled: devMode || Boolean(resendApiKey),
      githubEnabled: Boolean(githubClientId && githubClientSecret),
      moderationConfigured: moderatorEmails.size > 0,
      devMode,
      telemetry,
    }
  }

  return {
    handleHttp,
    currentSession,
    verifyWsTicket,
    status,
    authRequiredForWorld,
    getActiveSanctions: () => store.listSanctions({ activeOnly: true, limit: 500 }),
    close: () => store.close(),
    cleanup: () => store.cleanup(),
  }
}
