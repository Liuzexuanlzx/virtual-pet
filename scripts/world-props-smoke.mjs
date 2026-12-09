import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const worldUrl = process.env.WORLD_URL || 'http://127.0.0.1:3000/world'
const browser = await launchChromium(chromium)

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(worldUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Asset QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).evaluate(button => button.click())
  await page.waitForFunction(() => {
    const state = window.__virtualPetWorldScene?.debugState().externalProps
    return state?.status === 'loaded'
  }, null, { timeout: 30000 })
  const counts = await page.evaluate(() => window.__virtualPetWorldScene.debugState().externalProps.counts)
  for (const [role, minimum] of Object.entries({ bench: 2, heroLamp: 4, heroRock: 4, heroTree: 1, seatingSet: 1, groundFern: 1, heroShrub: 1, groundGrass: 1, mossRock: 1 })) {
    if ((counts[role] || 0) < minimum) throw new Error(`External prop role ${role} only loaded ${counts[role] || 0} instances.`)
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(JSON.stringify({ ok: true, counts }, null, 2))
} finally {
  await browser.close()
}
