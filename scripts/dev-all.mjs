import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

if (process.argv.includes('--help')) {
  console.log('Usage: node scripts/dev-all.mjs [--lan]')
  console.log('  --lan  expose the Vite client on the local network for phone testing')
  process.exit(0)
}

const lan = process.argv.includes('--lan')
const devPort = process.env.VITE_DEV_PORT || '3000'
const worldPort = process.env.WORLD_SERVER_PORT || '8787'
const host = process.env.VITE_DEV_HOST || (lan ? '0.0.0.0' : '127.0.0.1')
const env = {
  ...process.env,
  VITE_WORLD_SERVER_URL: process.env.VITE_WORLD_SERVER_URL || `ws://127.0.0.1:${worldPort}/world`,
}
const children = new Set()
let stopping = false

function shutdown(code, signal = 'SIGTERM') {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) child.kill(signal)
}

function launch(name, args) {
  const child = spawn(process.execPath, args, { stdio: 'inherit', env })
  children.add(child)
  child.once('error', error => {
    console.error(`Could not start ${name}: ${error.message}`)
    shutdown(1)
  })
  child.once('close', (code, signal) => {
    children.delete(child)
    if (stopping) return
    if (code !== 0) console.error(`${name} exited with ${signal || 'code ' + code}`)
    shutdown(code ?? 1)
  })
}

const vite = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')))
process.on('SIGINT', () => shutdown(0, 'SIGINT'))
process.on('SIGTERM', () => shutdown(0))
if (lan) {
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) console.log(`Phone URL: http://${address.address}:${devPort}/`)
    }
  }
}
launch('World server', ['server/world-server.mjs'])
launch('Vite', [vite, '--host', host, '--port', devPort, '--strictPort'])
