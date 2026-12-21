import { createRequire } from 'node:module'
import { launchChromium } from './browser-runtime.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const timeoutScale = process.env.CI === 'true' ? 3 : 1

const browser = await launchChromium(chromium)
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(`${appUrl}/customize`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  await page.getByRole('button', { name: /Cheese Mouse/ }).first().click()
  await page.getByRole('button', { name: 'Clay', exact: true }).click()
  await page.getByRole('button', { name: 'Ears', exact: true }).click()
  await page.getByRole('button', { name: 'Top → bottom', exact: true }).click()
  await page.getByRole('button', { name: /^Bottom/ }).click()
  await page.getByLabel('Color hex value').fill('#a8c77b')
  await page.getByRole('button', { name: /Knit hat/i }).first().click()
  const nudge = page.getByRole('group', { name: 'Adjust Knit hat position' })
  await nudge.waitFor({ state: 'visible', timeout: timeoutScale * 5000 })
  await nudge.getByRole('button', { name: 'Move Knit hat left' }).click()

  const nameInput = page.getByLabel('Companion name')
  await nameInput.fill('')
  await page.getByRole('button', { name: /Save companion/i }).click()
  await page.getByText('Give your companion a name before saving.').waitFor({ state: 'visible' })
  if (await nameInput.getAttribute('aria-invalid') !== 'true') throw new Error('Invalid companion name was not exposed with aria-invalid.')
  const nameFocused = await nameInput.evaluate(element => document.activeElement === element)
  if (!nameFocused) throw new Error('Companion name did not receive focus after validation failed.')

  await nameInput.fill('QA Mouse')
  await page.getByLabel('Energy').evaluate(element => {
    element.value = '82'
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.getByRole('button', { name: /Save companion/i }).click()
  await page.getByText(/Companion saved/).waitFor({ state: 'visible' })

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom)
  if (saved.name !== 'QA Mouse' || saved.species !== 'MochiCheeseMouse' || saved.accessory !== 'Knit hat') throw new Error(`Customize save lost identity fields: ${JSON.stringify(saved)}`)
  if (saved.parts?.ears?.mode !== 'vertical' || saved.parts?.ears?.c2 !== '#a8c77b') throw new Error(`Per-part gradient was not saved: ${JSON.stringify(saved.parts?.ears)}`)

  await nameInput.fill('Unsaved Fox')
  await page.getByRole('button', { name: /Cancel/i }).click()
  const discardDialog = page.getByRole('dialog').filter({ hasText: 'Leave your preview?' })
  await discardDialog.waitFor({ state: 'visible' })
  const describedBy = await discardDialog.getAttribute('aria-describedby')
  if (!describedBy) throw new Error('Unsaved-changes dialog has no accessible description.')
  await discardDialog.getByRole('button', { name: 'Keep editing' }).click()
  await page.getByRole('button', { name: /Save companion/i }).click()
  await page.getByRole('button', { name: /Undo last saved look/i }).click()
  const undoneName = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom?.name)
  if (undoneName !== 'QA Mouse') throw new Error(`Undo last saved look failed: ${undoneName}`)

  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    state.memories = [{ id: 'qa-memory', when: new Date().toISOString(), activity: 'Play ball', friend: 'Luna', petName: state.custom.name, gain: 5, diary: false, note: '' }]
    localStorage.setItem('virtual-pet-v1', JSON.stringify(state))
  })
  await page.goto(`${appUrl}/memories`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Add a diary note/i }).click()
  const diaryDialog = page.getByRole('dialog').filter({ hasText: 'Keep this little moment.' })
  await diaryDialog.waitFor({ state: 'visible' })
  if (!(await diaryDialog.getAttribute('aria-describedby'))) throw new Error('Diary dialog has no accessible description.')
  await diaryDialog.getByLabel('Your diary note').fill('A tiny shared afternoon.')
  await diaryDialog.getByRole('button', { name: /Save diary entry/i }).click()
  const diarySaved = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').memories?.[0])
  if (!diarySaved?.diary || diarySaved.note !== 'A tiny shared afternoon.') throw new Error(`Diary note did not persist: ${JSON.stringify(diarySaved)}`)

  await page.evaluate(() => localStorage.setItem('virtual-pet-blocked-players', JSON.stringify(['Noisy Guest', 'Second Guest'])))
  await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
  const blockedSettings = page.getByTestId('blocked-players-settings')
  await blockedSettings.waitFor({ state: 'visible' })
  if (!(await blockedSettings.getByText('Noisy Guest', { exact: true }).isVisible())) throw new Error('Blocked players were not shown in Settings.')
  await blockedSettings.getByRole('button', { name: 'Unblock Noisy Guest' }).click()
  await blockedSettings.getByText('Second Guest', { exact: true }).waitFor({ state: 'visible' })
  const blockedAfterUnblock = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-blocked-players') || '[]'))
  if (blockedAfterUnblock.length !== 1 || blockedAfterUnblock[0] !== 'Second Guest') throw new Error(`Unblock did not persist: ${JSON.stringify(blockedAfterUnblock)}`)

  await page.getByTestId('test-care-sound').click()
  await page.getByText('Test sound played. If you heard nothing, check the browser tab and system volume.').waitFor({ state: 'visible' })

  const quiet = page.getByRole('switch', { name: 'Quiet mode' })
  const motion = page.getByRole('switch', { name: 'Reduce motion' })
  await quiet.click()
  await motion.click()
  const preferences = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
    return { quiet: state.quiet, motion: state.motion }
  })
  if (!preferences.quiet || !preferences.motion) throw new Error(`Comfort preferences were not saved: ${JSON.stringify(preferences)}`)
  await page.goto(`${appUrl}/`, { waitUntil: 'domcontentloaded' })
  const retentionCard = page.getByTestId('retention-card')
  await retentionCard.waitFor({ state: 'visible', timeout: timeoutScale * 10_000 })
  if (!(await retentionCard.getByText(/visit days/i).isVisible())) throw new Error('First-week retention card is missing visit-day progress.')
  if (!(await retentionCard.getByTestId('retention-keepsakes').getByText('First hello').isVisible())) throw new Error('First-week keepsake reward is missing.')
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)

  console.log(JSON.stringify({ ok: true, species: saved.species, partGradient: saved.parts.ears.mode, accessoryNudge: true, validationFocus: true, undoLastLook: true, diarySaved: true, blockedPlayersManaged: true, testSound: true, retentionCard: true, preferences }, null, 2))
} finally {
  await browser.close()
}
