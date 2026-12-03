import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

try {
  await page.addInitScript(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  await page.getByTestId('ai-switch-card').waitFor({ state: 'visible', timeout: 15000 })

  const apiKey = 'sk-test-abcdefghijklmnopqrstuvwxyz'
  await page.getByTestId('ai-smart-paste').fill(apiKey)
  await page.waitForFunction(key => sessionStorage.getItem('virtual-pet-ai-key-v1') === key, apiKey, { timeout: 5000 })

  const storage = await page.evaluate(() => ({
    config: JSON.parse(localStorage.getItem('virtual-pet-ai-config-v1') || '{}'),
    sessionKey: sessionStorage.getItem('virtual-pet-ai-key-v1'),
  }))
  if (Object.prototype.hasOwnProperty.call(storage.config, 'apiKey')) throw new Error('API key leaked into persistent localStorage config.')
  if (storage.sessionKey !== apiKey) throw new Error('API key was not retained for the current tab.')

  const browserErrorsBeforeAllowlistCheck = errors.length
  const blocked = await page.evaluate(async () => {
    const response = await fetch('/api/ai/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'deepseek', apiKey: 'sk-test-abcdefghijklmnopqrstuvwxyz', baseUrl: 'https://evil.example/v1' }),
    })
    return { status: response.status, body: await response.json().catch(() => null) }
  })
  if (blocked.status !== 400 || blocked.body?.code !== 'endpoint-not-allowed') {
    throw new Error(`AI relay accepted a non-allowlisted endpoint: ${JSON.stringify(blocked)}`)
  }

  const unexpectedErrors = errors.slice(0, browserErrorsBeforeAllowlistCheck)
  if (unexpectedErrors.length) throw new Error(`Browser errors:\n${unexpectedErrors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, sessionOnlyKey: true, endpointAllowlist: true }, null, 2))
} finally {
  await browser.close()
}
