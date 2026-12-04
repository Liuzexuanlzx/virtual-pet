/* global require */
/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktopPet', {
  acceptsMouse: accept => ipcRenderer.send('desktop-pet:mouse', accept),
  close: () => ipcRenderer.send('desktop-pet:close'),
  menu: () => ipcRenderer.send('desktop-pet:menu'),
  startDrag: (x, y) => ipcRenderer.send('desktop-pet:drag-start', x, y),
  moveDrag: (x, y) => ipcRenderer.send('desktop-pet:drag-move', x, y),
  endDrag: () => ipcRenderer.send('desktop-pet:drag-end'),
})
