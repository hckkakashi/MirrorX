import type { DeviceState } from './devices'
import type { MirrorState } from './mirror'
import type { Settings } from './settings'

export const IPC = {
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  getDevices: 'devices:get',
  refreshDevices: 'devices:refresh',
  devicesChanged: 'devices:changed',
  getMirror: 'mirror:get',
  startMirror: 'mirror:start',
  stopMirror: 'mirror:stop',
  mirrorChanged: 'mirror:changed'
} as const

/** The complete API available to the renderer as `window.mirrorx`. */
export interface MirrorXApi {
  getSettings(): Promise<Settings>
  saveSettings(settings: Settings): Promise<void>
  getDevices(): Promise<DeviceState>
  refreshDevices(): Promise<void>
  /** Returns a function that removes the listener. */
  onDevicesChanged(listener: (state: DeviceState) => void): () => void
  getMirror(): Promise<MirrorState>
  /** Uses the saved settings. The serial must belong to a connected, authorized phone. */
  startMirror(serial: string): Promise<void>
  stopMirror(): Promise<void>
  onMirrorChanged(listener: (state: MirrorState) => void): () => void
}
