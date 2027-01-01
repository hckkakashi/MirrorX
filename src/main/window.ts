import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow } from 'electron'

const indexFile = join(__dirname, '../renderer/index.html')

// The dev server URL is ignored in a packaged app, so it cannot load remote content.
const appUrl =
  (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) || pathToFileURL(indexFile).href

export function isAppUrl(url: string): boolean {
  try {
    const actual = new URL(url)
    const expected = new URL(appUrl)
    return (
      actual.protocol === expected.protocol &&
      actual.host === expected.host &&
      actual.pathname === expected.pathname
    )
  } catch {
    return false
  }
}

export function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'MirrorX',
    width: 480,
    height: 790,
    minWidth: 400,
    minHeight: 480,
    show: false,
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  })
  window.once('ready-to-show', () => window.show())
  void window.loadURL(appUrl)
  return window
}
