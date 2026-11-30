import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  entryPoints: ['src/world/wsPolicy.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
const { worldSocketCloseDisposition } = await import(moduleUrl)

assert.equal(worldSocketCloseDisposition(4001), 'auth-required')
assert.equal(worldSocketCloseDisposition(1008), 'offline')
assert.equal(worldSocketCloseDisposition(1000), 'offline')
assert.equal(worldSocketCloseDisposition(1006), 'reconnect')
assert.equal(worldSocketCloseDisposition(1013), 'reconnect')
console.log('World socket close policy checks passed.')
