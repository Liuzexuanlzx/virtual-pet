import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const baseUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const appUrl = baseUrl.replace(/\/world\/?$/, '/')
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
await page.addInitScript(() => localStorage.clear())

async function visibleViewports() {
  return page.evaluate(() => [...document.querySelectorAll('[data-webgl-viewport]')].filter(element => {
    const rect = element.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }).map(element => element.getAttribute('data-webgl-viewport')))
}

try {
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-webgl-viewport="room"]').waitFor({ state: 'visible', timeout: 30000 })
  if ((await visibleViewports()).length !== 1) throw new Error(`Home mounted more than one renderer: ${JSON.stringify(await visibleViewports())}`)

  await page.getByRole('button', { name: 'Keep on desktop' }).click()
  await page.waitForTimeout(150)
  if ((await visibleViewports()).length !== 1) throw new Error(`Desktop mode duplicated the Home renderer: ${JSON.stringify(await visibleViewports())}`)

  await page.goto(`${appUrl}customize`, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-webgl-viewport="pet"]').waitFor({ state: 'visible', timeout: 30000 })
  if ((await visibleViewports()).length !== 1) throw new Error(`Customize mounted more than one renderer: ${JSON.stringify(await visibleViewports())}`)

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Your meadow name').waitFor({ state: 'visible', timeout: 30000 })
  if ((await visibleViewports()).length !== 1) throw new Error(`World entry mounted more than one renderer: ${JSON.stringify(await visibleViewports())}`)

  console.log(JSON.stringify({ ok: true, policy: 'one visible WebGL viewport per route' }, null, 2))
} finally {
  await browser.close()
}
