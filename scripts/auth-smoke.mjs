import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { WebSocket } from 'ws'

const port = 18987
const baseUrl = `http://127.0.0.1:${port}`
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'virtual-pet-auth-'))
const childEnv = {
  ...process.env,
  NODE_ENV: 'test',
  WORLD_SERVER_PORT: String(port),
  AUTH_DATA_DIR: dataDir,
  AUTH_DEV_MODE: 'true',
  AUTH_SECRET: 'auth-smoke-secret-that-is-long-enough',
  AUTH_PUBLIC_ORIGIN: baseUrl,
  AUTH_REQUIRED_FOR_WORLD: 'true',
  GITHUB_CLIENT_ID: 'smoke-client-id',
  GITHUB_CLIENT_SECRET: 'smoke-client-secret',
  GITHUB_REDIRECT_URI: `${baseUrl}/api/auth/github/callback`,
}
let server
let serverOutput = ''
let serverExit = Promise.resolve()
function startServer() {
  serverOutput = ''
  server = spawn(process.execPath, ['server/world-server.mjs'], {
    cwd: process.cwd(),
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  serverExit = new Promise(resolve => server.once('exit', resolve))
  server.stdout.on('data', chunk => { serverOutput += String(chunk) })
  server.stderr.on('data', chunk => { serverOutput += String(chunk) })
}
async function stopServer() {
  if (!server || server.exitCode !== null) return
  server.kill('SIGTERM')
  await Promise.race([serverExit, new Promise(resolve => setTimeout(resolve, 2000))])
}
startServer()

async function waitForHealth() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/health`)
      if (response.ok) return response.json()
    } catch { /* server is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error(`World server did not start.\n${serverOutput}`)
}

function cookiesFrom(response) {
  const values = response.headers.getSetCookie?.() || [response.headers.get('set-cookie') || '']
  return values.filter(Boolean).map(value => value.split(';')[0]).join('; ')
}

async function request(pathname, options = {}, cookie = '') {
  const headers = new Headers(options.headers || {})
  if (cookie) headers.set('cookie', cookie)
  if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  return fetch(`${baseUrl}${pathname}`, { ...options, headers, redirect: options.redirect || 'manual' })
}

async function jsonBody(response) {
  return response.json()
}

try {
  const health = await waitForHealth()
  if (health.auth?.storage !== 'file' || health.auth?.emailEnabled !== true) throw new Error(`Unexpected auth health: ${JSON.stringify(health.auth)}`)

  const githubStart = await request('/api/auth/github/start?returnTo=/settings', {}, '')
  if (githubStart.status !== 302 || !githubStart.headers.get('location')?.startsWith('https://github.com/login/oauth/authorize')) {
    throw new Error(`GitHub OAuth start failed: ${githubStart.status} ${githubStart.headers.get('location') || ''}`)
  }
  if (!cookiesFrom(githubStart).includes('vp_oauth_state=')) throw new Error('GitHub OAuth state cookie was not set.')

  const magicResponse = await request('/api/auth/magic-link', {
    method: 'POST',
    body: JSON.stringify({ email: 'smoke@example.com', returnTo: '/settings' }),
  })
  const magic = await jsonBody(magicResponse)
  if (!magicResponse.ok || !magic.devLink) throw new Error(`Magic-link request failed: ${JSON.stringify(magic)}`)
  const magicUrl = new URL(magic.devLink)
  if (!magicUrl.searchParams.get('token')) throw new Error('Magic link did not contain a token.')

  const verifyResponse = await request(`${magicUrl.pathname}${magicUrl.search}`, { redirect: 'manual' })
  if (verifyResponse.status !== 302) throw new Error(`Magic-link verify returned ${verifyResponse.status}`)
  const sessionCookie = cookiesFrom(verifyResponse)
  const rawSessionCookies = verifyResponse.headers.getSetCookie?.() || [verifyResponse.headers.get('set-cookie') || '']
  if (!sessionCookie.includes('vp_session=')) throw new Error('Session cookie was not set.')
  if (!rawSessionCookies.some(value => value.includes('Max-Age=2592000'))) throw new Error('Session cookie has an invalid lifetime.')

  const sessionResponse = await request('/api/auth/session', {}, sessionCookie)
  const session = await jsonBody(sessionResponse)
  if (!session.authenticated || session.user.email !== 'smoke@example.com' || !session.csrfToken) throw new Error(`Session failed: ${JSON.stringify(session)}`)
  const csrf = session.csrfToken

  const anonymousSocket = new WebSocket(`${baseUrl.replace('http', 'ws')}/world`)
  let anonymousRejected = false
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Anonymous WebSocket was not rejected.')), 3000)
    const finish = () => { clearTimeout(timer); resolve() }
    anonymousSocket.once('open', () => { clearTimeout(timer); anonymousSocket.close(); reject(new Error('Anonymous WebSocket unexpectedly opened.')) })
    anonymousSocket.once('error', () => { anonymousRejected = true; finish() })
    anonymousSocket.once('close', () => { if (!anonymousRejected) finish() })
  })

  const ticketResponse = await request('/api/auth/ws-ticket', {}, sessionCookie)
  const ticket = await jsonBody(ticketResponse)
  if (!ticketResponse.ok || !ticket.ticket || ticket.sessionId !== `account-${session.user.id}`) throw new Error(`WS ticket failed: ${JSON.stringify(ticket)}`)

  const socket = new WebSocket(`${baseUrl.replace('http', 'ws')}/world?ticket=${encodeURIComponent(ticket.ticket)}`)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Authenticated WebSocket did not open.')), 3000)
    socket.once('open', () => { clearTimeout(timer); resolve() })
    socket.once('error', error => { clearTimeout(timer); reject(error) })
  })
  let authenticatedSocketClosed = false
  let authenticatedSocketCloseCode = 0
  const socketClosedPromise = new Promise(resolve => socket.once('close', code => { authenticatedSocketClosed = true; authenticatedSocketCloseCode = code; resolve() }))

  const now = Date.now()
  const saveState = {
    version: 4,
    fullness: 64,
    energy: 70,
    lastFedAt: now,
    lastSeenAt: now,
    retention: {
      firstVisitAt: now - 2 * 24 * 60 * 60 * 1000,
      lastVisitAt: now,
      visitDays: 3,
      milestones: { day1: true, day3: true, day7: false },
      keepsakes: ['first-hello', 'three-day-ribbon'],
    },
    custom: { name: 'Smoke Pet', species: 'Chubby', color: '#e8e4de', accessory: 'None', accessoryPos: { x: 0, y: 0.2 }, traits: [50, 50, 50, 50] },
    memories: [],
    room: [],
  }
  const meadowTrail = {
    version: 1,
    step: 3,
    run: 2,
    startedAt: 1_700_000_000_000,
    updatedAt: 1_700_000_600_000,
    completedAt: 1_700_000_600_000,
    rewardMemoryId: 'meadow-trail-smoke-memory',
  }
  const worldState = { discovery: ['plaza', 'quiet-rest'], blockedPlayers: [], playerName: 'Smoke', allowPetting: false, meadowTrail }
  const firstSaveResponse = await request('/api/save', {
    method: 'PUT',
    headers: { 'x-csrf-token': csrf },
    body: JSON.stringify({ state: saveState, world: { ...worldState, discovery: ['plaza'], allowPetting: true }, revision: 0 }),
  }, sessionCookie)
  const firstSave = await jsonBody(firstSaveResponse)
  if (!firstSaveResponse.ok || firstSave.revision !== 1) throw new Error(`First cloud save failed: ${JSON.stringify(firstSave)}`)

  const secondSaveResponse = await request('/api/save', {
    method: 'PUT',
    headers: { 'x-csrf-token': csrf },
    body: JSON.stringify({ state: { ...saveState, energy: 42 }, world: worldState, revision: 1 }),
  }, sessionCookie)
  const secondSave = await jsonBody(secondSaveResponse)
  if (!secondSaveResponse.ok || secondSave.revision !== 2) throw new Error(`Second cloud save failed: ${JSON.stringify(secondSave)}`)

  const conflictResponse = await request('/api/save', {
    method: 'PUT',
    headers: { 'x-csrf-token': csrf },
    body: JSON.stringify({ state: saveState, world: {}, revision: 1 }),
  }, sessionCookie)
  const conflict = await jsonBody(conflictResponse)
  if (conflictResponse.status !== 409 || conflict.code !== 'save-conflict' || conflict.currentRevision !== 2) throw new Error(`Save conflict contract failed: ${JSON.stringify(conflict)}`)

  const resolveResponse = await request('/api/save', {
    method: 'PUT',
    headers: { 'x-csrf-token': csrf },
    body: JSON.stringify({ state: { ...saveState, energy: 77 }, world: worldState, revision: conflict.currentRevision }),
  }, sessionCookie)
  const resolved = await jsonBody(resolveResponse)
  if (!resolveResponse.ok || resolved.revision !== 3) throw new Error(`Conflict resolution failed: ${JSON.stringify(resolved)}`)

  const savedResponse = await request('/api/save', {}, sessionCookie)
  const saved = await jsonBody(savedResponse)
  if (!savedResponse.ok || saved.revision !== 3 || saved.state.energy !== 77 || saved.state.retention?.visitDays !== 3 || saved.state.retention?.keepsakes?.length !== 2 || saved.world.discovery.length !== 2 || saved.world.meadowTrail?.step !== 3 || saved.world.meadowTrail?.rewardMemoryId !== meadowTrail.rewardMemoryId) {
    throw new Error(`Cloud save read failed: ${JSON.stringify(saved)}`)
  }

  const exportResponse = await request('/api/account/export', {}, sessionCookie)
  const exported = await jsonBody(exportResponse)
  if (!exportResponse.ok || exported.account.user.email !== 'smoke@example.com' || exported.account.save.revision !== 3) throw new Error('Account export failed.')

  const reportResponse = await request('/api/reports', {
    method: 'POST',
    headers: { 'x-csrf-token': csrf },
    body: JSON.stringify({ targetName: 'Reported Resident', zoneId: 'plaza', reason: 'automated acceptance report' }),
  }, sessionCookie)
  const report = await jsonBody(reportResponse)
  if (reportResponse.status !== 201 || !report.ok || !report.reportId) throw new Error(`Server report evidence failed: ${JSON.stringify(report)}`)

  const logoutResponse = await request('/api/auth/logout', { method: 'POST', headers: { 'x-csrf-token': csrf } }, sessionCookie)
  if (!logoutResponse.ok) throw new Error(`Logout failed with ${logoutResponse.status}`)
  await Promise.race([socketClosedPromise, new Promise((_, reject) => setTimeout(() => reject(new Error('Revoked account WebSocket stayed open.')), 3000))])
  if (!authenticatedSocketClosed || authenticatedSocketCloseCode !== 4001) throw new Error(`Unexpected socket close: ${authenticatedSocketCloseCode}`)
  const afterLogout = await jsonBody(await request('/api/auth/session', {}, sessionCookie))
  if (afterLogout.authenticated) throw new Error('Session remained authenticated after logout.')

  await stopServer()
  startServer()
  await waitForHealth()
  const restartMagicResponse = await request('/api/auth/magic-link', {
    method: 'POST',
    body: JSON.stringify({ email: 'smoke@example.com', returnTo: '/settings' }),
  })
  const restartMagic = await jsonBody(restartMagicResponse)
  const restartLink = new URL(restartMagic.devLink)
  const restartVerify = await request(`${restartLink.pathname}${restartLink.search}`, { redirect: 'manual' })
  const restartCookie = cookiesFrom(restartVerify)
  const persistedResponse = await request('/api/save', {}, restartCookie)
  const persisted = await jsonBody(persistedResponse)
  if (!persistedResponse.ok || persisted.revision !== 3 || persisted.state.energy !== 77 || persisted.state.retention?.keepsakes?.[1] !== 'three-day-ribbon' || persisted.world.meadowTrail?.step !== 3 || persisted.world.meadowTrail?.run !== 2) {
    throw new Error(`Cloud save did not survive restart: ${JSON.stringify(persisted)}`)
  }

  console.log(JSON.stringify({
    ok: true,
    storage: health.auth.storage,
    githubStartRedirect: true,
    anonymousWorldRejected: anonymousRejected,
    providers: session.providers,
    authenticatedWebSocket: true,
    saveRevisions: [firstSave.revision, secondSave.revision, resolved.revision],
    conflictStatus: conflictResponse.status,
    conflictResolvedRevision: resolved.revision,
    exportUser: exported.account.user.email,
    serverReportAccepted: true,
    logoutClearedSession: true,
    logoutClosedWebSocket: true,
    meadowTrailRevision: persisted.world.meadowTrail.step,
    persistedAcrossRestart: true,
    dataDir,
  }, null, 2))
} catch (error) {
  console.error(serverOutput)
  throw error
} finally {
  await stopServer()
  await rm(dataDir, { recursive: true, force: true })
}
