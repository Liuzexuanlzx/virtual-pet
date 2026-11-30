import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const timeoutScale = process.env.CI === 'true' ? 3 : 1
const testTimeout = milliseconds => Math.round(milliseconds * timeoutScale)
const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', message => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text())
})
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(`${appUrl}/scene-lab`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('scene-lab').waitFor({ state: 'visible', timeout: testTimeout(20000) })
  const cards = page.getByTestId('scene-card')
  const count = await cards.count()
  if (count !== 7) throw new Error(`Expected seven Scene Lab cards, got ${count}.`)

  const sceneUrls = await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-scene-url')))
  for (const sceneUrl of sceneUrls) {
    if (!sceneUrl) throw new Error('A Scene Lab card is missing its scene URL.')
    const response = await page.request.get(new URL(sceneUrl, `${appUrl}/`).href)
    if (response.status() !== 200) throw new Error(`Scene asset returned ${response.status()}: ${sceneUrl}`)
    if (!response.headers()['content-type']?.includes('text/html')) throw new Error(`Scene asset is not HTML: ${sceneUrl}`)
  }

  await cards.first().click()
  await page.waitForURL('**/scene-lab/spring-art-studio', { timeout: testTimeout(10000) })
  await page.getByTestId('scene-viewer').waitFor({ state: 'visible', timeout: testTimeout(15000) })
  const frame = page.getByTestId('scene-frame')
  await frame.waitFor({ state: 'visible', timeout: testTimeout(20000) })
  const frameSrc = await frame.getAttribute('src')
  if (!frameSrc?.includes('spring-art-studio.html')) throw new Error(`Unexpected scene frame source: ${frameSrc}`)
  await page.frameLocator('[data-testid="scene-frame"]').locator('canvas').waitFor({ state: 'visible', timeout: testTimeout(20000) })
  await page.waitForFunction(() => document.querySelector('[data-testid="scene-frame"]')?.getAttribute('aria-busy') === 'false', null, { timeout: testTimeout(10000) })

  await page.getByRole('button', { name: 'Back to Scene Lab' }).click()
  await page.waitForURL('**/scene-lab', { timeout: testTimeout(10000) })
  await page.getByTestId('scene-lab').waitFor({ state: 'visible', timeout: testTimeout(15000) })

  await page.goto(`${appUrl}/scene-lab/fluffy-mochi-studio`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('scene-viewer').waitFor({ state: 'visible', timeout: testTimeout(15000) })
  const fluffyFrame = page.getByTestId('scene-frame')
  await fluffyFrame.waitFor({ state: 'visible', timeout: testTimeout(20000) })
  const fluffyFrameSrc = await fluffyFrame.getAttribute('src')
  if (!fluffyFrameSrc?.includes('fluffy-mochi-studio.html')) throw new Error(`Unexpected fluffy-mochi frame source: ${fluffyFrameSrc}`)
  await page.frameLocator('[data-testid="scene-frame"]').locator('canvas').waitFor({ state: 'visible', timeout: testTimeout(30000) })
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    sceneCount: count,
    checkedAssets: sceneUrls.length,
    viewers: ['spring-art-studio', 'fluffy-mochi-studio'],
  }, null, 2))
} finally {
  await browser.close()
}
