import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:4193/'
const browser = await launchChromium(chromium)

try {
  const page = await browser.newPage()
  await page.addInitScript(() => localStorage.setItem('virtual-pet-v1', JSON.stringify({ fullness: 30, energy: 55 })))
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(appUrl)
  await page.getByRole('button', { name: 'Keep on desktop' }).click()
  const pip = () => window.documentPictureInPicture?.window
  await page.waitForFunction(pip)
  await page.waitForFunction(() => {
    const canvas = window.documentPictureInPicture?.window?.document.querySelector('canvas')
    return canvas?.height > 100 && !!canvas.getContext('webgl2')
  })
  const panel = browser.contexts()[0].pages().find(candidate => candidate !== page)
  if (panel) {
    await panel.setViewportSize({ width: 316, height: 465 })
    assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth), 316)
  }
  const shot = process.env.DESKTOP_SCREENSHOT
  if (shot && panel) await panel.screenshot({ path: shot })
  const panelText = () => page.evaluate(() => window.documentPictureInPicture.window.document.body.innerText)
  const press = label => page.evaluate(text => {
    const doc = window.documentPictureInPicture.window.document
    const button = [...doc.querySelectorAll('button')].find(item => (item.getAttribute('aria-label') || item.textContent).trim() === text)
    if (!button || button.disabled) throw new Error('Unavailable desktop button: ' + text)
    button.click()
  }, label)
  assert.match(await panelText(), /Fullness\s+30%/)
  assert.match(await panelText(), /Mood/)
  assert.match(await panelText(), /Energy/)
  await page.evaluate(() => {
    const doc = window.documentPictureInPicture.window.document
    const pet = doc.querySelector('[data-webgl-viewport="pet"]')
    pet.focus()
    pet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  assert.match(await panelText(), /Fresh fish\s+30%.*90%/)
  await page.evaluate(() => {
    const doc = window.documentPictureInPicture.window.document
    doc.querySelector('section[aria-label="Choose food"] button').click()
  })
  assert.match(await panelText(), /Eating/)
  await page.waitForFunction(() => window.documentPictureInPicture.window.document.querySelector('[role="status"]').textContent.includes('90%'))
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1')).fullness), 90)
  await press('Play')
  assert.match(await panelText(), /having a little play/)
  await press('Rest')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1')).sleeping), true)
  await press('Wake up')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1')).sleeping), false)
  await press('Customize')
  await page.waitForURL('**/customize')
  await press('Sunny Meadow')
  await page.waitForFunction(() => location.pathname === '/world')
  await press('Memories')
  await page.waitForURL('**/memories')
  await press('Close desktop companion')
  await page.getByRole('button', { name: 'Keep on desktop' }).waitFor()
  await page.getByRole('button', { name: 'Keep on desktop' }).click()
  await page.waitForFunction(pip)
  assert.deepEqual(errors, [])

  const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await fallback.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { value: undefined }))
  await fallback.goto(appUrl)
  await fallback.getByRole('button', { name: 'Keep on desktop' }).click()
  const drawer = fallback.getByRole('dialog', { name: 'Desktop companion' })
  await drawer.waitFor()
  await drawer.getByRole('button', { name: 'Feed' }).click()
  await drawer.getByRole('region', { name: 'Choose food' }).waitFor()
  assert.equal(await fallback.locator('[data-webgl-viewport="pet"]').count(), 0)
  assert.equal(await fallback.evaluate(() => document.documentElement.scrollWidth), 390)
  await drawer.getByRole('button', { name: 'Close desktop companion' }).click()
  await drawer.waitFor({ state: 'detached' })
  console.log('Desktop companion: floating WebGL, keyboard feeding, shared save, play, rest, shortcuts, reopening and narrow-screen fallback passed.')
} finally {
  await browser.close()
}
