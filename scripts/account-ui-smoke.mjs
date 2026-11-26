import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3011'
const outputDir = process.env.OUTPUT_DIR || '/tmp/virtual-pet-account-ui-check'
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const context = await browser.newContext()
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))
const email = `ui-smoke-${Date.now()}@example.com`

async function waitForCloudStatus(status = 'synced') {
  await page.waitForFunction(expected => document.querySelector('[data-testid="cloud-sync-status"]')?.getAttribute('data-cloud-status') === expected, status, { timeout: 10000 })
}

async function signIn() {
  await page.getByTestId('auth-email').fill(email)
  await page.getByTestId('auth-magic-link').click()
  const link = page.getByTestId('auth-dev-link')
  await link.waitFor({ state: 'visible', timeout: 10000 })
  const href = await link.getAttribute('href')
  if (!href) throw new Error('Development sign-in link is missing.')
  await page.goto(href, { waitUntil: 'networkidle' })
  await page.getByTestId('account-email').waitFor({ state: 'visible', timeout: 10000 })
  await waitForCloudStatus()
}

try {
  await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  await page.getByTestId('account-panel').waitFor({ state: 'visible', timeout: 10000 })
  let guestWorldBlocked = false
  if (process.env.EXPECT_AUTH_REQUIRED === 'true') {
    await page.goto(`${appUrl}/world`, { waitUntil: 'networkidle' })
    await page.getByLabel('Your meadow name').fill('Guest Check')
    await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
    await page.getByTestId('world-sign-in').waitFor({ state: 'visible', timeout: 30000 })
    guestWorldBlocked = (await page.getByTestId('world-transport').textContent()) === 'auth-required'
    await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  }
  await signIn()

  const authenticatedEmail = await page.getByTestId('account-email').textContent()
  if (authenticatedEmail !== email) throw new Error(`Unexpected account email: ${authenticatedEmail}`)

  await page.goto(`${appUrl}/customize`, { waitUntil: 'networkidle' })
  const companionName = page.getByLabel('Companion name')
  await companionName.fill('Cloud UI Pet')
  await page.getByRole('button', { name: /Save companion/i }).click()
  await page.waitForTimeout(1800)
  await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  await page.getByTestId('account-email').waitFor({ state: 'visible', timeout: 10000 })
  await waitForCloudStatus()
  const cloudSave = await page.evaluate(async () => {
    const response = await fetch('/api/save', { credentials: 'include' })
    return { status: response.status, body: await response.json() }
  })
  if (cloudSave.status !== 200 || cloudSave.body.state?.custom?.name !== 'Cloud UI Pet') {
    throw new Error(`Cloud save did not contain the UI state: ${JSON.stringify(cloudSave)}`)
  }

  await page.getByTestId('save-cloud-now').click()
  await waitForCloudStatus()

  await page.goto(`${appUrl}/world`, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Account Explorer')
  await page.getByRole('button', { name: /Enter the meadow/i }).click({ noWaitAfter: true })
  await page.waitForFunction(() => document.querySelector('[data-testid="world-transport"]')?.textContent === 'websocket', null, { timeout: 30000 })
  const authenticatedWorldTransport = await page.getByTestId('world-transport').textContent()
  await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })

  await page.getByTestId('sign-out').click()
  await page.getByTestId('auth-email').waitFor({ state: 'visible', timeout: 10000 })

  await signIn()
  await page.getByTestId('restore-cloud').click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom?.name === 'Cloud UI Pet', null, { timeout: 10000 })

  await page.getByTestId('delete-account').click()
  await page.getByTestId('delete-account-confirmation').fill('DELETE')
  await page.getByTestId('confirm-delete-account').click()
  await page.getByTestId('auth-email').waitFor({ state: 'visible', timeout: 10000 })
  const afterDelete = await page.evaluate(async () => {
    const session = await fetch('/api/auth/session', { credentials: 'include' }).then(response => response.json())
    const save = await fetch('/api/save', { credentials: 'include' })
    return { session, saveStatus: save.status }
  })
  if (afterDelete.session.authenticated || afterDelete.saveStatus !== 401) throw new Error(`Account deletion did not revoke access: ${JSON.stringify(afterDelete)}`)

  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({
    ok: true,
    accountEmail: email,
    cloudStatus: 'synced',
    guestWorldBlocked,
    cloudSaveRevision: cloudSave.body.revision,
    authenticatedWorldTransport,
    signedOut: true,
    signedBackIn: true,
    restoredFromCloud: true,
    deletedAccount: true,
    outputDir,
  }, null, 2))
} finally {
  await browser.close()
}
