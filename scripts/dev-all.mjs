import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const env = {
  ...process.env,
  VITE_WORLD_SERVER_URL: process.env.VITE_WORLD_SERVER_URL || 'ws://127.0.0.1:8787/world',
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
launch('World server', ['server/world-server.mjs'])
launch('Vite', [vite, '--host', '127.0.0.1', '--port', process.env.VITE_DEV_PORT || '3000'])
