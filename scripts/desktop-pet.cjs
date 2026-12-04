/* global require, URL, __dirname, process, console, Response */
/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow, ipcMain, Menu, net, protocol, screen } = require('electron')
const { existsSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const base = 'momo://app'
const overlayUrl = base + '/desktop-pet'
const dist = path.resolve(__dirname, '../dist')
const size = { width: 246, height: 210 }
let pet
let main
let drag
app.setName('Virtual Pet')
protocol.registerSchemesAsPrivileged([{ scheme: 'momo', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

function secure(window, expectedOrigin) {
  const contents = window.webContents
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event, url) => {
    const target = new URL(url)
    if (target.protocol + '//' + target.host !== expectedOrigin || window === pet && url !== overlayUrl) event.preventDefault()
  })
}

function openMain() {
  if (main && !main.isDestroyed()) { main.focus(); return }
  main = new BrowserWindow({ width: 1150, height: 810 })
  secure(main, base)
  void main.loadURL(base)
}

function placePet() {
  if (!pet || pet.isDestroyed()) return
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  pet.setPosition(area.x + area.width - size.width - 16, area.y + area.height - size.height - 12)
}

function showPet() {
  if (pet && !pet.isDestroyed()) { pet.showInactive(); return }
  pet = new BrowserWindow({
    ...size,
    title: 'Virtual Pet',
    frame: false,
    transparent: true,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'desktop-pet-preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  })
  secure(pet, base)
  pet.on('closed', () => { drag = null })
  placePet()
  if (process.platform === 'darwin') pet.setVisibleOnAllWorkspaces(true)
  pet.once('ready-to-show', () => {
    pet.showInactive()
    if (process.platform === 'darwin' || process.platform === 'win32') pet.setIgnoreMouseEvents(true, { forward: true })
  })
  void pet.loadURL(overlayUrl).catch(error => {
    console.error('Could not open the desktop pet.', error.message)
    app.quit()
  })
}

function fromPet(event) {
  return pet && !pet.isDestroyed() && event.sender === pet.webContents && event.senderFrame?.url === overlayUrl
}

ipcMain.on('desktop-pet:mouse', (event, accept) => {
  if (!fromPet(event) || typeof accept !== 'boolean' || drag || process.platform === 'linux') return
  pet.setIgnoreMouseEvents(!accept, { forward: true })
})
ipcMain.on('desktop-pet:drag-start', (event, x, y) => {
  if (!fromPet(event) || !Number.isFinite(x) || !Number.isFinite(y)) return
  const [left, top] = pet.getPosition()
  drag = { offsetX: x - left, offsetY: y - top }
})
ipcMain.on('desktop-pet:drag-move', (event, x, y) => {
  if (!fromPet(event) || !drag || !Number.isFinite(x) || !Number.isFinite(y)) return
  const area = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea
  const left = Math.max(area.x, Math.min(area.x + area.width - size.width, x - drag.offsetX))
  const top = Math.max(area.y, Math.min(area.y + area.height - size.height, y - drag.offsetY))
  pet.setPosition(Math.round(left), Math.round(top))
})
ipcMain.on('desktop-pet:drag-end', event => {
  if (fromPet(event)) drag = null
})
ipcMain.on('desktop-pet:close', event => { if (fromPet(event)) pet.close() })
ipcMain.on('desktop-pet:menu', event => {
  if (!fromPet(event)) return
  Menu.buildFromTemplate([
    { label: 'Open Virtual Pet', click: openMain },
    { label: 'Move to current display', click: placePet },
    { type: 'separator' },
    { label: 'Quit Virtual Pet', click: () => app.quit() },
  ]).popup({ window: pet })
})
app.on('window-all-closed', () => app.quit())
app.whenReady().then(() => {
  protocol.handle('momo', request => {
    const url = new URL(request.url)
    const relative = decodeURIComponent(url.pathname)
    const file = path.resolve(dist, '.' + relative)
    if (url.host !== 'app' || (file !== dist && !file.startsWith(dist + path.sep))) return new Response(null, { status: 404 })
    const route = path.extname(file) ? file : path.join(dist, 'index.html')
    if (!existsSync(route)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(route).toString())
  })
  showPet()
})
