import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type MirrorXApi } from '../shared/api'

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: unknown, value: T): void => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

// Only these named functions are exposed. ipcRenderer itself never reaches the page.
const api: MirrorXApi = {
  getSettings: () => ipcRenderer.invoke(IPC.getSettings),
  saveSettings: (settings) => ipcRenderer.invoke(IPC.saveSettings, settings),
  getDevices: () => ipcRenderer.invoke(IPC.getDevices),
  refreshDevices: () => ipcRenderer.invoke(IPC.refreshDevices),
  onDevicesChanged: (listener) => subscribe(IPC.devicesChanged, listener),
  getMirror: () => ipcRenderer.invoke(IPC.getMirror),
  startMirror: (serial) => ipcRenderer.invoke(IPC.startMirror, serial),
  stopMirror: () => ipcRenderer.invoke(IPC.stopMirror),
  onMirrorChanged: (listener) => subscribe(IPC.mirrorChanged, listener)
}

contextBridge.exposeInMainWorld('mirrorx', api)
