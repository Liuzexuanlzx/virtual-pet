import { spawn } from 'node:child_process'

const env = {
  ...process.env,
  VITE_WORLD_SERVER_URL: process.env.VITE_WORLD_SERVER_URL || 'ws://127.0.0.1:8787/world',
}
const children = new Set()

function launch(command, args) {
  const child = spawn(command, args, { stdio: 'inherit', env })
  children.add(child)
  child.on('exit', () => children.delete(child))
  return child
}

const world = launch(process.execPath, ['server/world-server.mjs'])
const vite = launch('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', process.env.VITE_DEV_PORT || '3000'])

function shutdown(signal = 'SIGINT') {
  for (const child of children) {
    if (!child.killed) child.kill(signal)
  }
  setTimeout(() => process.exit(0), 300)
}

world.on('exit', code => {
  if (code && code !== 0) {
    console.error(`World server exited with code ${code}`)
    shutdown('SIGTERM')
  }
})
vite.on('exit', code => {
  if (code && code !== 0) {
    console.error(`Vite exited with code ${code}`)
    shutdown('SIGTERM')
  }
})
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
