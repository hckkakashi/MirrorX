import { useEffect, useRef, useState } from 'react'
import type { Device, DeviceState, DeviceStatus } from '../shared/devices'

const STATUS_TEXT: Record<DeviceStatus, string> = {
  ready: 'Connected',
  unauthorized: 'Waiting for your approval',
  connecting: 'Connecting…',
  offline: 'Not responding',
  unsupported: 'Not available'
}

const HELP_TEXT: Partial<Record<DeviceStatus, string>> = {
  unauthorized:
    'Unlock your phone and tap Allow when it asks about USB debugging. ' +
    'If nothing appears, unplug the cable and plug it in again.',
  offline: 'Unplug the cable, plug it in again and unlock your phone.',
  unsupported: 'Restart your phone normally, then connect it again.'
}

const displayName = (device: Device): string => device.name ?? device.model ?? device.serial

function summary(state: DeviceState): string {
  if (state.adb === 'starting') return 'Looking for phones…'
  if (state.adb === 'error') return 'Phone detection is not working'
  const count = state.devices.length
  if (count === 0) return 'No phone connected'
  return count === 1 ? '1 phone connected by USB' : `${count} phones connected by USB`
}

export function DevicePanel({ onSelect }: { onSelect: (device: Device | null) => void }) {
  const [state, setState] = useState<DeviceState>({ adb: 'starting', devices: [] })
  const [selected, setSelected] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState('')
  const previous = useRef<Device[]>([])

  useEffect(() => {
    const apply = (next: DeviceState): void => {
      const isPresent = (d: Device): boolean => next.devices.some((n) => n.serial === d.serial)
      const lost = previous.current.find((d) => !isPresent(d))
      const added = next.devices.length > 0 && previous.current.length === 0
      if (lost && next.adb === 'ready') {
        setNotice(`${lost.name ?? lost.model ?? 'Your phone'} was disconnected. Check the USB cable.`)
      } else if (added) {
        setNotice('')
      }
      previous.current = next.devices
      setState(next)
      setSelected((current) => {
        if (next.devices.some((d) => d.serial === current)) return current
        return (next.devices.find((d) => d.status === 'ready') ?? next.devices[0])?.serial ?? null
      })
    }
    const unsubscribe = window.mirrorx.onDevicesChanged(apply)
    window.mirrorx.getDevices().then(apply).catch(console.error)
    return unsubscribe
  }, [])

  const refresh = (): void => {
    setRefreshing(true)
    window.mirrorx
      .refreshDevices()
      .catch(() => setNotice('Could not refresh the device list. Try again.'))
      .finally(() => setRefreshing(false))
  }

  const device = state.devices.find((d) => d.serial === selected)
  useEffect(() => onSelect(device ?? null), [device, onSelect])
  const help = device && HELP_TEXT[device.status]

  return (
    <section>
      <div className="heading">
        <h2>Device</h2>
        <button onClick={refresh} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh Devices'}
        </button>
      </div>
      <p role="status">{summary(state)}</p>
      {state.error && <p className="error">{state.error}</p>}
      {notice && <p className="error">{notice}</p>}
      {state.adb === 'ready' && state.devices.length === 0 && (
        <p className="hint">
          Connect your phone with a USB data cable and turn on USB debugging in Settings &gt;
          Developer options.
        </p>
      )}

      {state.devices.length > 1 && (
        <label className="row">
          <span>Phone</span>
          <select value={selected ?? ''} onChange={(e) => setSelected(e.target.value)}>
            {state.devices.map((d) => (
              <option key={d.serial} value={d.serial}>
                {displayName(d)} ({d.serial})
              </option>
            ))}
          </select>
        </label>
      )}

      {device && (
        <dl>
          <dt>Status</dt>
          <dd>{STATUS_TEXT[device.status]}</dd>
          {device.name && (
            <>
              <dt>Name</dt>
              <dd>{device.name}</dd>
            </>
          )}
          {device.manufacturer && (
            <>
              <dt>Manufacturer</dt>
              <dd>{device.manufacturer}</dd>
            </>
          )}
          {device.model && (
            <>
              <dt>Model</dt>
              <dd>{device.model}</dd>
            </>
          )}
          {device.androidVersion && (
            <>
              <dt>Android version</dt>
              <dd>{device.androidVersion}</dd>
            </>
          )}
        </dl>
      )}
      {help && <p className="hint">{help}</p>}
    </section>
  )
}
