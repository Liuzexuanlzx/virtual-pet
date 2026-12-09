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
  const diagnostics = []
  page.on('console', message => { if (message.type() === 'warning') diagnostics.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(worldUrl, { waitUntil: 'networkidle' })
  await page.getByLabel('Your meadow name').fill('Asset QA')
  await page.getByRole('button', { name: /Enter the meadow/i }).evaluate(button => button.click())
  try {
    await page.waitForFunction(() => Boolean(window.__virtualPetWorldScene), null, { timeout: 60000 })
    await page.waitForFunction(() => {
      const state = window.__virtualPetWorldScene?.debugState().externalProps
      return state?.status === 'loaded' || state?.status === 'skipped-software-renderer'
    }, null, { timeout: 60000 })
  } catch (error) {
    const state = await page.evaluate(() => ({
      sceneReady: Boolean(window.__virtualPetWorldScene),
      body: document.body.innerText.slice(0, 700),
      externalProps: window.__virtualPetWorldScene?.debugState().externalProps ?? null,
    })).catch(() => null)
    throw new Error(`World props did not finish loading: ${JSON.stringify({ state, errors, diagnostics })}`, { cause: error })
  }
  const externalProps = await page.evaluate(() => window.__virtualPetWorldScene.debugState().externalProps)
  if (externalProps.status === 'skipped-software-renderer') {
    console.log(JSON.stringify({ ok: true, skipped: 'software-renderer', assetBudgetsValidatedElsewhere: true }, null, 2))
  } else {
    const counts = externalProps.counts
    for (const [role, minimum] of Object.entries({ bench: 2, heroLamp: 4, heroRock: 4, heroTree: 5, seatingSet: 1, groundFern: 1, heroShrub: 1, groundGrass: 1, mossRock: 1, ambientTrees: 100 })) {
      if ((counts[role] || 0) < minimum) throw new Error(`External prop role ${role} only loaded ${counts[role] || 0} instances.`)
    }
    console.log(JSON.stringify({ ok: true, counts }, null, 2))
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
} finally {
  await browser.close()
}
