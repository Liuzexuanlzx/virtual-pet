import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const browser = await launchChromium(chromium)

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(appUrl, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  const theme = await page.evaluate(() => document.documentElement.dataset.uiTheme)
  if (theme !== 'meadow-cream') throw new Error(`Unexpected default visual theme: ${theme}`)

  const guide = page.getByTestId('first-session-guide')
  await guide.waitFor({ state: 'visible' })
  const guideText = (await guide.innerText()).toLowerCase()
  for (const expected of ["today's path", '0/4 complete', 'feed', 'enter the meadow', 'find one field note', 'share one moment']) {
    if (!guideText.includes(expected)) throw new Error(`Journey guide is missing: ${expected}`)
  }
  if (!(await page.getByRole('heading', { name: 'Home is where the story starts.' }).isVisible())) {
    throw new Error('Home journey headline is missing.')
  }

  await page.goto(`${appUrl}/memories`, { waitUntil: 'networkidle' })
  const recap = page.getByRole('region', { name: 'Your story so far' })
  await recap.getByRole('heading', { name: 'One pet. One meadow. One book of days.' }).waitFor({ state: 'visible' })
  const recapText = (await recap.innerText()).toLowerCase().replace(/\s+/g, ' ')
  if (!recapText.includes('0/4 story beats')) throw new Error(`Memories journey recap is incomplete: ${recapText}`)

  await page.goto(`${appUrl}/customize`, { waitUntil: 'networkidle' })
  await page.getByText(/This look travels with/i).waitFor({ state: 'visible' })
  await page.getByRole('link', { name: /See this look in the meadow/i }).waitFor({ state: 'visible' })

  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, homeJourney: true, memoriesRecap: true, customizeContinuity: true }, null, 2))
} finally {
  await browser.close()
}
