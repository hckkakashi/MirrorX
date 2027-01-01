import { app, BrowserWindow, Menu, session } from 'electron'
import { IPC } from '../shared/api'
import { DeviceMonitor } from './device-monitor'
import { registerIpc } from './ipc'
import { Mirror } from './mirror'
import { createWindow, isAppUrl } from './window'

let mainWindow: BrowserWindow | null = null
let cleanedUp = false

const monitor = new DeviceMonitor((state) => {
  mainWindow?.webContents.send(IPC.devicesChanged, state)
})

const mirror = new Mirror((state) => {
  mainWindow?.webContents.send(IPC.mirrorChanged, state)
})

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => {
      if (!isAppUrl(event.url)) event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  app.on('window-all-closed', () => app.quit())

  // Hold the exit until the scrcpy and adb processes we started have been stopped.
  app.on('will-quit', (event) => {
    if (cleanedUp) return
    event.preventDefault()
    void mirror
      .stop()
      .then(() => monitor.stop())
      .finally(() => {
        cleanedUp = true
        // Electron ignores quit() until the cancelled quit has fully unwound.
        setImmediate(() => app.quit())
      })
  })

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false)
    )
    session.defaultSession.setPermissionCheckHandler(() => false)
    registerIpc(monitor, mirror)
    mainWindow = createWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })
    void monitor.refresh()
  })
}
