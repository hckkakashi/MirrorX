import type { ChildProcess } from 'node:child_process'
import type { DeviceState } from '../shared/devices'
import { runAdb, spawnTracker, startServer } from './adb'
import { DETAILS_COMMAND, parseDetails, parseDevices, type DeviceDetails } from './adb-parse'

const ADB_ERROR =
  'ADB could not be started. Close other Android tools, then select Refresh Devices. ' +
  'If that does not help, reinstall MirrorX.'
const RESTART_DELAYS_MS = [1_000, 3_000, 10_000]

/**
 * Keeps the list of connected phones up to date. It waits for adb to report a change
 * instead of polling, so it costs nothing while nothing happens.
 */
export class DeviceMonitor {
  private state: DeviceState = { adb: 'starting', devices: [] }
  private readonly details = new Map<string, DeviceDetails>()
  private tracker: ChildProcess | null = null
  private starting: Promise<void> | null = null
  private updating: Promise<void> | null = null
  private updateAgain = false
  private restartTimer: NodeJS.Timeout | undefined
  private failures = 0
  private ownsServer = false
  private stopped = false
  private readonly onChange: (state: DeviceState) => void

  constructor(onChange: (state: DeviceState) => void) {
    this.onChange = onChange
  }

  getState(): DeviceState {
    return this.state
  }

  /** Starts adb and the tracker if they are not running, then reads the device list. */
  async refresh(): Promise<void> {
    if (!this.tracker) {
      this.starting ??= this.start().finally(() => (this.starting = null))
      await this.starting
    }
    if (this.tracker) await this.update()
  }

  /**
   * Refresh requested by the user. On Windows adb can lose a phone that is still plugged in
   * and only finds it again after its server restarts, so do that when the list is empty.
   */
  async userRefresh(): Promise<void> {
    this.failures = 0
    // A server that has only just started may not have listed its phones yet.
    const wasRunning = this.tracker !== null
    await this.refresh()
    if (!wasRunning) return
    if (this.state.adb !== 'ready' || this.state.devices.length > 0 || !this.ownsServer) return
    const tracker = this.tracker
    this.tracker = null
    tracker?.kill()
    await runAdb(['kill-server']).catch(console.error)
    await this.refresh()
  }

  async stop(): Promise<void> {
    this.stopped = true
    clearTimeout(this.restartTimer)
    await this.starting
    this.tracker?.kill()
    this.tracker = null
    // Leave the server alone if another tool, such as Android Studio, started it.
    if (this.ownsServer) await runAdb(['kill-server'], 3_000).catch(() => undefined)
  }

  private async start(): Promise<void> {
    clearTimeout(this.restartTimer)
    try {
      if (await startServer()) this.ownsServer = true
    } catch (error) {
      this.fail(error)
      return
    }
    if (this.stopped) return
    const tracker = spawnTracker()
    this.tracker = tracker
    tracker.stdout?.on('data', () => void this.update())
    const onEnd = (): void => {
      // Already handled, or replaced on purpose.
      if (this.tracker !== tracker || this.stopped) return
      this.tracker = null
      this.fail(new Error('adb track-devices ended'))
    }
    tracker.on('error', onEnd)
    tracker.on('exit', onEnd)
  }

  /** Runs one update at a time. Changes that arrive meanwhile trigger one more pass. */
  private update(): Promise<void> {
    if (this.updating) {
      this.updateAgain = true
      return this.updating
    }
    this.updating = (async () => {
      do {
        this.updateAgain = false
        await this.readDevices()
      } while (this.updateAgain && !this.stopped)
    })().finally(() => (this.updating = null))
    return this.updating
  }

  private async readDevices(): Promise<void> {
    try {
      const devices = parseDevices(await runAdb(['devices', '-l']))
      for (const serial of this.details.keys()) {
        if (!devices.some((d) => d.serial === serial)) this.details.delete(serial)
      }
      await Promise.all(
        devices
          .filter((d) => d.status === 'ready' && !this.details.has(d.serial))
          .map(async ({ serial }) => {
            try {
              const output = await runAdb(['-s', serial, 'shell', DETAILS_COMMAND])
              this.details.set(serial, parseDetails(output))
            } catch (error) {
              // The phone may have been unplugged. It is still listed, without details.
              console.error(error)
            }
          })
      )
      this.failures = 0
      this.publish({
        adb: 'ready',
        devices: devices.map((d) => ({ ...d, ...this.details.get(d.serial) }))
      })
    } catch (error) {
      // If the server died, the tracker ends too and schedules the restart.
      console.error(error)
      this.publish({ adb: 'error', error: ADB_ERROR, devices: [] })
    }
  }

  private fail(error: unknown): void {
    if (this.stopped) return
    console.error(error)
    this.details.clear()
    this.publish({ adb: 'error', error: ADB_ERROR, devices: [] })
    const delay = RESTART_DELAYS_MS[this.failures++]
    if (delay !== undefined) {
      clearTimeout(this.restartTimer)
      this.restartTimer = setTimeout(() => void this.refresh(), delay)
    }
  }

  private publish(state: DeviceState): void {
    if (this.stopped) return
    this.state = state
    this.onChange(state)
  }
}
