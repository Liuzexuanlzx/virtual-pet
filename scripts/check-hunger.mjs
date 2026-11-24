import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({ entryPoints: ['src/lib/hunger.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const { HUNGER_AFTER_MS, isHungry, normalizeLastFedAt, completedMeal } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const now = 10_000_000
assert.equal(isHungry(now, now + HUNGER_AFTER_MS - 1), false)
assert.equal(isHungry(now, now + HUNGER_AFTER_MS), true)
assert.equal(isHungry(now, now + HUNGER_AFTER_MS + 60_000), true)
for (const value of [undefined, null, 'invalid', NaN, Infinity, -1, now + 1]) assert.equal(normalizeLastFedAt(value, now), now)
assert.equal(normalizeLastFedAt(now - 1000, now), now - 1000)
for (const fullness of [30, 90, 100]) {
  const meal = completedMeal(fullness, 60, now)
  assert.equal(meal.fullness, Math.min(100, fullness + 60))
  assert.equal(meal.lastFedAt, now)
  assert.equal(isHungry(meal.lastFedAt, now), false)
}
console.log('Hunger checks passed: 30-minute boundary, saved timestamp migration, feeding reset including 100% fullness.')
