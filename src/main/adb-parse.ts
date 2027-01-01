import type { Device, DeviceStatus } from '../shared/devices'

const STATUS: Record<string, DeviceStatus> = {
  device: 'ready',
  unauthorized: 'unauthorized',
  authorizing: 'connecting',
  connecting: 'connecting',
  offline: 'offline'
}

// Network devices are listed as host:port or as an mDNS service name.
const isUsbSerial = (serial: string): boolean =>
  !/:\d+$/.test(serial) && !serial.includes('._tcp') && !serial.startsWith('emulator-')

/** Parses `adb devices -l`, keeping USB devices only. */
export function parseDevices(output: string): Device[] {
  const devices: Device[] = []
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('List of devices') || line.startsWith('*')) continue
    const match = /^(\S+)\s+(\S+)/.exec(line)
    if (!match) continue
    const [, serial, state] = match
    if (!serial || !state || !isUsbSerial(serial)) continue
    devices.push({ serial, status: STATUS[state] ?? 'unsupported' })
  }
  return devices
}

const PROPERTIES = [
  'ro.product.manufacturer',
  'ro.product.model',
  'ro.product.marketname',
  'ro.build.version.release'
]

/** Constant command run on the phone. It never contains user input. */
export const DETAILS_COMMAND = PROPERTIES.map((property) => `getprop ${property}`).join('; ')

export type DeviceDetails = Pick<Device, 'manufacturer' | 'model' | 'name' | 'androidVersion'>

/** Parses the output of DETAILS_COMMAND, one line per property. */
export function parseDetails(output: string): DeviceDetails {
  const lines = output.split(/\r?\n/).map((line) => line.trim() || undefined)
  const [manufacturer, model, name, androidVersion] = lines
  return { manufacturer, model, name, androidVersion }
}
