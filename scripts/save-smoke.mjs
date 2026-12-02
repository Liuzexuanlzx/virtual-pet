import { createRequire } from 'node:module'
import { launchChromium, tempPath } from './browser-runtime.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const appUrl = process.env.APP_URL || 'http://127.0.0.1:3000'
const outputDir = process.env.OUTPUT_DIR || tempPath('virtual-pet-save-check')
await mkdir(outputDir, { recursive: true })
const browser = await launchChromium(chromium)
const context = await browser.newContext({ acceptDownloads: true })
const page = await context.newPage()
const errors = []
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', error => errors.push(error.message))

await page.addInitScript(() => {
  if (sessionStorage.getItem('virtual-pet-save-fixture-ready') === '1') return
  const current = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
  localStorage.setItem('virtual-pet-v1', JSON.stringify({
    ...current,
    version: 4,
    fullness: 91,
    energy: 64,
    lastSeenAt: Date.now(),
    custom: { ...current.custom, name: 'Export Buddy', species: 'Fox', color: '#ebab63' },
  }))
  localStorage.setItem('virtual-pet-world-discovery-v1', JSON.stringify(['plaza', 'quiet-rest']))
  localStorage.setItem('virtual-pet-blocked-players', JSON.stringify(['Troublemaker']))
  localStorage.setItem('virtual-pet-player-name', 'Export Buddy')
  localStorage.setItem('virtual-pet-allow-petting', 'false')
  localStorage.setItem('virtual-pet-meadow-trail-v1', JSON.stringify({
    version: 1,
    step: 2,
    run: 3,
    startedAt: 1_700_000_000_000,
    updatedAt: 1_700_000_300_000,
    completedAt: null,
    rewardMemoryId: null,
  }))
  sessionStorage.setItem('virtual-pet-save-fixture-ready', '1')
})
await page.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
await page.getByTestId('export-save').waitFor({ state: 'visible' })
await page.getByRole('group', { name: 'World quality' }).getByRole('button', { name: /Speed/i }).click()
await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').renderQuality === 'performance', null, { timeout: 5000 })
const downloadPromise = page.waitForEvent('download')
await page.getByTestId('export-save').click()
const download = await downloadPromise
const exportPath = path.join(outputDir, 'virtual-pet-save.json')
await download.saveAs(exportPath)
const exported = JSON.parse(await readFile(exportPath, 'utf8'))
if (exported.format !== 'virtual-pet-save' || exported.version !== 1) throw new Error(`Unexpected export envelope: ${JSON.stringify(exported)}`)
if (exported.state?.custom?.name !== 'Export Buddy' || exported.state?.fullness !== 91) throw new Error(`Exported state did not preserve companion data: ${JSON.stringify({ name: exported.state?.custom?.name, fullness: exported.state?.fullness, lastSeenAt: exported.state?.lastSeenAt })}`)
if (exported.world?.discovery?.length !== 2 || exported.world?.blockedPlayers?.[0] !== 'Troublemaker' || exported.world?.allowPetting !== false || exported.world?.meadowTrail?.step !== 2) {
  throw new Error(`Exported world data is incomplete: ${JSON.stringify(exported.world)}`)
}

await page.evaluate(() => {
  const current = JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}')
  current.custom = { ...current.custom, name: 'Changed Later' }
  current.fullness = 12
  localStorage.setItem('virtual-pet-v1', JSON.stringify(current))
})
await page.reload({ waitUntil: 'networkidle' })
const secondPage = await context.newPage()
await secondPage.goto(`${appUrl}/settings`, { waitUntil: 'networkidle' })
await page.getByTestId('import-save-input').setInputFiles(exportPath)
await page.getByRole('button', { name: 'Replace save' }).click()
await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom?.name === 'Export Buddy', null, { timeout: 5000 })
const imported = await page.evaluate(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}'))
if (imported.fullness !== 91) throw new Error(`Imported fullness mismatch: ${imported.fullness}`)
if (imported.renderQuality !== 'performance') throw new Error(`Imported quality preference mismatch: ${imported.renderQuality}`)
const importedWorld = await page.evaluate(() => ({
  discovery: JSON.parse(localStorage.getItem('virtual-pet-world-discovery-v1') || '[]'),
  blocked: JSON.parse(localStorage.getItem('virtual-pet-blocked-players') || '[]'),
  playerName: localStorage.getItem('virtual-pet-player-name'),
  allowPetting: localStorage.getItem('virtual-pet-allow-petting'),
  meadowTrail: JSON.parse(localStorage.getItem('virtual-pet-meadow-trail-v1') || 'null'),
}))
if (importedWorld.discovery.length !== 2 || importedWorld.blocked[0] !== 'Troublemaker' || importedWorld.playerName !== 'Export Buddy' || importedWorld.allowPetting !== 'false' || importedWorld.meadowTrail?.run !== 3) {
  throw new Error(`Imported world data is incomplete: ${JSON.stringify(importedWorld)}`)
}
await secondPage.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom?.name === 'Export Buddy', null, { timeout: 5000 })
await secondPage.close()

const invalidPath = path.join(outputDir, 'invalid-save.json')
await writeFile(invalidPath, JSON.stringify({ format: 'virtual-pet-save', version: 99, state: {} }))
await page.getByTestId('import-save-input').setInputFiles(invalidPath)
await page.getByText(/Unsupported save version/i).waitFor({ state: 'visible', timeout: 5000 })

await page.getByTestId('delete-save').click()
await page.getByRole('button', { name: 'Delete this save' }).click()
await page.waitForFunction(() => JSON.parse(localStorage.getItem('virtual-pet-v1') || '{}').custom?.name === 'Momo', null, { timeout: 5000 })
if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
console.log(JSON.stringify({
  ok: true,
  exportedFormat: exported.format,
  exportedVersion: exported.version,
  importedName: imported.custom.name,
  importedWorldData: true,
  crossTabImportSynced: true,
  invalidVersionRejected: true,
  deleteResetName: 'Momo',
  outputDir,
}, null, 2))
await browser.close()
