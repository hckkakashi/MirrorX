export type DeviceStatus = 'ready' | 'unauthorized' | 'connecting' | 'offline' | 'unsupported'

export interface Device {
  serial: string
  status: DeviceStatus
  /** Filled in once the phone is authorized and has answered. */
  manufacturer?: string
  model?: string
  name?: string
  androidVersion?: string
}

export interface DeviceState {
  adb: 'starting' | 'ready' | 'error'
  /** User-facing message when adb is 'error'. */
  error?: string
  devices: Device[]
}
