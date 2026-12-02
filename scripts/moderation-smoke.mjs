import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { WebSocket } from 'ws'

const port = Number(process.env.MODERATION_SMOKE_PORT || 18988)
const baseUrl = `http://127.0.0.1:${port}`
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'virtual-pet-moderation-'))
const env = {
  ...process.env,
  NODE_ENV: 'test',
  WORLD_SERVER_PORT: String(port),
  AUTH_DATA_DIR: dataDir,
  AUTH_DEV_MODE: 'true',
  AUTH_SECRET: 'moderation-smoke-secret-that-is-long-enough',
  AUTH_PUBLIC_ORIGIN: baseUrl,
  AUTH_REQUIRED_FOR_WORLD: 'true',
  MODERATOR_EMAILS: 'moderator@example.com',
}
let server
let output = ''
let exitPromise = Promise.resolve()

function startServer() {
  output = ''
  server = spawn(process.execPath, ['server/world-server.mjs'], {
    cwd: process.cwd(),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  exitPromise = new Promise(resolve => server.once('exit', resolve))
  server.stdout.on('data', chunk => { output += String(chunk) })
  server.stderr.on('data', chunk => { output += String(chunk) })
}

async function stopServer() {
  if (!server || server.exitCode !== null) return
  server.kill('SIGTERM')
  await Promise.race([exitPromise, new Promise(resolve => setTimeout(resolve, 2000))])
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/health`)
      if (response.ok) return response.json()
    } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error(`Moderation server did not start.\n${output}`)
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

async function json(response) {
  return response.json()
}

async function login(email) {
  const magicResponse = await request('/api/auth/magic-link', {
    method: 'POST',
    body: JSON.stringify({ email, returnTo: '/settings' }),
  })
  const magic = await json(magicResponse)
  if (!magic.devLink) throw new Error(`Magic link failed for ${email}: ${JSON.stringify(magic)}`)
  const url = new URL(magic.devLink)
  const verify = await request(`${url.pathname}${url.search}`, { redirect: 'manual' })
  const cookie = cookiesFrom(verify)
  const session = await json(await request('/api/auth/session', {}, cookie))
  if (!session.authenticated || !session.csrfToken) throw new Error(`Session failed for ${email}: ${JSON.stringify(session)}`)
  return { cookie, csrf: session.csrfToken, session }
}

async function openSocket(cookie, name) {
  const ticket = await json(await request('/api/auth/ws-ticket', {}, cookie))
  if (!ticket.ticket) throw new Error(`WS ticket failed: ${JSON.stringify(ticket)}`)
  const socket = new WebSocket(`${baseUrl.replace('http', 'ws')}/world?ticket=${encodeURIComponent(ticket.ticket)}`)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Authenticated socket did not open.')), 4000)
    socket.once('open', () => { clearTimeout(timer); resolve() })
    socket.once('error', error => { clearTimeout(timer); reject(error) })
  })
  const id = ticket.sessionId
  socket.send(JSON.stringify({
    type: 'presence',
    presence: {
      sessionId: id,
      player: { id, name, color: '#315f56', position: { x: 0, y: 0, z: 6 }, rotation: 0, zoneId: 'plaza', action: 'idle' },
      pet: {
        id: `pet-${id}`,
        ownerId: id,
        ownerName: name,
        custom: { name: 'Moderation Pet', species: 'Chubby', color: '#e8e4de', accessory: 'Bow', accessoryPos: { x: 0.7, y: 0.9 }, size: 0.86, pronouns: 'they / them', traits: [50, 50, 50, 50], parts: {} },
        position: { x: 1, y: 0, z: 6.5 },
        rotation: 0,
        zoneId: 'plaza',
        mood: 'happy',
        action: 'idle',
        allowPetting: true,
      },
      weather: 'day',
      sentAt: Date.now(),
    },
  }))
  return socket
}

startServer()
try {
  const health = await waitForHealth()
  if (!health.auth.moderationConfigured) throw new Error(`Moderation was not configured: ${JSON.stringify(health.auth)}`)
  const moderator = await login('moderator@example.com')
  const target = await login('reported@example.com')
  if (!moderator.session.user.moderator || target.session.user.moderator) throw new Error('Moderator account flag is incorrect.')

  const forbidden = await request('/api/moderation/queue', {}, target.cookie)
  if (forbidden.status !== 403) throw new Error(`Non-moderator moderation access returned ${forbidden.status}.`)

  const reportResponse = await request('/api/reports', {
    method: 'POST',
    headers: { 'x-csrf-token': moderator.csrf },
    body: JSON.stringify({ targetName: 'reported', zoneId: 'plaza', reason: 'Repeated disruptive test evidence' }),
  }, moderator.cookie)
  const report = await json(reportResponse)
  if (!reportResponse.ok || !report.reportId) throw new Error(`Report creation failed: ${JSON.stringify(report)}`)

  const queue = await json(await request('/api/moderation/queue?status=open', {}, moderator.cookie))
  if (!queue.reports.some(item => item.id === report.reportId)) throw new Error('Report did not enter the moderator queue.')

  const targetSocket = await openSocket(target.cookie, 'reported')
  const moderationStates = []
  targetSocket.on('message', raw => {
    const packet = JSON.parse(raw.toString())
    if (packet.type === 'moderation-state') moderationStates.push(packet)
  })

  const mute = await json(await request(`/api/moderation/reports/${report.reportId}/actions`, {
    method: 'POST',
    headers: { 'x-csrf-token': moderator.csrf },
    body: JSON.stringify({ action: 'mute', note: '24 hour chat mute', durationMinutes: 1440 }),
  }, moderator.cookie))
  if (!mute.ok || mute.sanction?.type !== 'mute') throw new Error(`Mute action failed: ${JSON.stringify(mute)}`)

  targetSocket.send(JSON.stringify({ type: 'chat', message: { id: `blocked-${Date.now()}`, fromName: 'reported', text: 'This message should be muted.', channel: 'nearby', zoneId: 'plaza', ts: Date.now() } }))
  for (let attempt = 0; attempt < 30 && moderationStates.length === 0; attempt++) await new Promise(resolve => setTimeout(resolve, 100))
  if (!moderationStates.some(packet => packet.sanctionType === 'mute')) throw new Error('Muted client did not receive moderation state.')

  const appealResponse = await request(`/api/reports/${report.reportId}/appeal`, {
    method: 'POST',
    headers: { 'x-csrf-token': target.csrf },
    body: JSON.stringify({ message: 'I understand the report and would like a moderator to review this context.' }),
  }, target.cookie)
  const appeal = await json(appealResponse)
  if (!appealResponse.ok || appeal.report.appeal?.status !== 'pending') throw new Error(`Appeal failed: ${JSON.stringify(appeal)}`)

  const targetClosed = new Promise(resolve => targetSocket.once('close', code => resolve(code)))
  const ban = await json(await request(`/api/moderation/reports/${report.reportId}/actions`, {
    method: 'POST',
    headers: { 'x-csrf-token': moderator.csrf },
    body: JSON.stringify({ action: 'ban', note: 'Temporary ban after evidence review', durationMinutes: 60 }),
  }, moderator.cookie))
  if (!ban.ok || ban.sanction?.type !== 'ban') throw new Error(`Ban action failed: ${JSON.stringify(ban)}`)
  const closeCode = await Promise.race([targetClosed, new Promise((_, reject) => setTimeout(() => reject(new Error('Banned socket stayed open.')), 3000))])
  if (closeCode !== 1008) throw new Error(`Banned socket closed with ${closeCode}.`)

  const sanctions = await json(await request('/api/moderation/sanctions', {}, moderator.cookie))
  const activeBan = sanctions.sanctions.find(item => item.id === ban.sanction.id)
  if (!activeBan || activeBan.revokedAt) throw new Error('Ban was not present in sanction history.')

  const revoke = await json(await request(`/api/moderation/sanctions/${ban.sanction.id}/revoke`, {
    method: 'POST',
    headers: { 'x-csrf-token': moderator.csrf },
    body: JSON.stringify({ note: 'Appeal reviewed in smoke test' }),
  }, moderator.cookie))
  if (!revoke.ok || !revoke.sanction.revokedAt) throw new Error(`Revoke failed: ${JSON.stringify(revoke)}`)

  const reconnected = await openSocket(target.cookie, 'reported')
  await new Promise(resolve => setTimeout(resolve, 350))
  if (reconnected.readyState !== WebSocket.OPEN) throw new Error('Revoked ban still blocked reconnection.')
  reconnected.close()

  const resolve = await json(await request(`/api/moderation/reports/${report.reportId}/actions`, {
    method: 'POST',
    headers: { 'x-csrf-token': moderator.csrf },
    body: JSON.stringify({ action: 'resolve', note: 'Evidence reviewed; appeal and sanction history recorded.' }),
  }, moderator.cookie))
  if (!resolve.ok || resolve.report.status !== 'resolved') throw new Error(`Resolve failed: ${JSON.stringify(resolve)}`)

  console.log(JSON.stringify({
    ok: true,
    reportQueued: true,
    moderatorOnly: true,
    muteEnforced: true,
    appealAccepted: true,
    banClosedSocket: closeCode,
    sanctionRevoked: true,
    reportResolved: true,
    dataDir,
  }, null, 2))
} catch (error) {
  console.error(output)
  throw error
} finally {
  await stopServer()
  await rm(dataDir, { recursive: true, force: true })
}
