import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const timeoutScale = process.env.CI === 'true' ? 3 : 1

const browser = await launchChromium(chromium)
const errors = []

try {
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  desktop.on('console', message => { if (message.type() === 'error') errors.push(`desktop console: ${message.text()}`) })
  desktop.on('pageerror', error => errors.push(`desktop page: ${error.message}`))
  await desktop.goto(`${appUrl}/`, { waitUntil: 'networkidle' })
  await desktop.waitForFunction(() => document.title === 'My room · Virtual Pet', null, { timeout: timeoutScale * 5000 })

  const skipLink = desktop.getByRole('link', { name: 'Skip to main content' })
  await skipLink.focus()
  if (!(await skipLink.isVisible())) throw new Error('The skip link is not visible when focused.')
  await skipLink.click()
  const focusedTarget = await desktop.evaluate(() => document.activeElement?.id)
  if (focusedTarget !== 'main-content') throw new Error(`Skip link focused ${focusedTarget ?? 'nothing'} instead of main content.`)

  for (const name of ['My room', 'Customize', 'Shared meadow', 'Memories']) {
    if (!(await desktop.getByRole('link', { name, exact: true }).count())) throw new Error(`Desktop navigation is missing an accessible link named ${name}.`)
  }

  await desktop.getByRole('link', { name: 'Customize', exact: true }).click()
  await desktop.waitForURL('**/customize')
  await desktop.waitForFunction(() => document.title === 'Customize · Virtual Pet', null, { timeout: timeoutScale * 5000 })
  const announcement = await desktop.getByTestId('route-announcer').textContent()
  if (!announcement?.includes('Customize page loaded')) throw new Error(`Route announcement was not updated: ${announcement}`)

  await desktop.getByRole('button', { name: /Knit hat/i }).first().click()
  const nudgeGroup = desktop.getByRole('group', { name: 'Adjust Knit hat position' })
  await nudgeGroup.waitFor({ state: 'visible', timeout: timeoutScale * 5000 })
  await nudgeGroup.getByRole('button', { name: 'Move Knit hat left' }).click()

  await desktop.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  const quietCopy = await desktop.locator('section').filter({ hasText: 'Quiet mode' }).first().innerText()
  if (!quietCopy.includes('Mute world ambience') || /no audio/i.test(quietCopy)) throw new Error(`Quiet mode copy is inaccurate: ${quietCopy}`)

  await desktop.goto(`${appUrl}/`, { waitUntil: 'networkidle' })
  await desktop.getByRole('button', { name: 'Decorate', exact: true }).click()
  await desktop.getByRole('button', { name: '+ Rug', exact: true }).click()
  const roomNudge = desktop.getByRole('group', { name: 'Adjust Rug position' })
  await roomNudge.waitFor({ state: 'visible', timeout: timeoutScale * 5000 })
  await roomNudge.getByRole('button', { name: 'Move Rug up' }).click()
  await desktop.close()

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  mobile.on('console', message => { if (message.type() === 'error') errors.push(`mobile console: ${message.text()}`) })
  mobile.on('pageerror', error => errors.push(`mobile page: ${error.message}`))
  await mobile.goto(`${appUrl}/`, { waitUntil: 'networkidle' })
  try {
    await mobile.waitForFunction(() => !!document.querySelector('h1'), null, { timeout: timeoutScale * 10000 })
  } catch {
    const diagnostics = await mobile.evaluate(() => ({ title: document.title, body: document.body.innerText.slice(0, 500) })).catch(() => null)
    throw new Error(`Mobile page did not render a heading: ${JSON.stringify({ diagnostics, errors })}`)
  }
  await mobile.waitForTimeout(250)
  const mobileTitle = await mobile.title()
  if (mobileTitle !== 'My room · Virtual Pet') throw new Error(`Unexpected mobile route title: ${mobileTitle}`)
  const mobileGuide = mobile.getByTestId('first-session-guide')
  if (await mobileGuide.isVisible()) {
    if (!(await mobileGuide.getByText('Next step', { exact: true }).isVisible())) throw new Error('Mobile onboarding did not show the current next step.')
    const enterMeadowLinks = mobileGuide.getByRole('link', { name: /Enter the meadow/i })
    if (await enterMeadowLinks.first().isVisible()) throw new Error('The full onboarding checklist was expanded by default.')
    await mobileGuide.getByText('View all four steps', { exact: true }).click()
    if (!(await enterMeadowLinks.first().isVisible())) throw new Error('The full onboarding checklist did not expand on demand.')
  }

  const mobileAudit = await mobile.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    nav: [...document.querySelectorAll('nav[aria-label="Main navigation"] a')].map(link => {
      const rect = link.getBoundingClientRect()
      return { name: link.getAttribute('aria-label'), text: link.textContent?.trim(), width: rect.width, height: rect.height }
    }),
  }))
  if (mobileAudit.documentWidth > mobileAudit.viewportWidth + 1) throw new Error(`Mobile navigation overflowed: ${JSON.stringify(mobileAudit)}`)
  if (mobileAudit.nav.length !== 4 || mobileAudit.nav.some(link => !link.name || !link.text || link.height < 44)) {
    throw new Error(`Mobile navigation lost labels or touch targets: ${JSON.stringify(mobileAudit.nav)}`)
  }
  const mobileHelp = mobile.getByRole('link', { name: 'Help and guide', exact: true })
  if (!(await mobileHelp.isVisible())) throw new Error('Help is not reachable from the mobile header.')
  await mobileHelp.click()
  await mobile.waitForURL('**/help')
  await mobile.waitForFunction(() => document.title === 'Help and guide · Virtual Pet', null, { timeout: timeoutScale * 5000 })
  const shortcutGuide = mobile.getByTestId('shortcut-guide')
  await shortcutGuide.waitFor({ state: 'visible', timeout: timeoutScale * 5000 })
  if (!(await shortcutGuide.getByText('P', { exact: true }).isVisible())) throw new Error('The Help shortcut guide is missing pet adventure controls.')
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, skipLink: true, routeTitles: true, mobileNavigation: mobileAudit.nav, mobileHelp: true, progressiveOnboarding: true, shortcutGuide: true, nudgeControls: true }, null, 2))
} finally {
  await browser.close()
}
