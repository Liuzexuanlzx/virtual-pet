import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({ entryPoints: ['src/lib/petTime.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const { DAY_MS, advancePetState, advanceRetention, createRetention, normalizeRetention } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const now = 1_800_000_000_000

const baseState = {
  fullness: 100,
  energy: 80,
  sleeping: false,
  lastSeenAt: now - 7 * DAY_MS,
  retention: createRetention(now - 7 * DAY_MS),
}
const awake = advancePetState(baseState, now)
assert.equal(awake.fullness, 0)
assert.equal(awake.energy, 0)
assert.equal(awake.lastSeenAt, now)

const sleeping = advancePetState({ ...baseState, sleeping: true, energy: 20 }, now)
assert.equal(sleeping.energy, 100)

let retention = createRetention(now)
assert.equal(advanceRetention(retention, now + 6 * 60 * 60 * 1000).visitDays, 1)
for (let day = 1; day <= 7; day++) {
  retention = advanceRetention(retention, now + day * DAY_MS)
  if (day < 2) assert.equal(retention.milestones.day3, false)
  if (day < 6) assert.equal(retention.milestones.day7, false)
}
assert.equal(retention.visitDays, 7)
assert.equal(retention.milestones.day1, true)
assert.equal(retention.milestones.day3, true)
assert.equal(retention.milestones.day7, true)
assert.deepEqual(retention.keepsakes, ['first-hello', 'three-day-ribbon', 'week-one-medal'])
const sameDay = advanceRetention(retention, now + 7 * DAY_MS + 60_000)
assert.deepEqual(sameDay.keepsakes, retention.keepsakes)

const migrated = normalizeRetention(undefined, now)
assert.equal(migrated.visitDays, 1)
assert.equal(migrated.milestones.day1, true)
console.log('Pet time checks passed: 7-day offline decay, sleeping recovery, visit-day milestones, keepsakes, and old-save defaults.')
