import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '../shared/api'
import { parseSettings } from '../shared/settings'
import type { DeviceMonitor } from './device-monitor'
import type { Mirror } from './mirror'
import { loadSettings, saveSettings } from './settings-store'
import { isAppUrl } from './window'

/** Registers a handler that only answers the top-level frame of our own page. */
function handle(channel: string, handler: (payload: unknown) => unknown): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, payload: unknown) => {
    const frame = event.senderFrame
    if (!frame || frame.parent !== null || !isAppUrl(frame.url)) {
      throw new Error('Request rejected')
    }
    return handler(payload)
  })
}

export function registerIpc(monitor: DeviceMonitor, mirror: Mirror): void {
  handle(IPC.getSettings, () => loadSettings())
  handle(IPC.saveSettings, (payload) => {
    const settings = parseSettings(payload)
    if (!settings) throw new Error('Invalid settings')
    saveSettings(settings)
  })
  handle(IPC.getDevices, () => monitor.getState())
  handle(IPC.refreshDevices, () => monitor.userRefresh())
  handle(IPC.getMirror, () => mirror.getState())
  handle(IPC.startMirror, (payload) => {
    // Only a serial that adb itself reported is ever passed on to scrcpy.
    const device = monitor.getState().devices.find((d) => d.serial === payload)
    if (device?.status !== 'ready') throw new Error('Phone is not ready')
    mirror.start(device.serial, loadSettings())
  })
  handle(IPC.stopMirror, () => mirror.stop())
}
