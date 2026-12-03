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
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(`${appUrl}/model-lab`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('model-lab').waitFor({ state: 'visible', timeout: testTimeout(20000) })

  const speciesButtons = page.locator('[data-testid^="mouth-species-"]')
  if (await speciesButtons.count() !== 22) throw new Error(`Expected twenty-two mouth asset selectors, got ${await speciesButtons.count()}.`)
  await page.waitForFunction(() => document.querySelector('[data-testid="mouth-preview"]')?.getAttribute('data-status') === 'ready', null, { timeout: testTimeout(30000) })

  const canvasCount = await page.locator('canvas').count()
  if (canvasCount !== 1) throw new Error(`Model Lab should keep one WebGL viewport, got ${canvasCount} canvases.`)

  await page.getByTestId('mouth-species-bitsy').click()
  await page.waitForFunction(() => {
    const preview = document.querySelector('[data-testid="mouth-preview"]')
    return preview?.getAttribute('data-species') === 'Bitsy' && preview?.getAttribute('data-status') === 'ready'
  }, null, { timeout: testTimeout(30000) })

  const asset = await page.request.get(new URL('/models/open-mouth/Bitsy.mouth.glb', `${appUrl}/`).href)
  if (asset.status() !== 200) throw new Error(`Bitsy mouth asset returned ${asset.status()}.`)
  const assetBytes = (await asset.body()).byteLength
  if (assetBytes < 1024) throw new Error(`Bitsy mouth asset is unexpectedly small: ${assetBytes} bytes.`)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  const mobileLayout = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    previewVisible: !!document.querySelector('[data-testid="mouth-preview"]')?.getBoundingClientRect().height,
  }))
  if (!mobileLayout.previewVisible || mobileLayout.documentWidth > mobileLayout.viewportWidth + 1) {
    throw new Error(`Model Lab mobile layout overflowed: ${JSON.stringify(mobileLayout)}`)
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({
    ok: true,
    speciesSelectors: await speciesButtons.count(),
    canvasCount,
    selectedSpecies: 'Bitsy',
    assetBytes,
    mobileViewport: mobileLayout.viewportWidth,
  }, null, 2))
} finally {
  await browser.close()
}
