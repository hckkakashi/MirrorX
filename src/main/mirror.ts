import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { MirrorState } from '../shared/mirror'
import type { Settings } from '../shared/settings'
import { adbPath, binDir, runAdb } from './adb'
import { buildScrcpyArgs, isAudioUnavailable, parseVideoSize } from './scrcpy-args'

const scrcpyPath = join(binDir, 'scrcpy', 'scrcpy.exe')
const taskkillPath = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'taskkill.exe')

const START_TIMEOUT_MS = 30_000
const STOP_TIMEOUT_MS = 4_000
// There is nothing on screen to close gracefully yet.
const STOP_WHILE_STARTING_TIMEOUT_MS = 1_000

// Documented scrcpy exit codes.
const EXIT_OK = 0
const EXIT_DISCONNECTED = 2

// The brackets stop pkill from matching the phone shell that runs this very command.
const END_SERVER_COMMAND = "pkill -f '[c]om.genymobile.scrcpy.Server'"

const ERRORS = {
  missing: 'The mirroring program could not be opened. Reinstall MirrorX.',
  start: 'Mirroring could not start. Unlock your phone, reconnect the cable and try again.',
  timeout: 'Your phone did not send any video. Unlock it and try again.',
  disconnected: 'Mirroring stopped because the phone was disconnected. Check the USB cable.',
  crashed: 'Mirroring stopped unexpectedly. Select Start Mirroring to try again.'
}

/**
 * After a crash or a forced stop, scrcpy's helper on the phone keeps waiting for the screen
 * to change before it notices. End it now so it does not use the phone's resources.
 */
async function endPhoneServer(serial: string): Promise<void> {
  // pkill fails when there is nothing to end, and the phone may be gone. Both are fine.
  await runAdb(['-s', serial, 'shell', END_SERVER_COMMAND], 3_000).catch(() => undefined)
}

/** Runs at most one scrcpy process and reports what it is doing. */
export class Mirror {
  private state: MirrorState = { status: 'idle' }
  private child: ChildProcess | null = null
  private exited: Promise<void> = Promise.resolve()
  private timedOut = false
  private forced = false
  private readonly onChange: (state: MirrorState) => void

  constructor(onChange: (state: MirrorState) => void) {
    this.onChange = onChange
  }

  getState(): MirrorState {
    return this.state
  }

  start(serial: string, settings: Settings): void {
    if (this.state.status !== 'idle') return
    this.timedOut = false
    this.forced = false
    this.publish({ status: 'starting' })

    const child = spawn(scrcpyPath, buildScrcpyArgs(serial, settings), {
      shell: false,
      windowsHide: true, // Hides the console only; the video window is still shown.
      stdio: ['ignore', 'pipe', 'pipe'],
      // Share one adb so that two versions never fight over the server.
      env: { ...process.env, ADB: adbPath }
    })
    this.child = child

    const startTimer = setTimeout(() => {
      this.timedOut = true
      void this.stop()
    }, START_TIMEOUT_MS)

    const onLine = (line: string): void => {
      if (this.child !== child) return
      if (isAudioUnavailable(line)) this.publish({ ...this.state, audioUnavailable: true })
      const videoSize = parseVideoSize(line)
      if (!videoSize) return
      clearTimeout(startTimer)
      // Logged again with a new size when the phone rotates.
      if (this.state.status !== 'stopping') {
        this.publish({ ...this.state, status: 'running', videoSize })
      }
    }
    createInterface({ input: child.stdout }).on('line', onLine)
    createInterface({ input: child.stderr }).on('line', (line) => {
      console.error('[scrcpy]', line)
      onLine(line)
    })

    this.exited = new Promise((resolve) => {
      const finish = (error?: string): void => {
        if (this.child !== child) return
        clearTimeout(startTimer)
        this.child = null
        this.publish({ status: 'idle', error })
        resolve()
      }
      child.on('error', (error) => {
        console.error(error)
        // 'error' can also mean a failed kill, in which case the process is still running.
        if (child.pid === undefined) finish(ERRORS.missing)
      })
      child.on('exit', (code) => {
        const error = this.exitMessage(code)
        const closedCleanly = code === EXIT_OK || code === EXIT_DISCONNECTED
        if (closedCleanly && !this.forced) finish(error)
        else void endPhoneServer(serial).then(() => finish(error))
      })
    })
  }

  /** Closes the scrcpy window so it can clean up on the phone, and forces it if it hangs. */
  async stop(): Promise<void> {
    const child = this.child
    if (!child?.pid) return
    if (this.state.status !== 'stopping') {
      const timeout =
        this.state.status === 'starting' ? STOP_WHILE_STARTING_TIMEOUT_MS : STOP_TIMEOUT_MS
      this.publish({ ...this.state, status: 'stopping' })
      // Without /F this asks the window to close, like clicking its X button.
      spawn(taskkillPath, ['/PID', String(child.pid)], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore'
      })
        .on('error', () => this.forceStop(child))
        // It fails while scrcpy is still starting, because there is no window to close yet.
        .on('exit', (code) => code !== 0 && this.forceStop(child))
      const forceTimer = setTimeout(() => this.forceStop(child), timeout)
      void this.exited.then(() => clearTimeout(forceTimer))
    }
    await this.exited
  }

  /** Ends scrcpy together with the adb processes it started. */
  private forceStop(child: ChildProcess): void {
    if (this.forced || child.exitCode !== null) return
    this.forced = true
    spawn(taskkillPath, ['/PID', String(child.pid), '/T', '/F'], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore'
    })
      .on('error', () => child.kill())
      .on('exit', (code) => code !== 0 && child.kill())
  }

  private exitMessage(code: number | null): string | undefined {
    if (this.timedOut) return ERRORS.timeout
    if (this.state.status === 'stopping' || code === EXIT_OK) return undefined
    if (code === EXIT_DISCONNECTED) return ERRORS.disconnected
    return this.state.status === 'starting' ? ERRORS.start : ERRORS.crashed
  }

  private publish(state: MirrorState): void {
    this.state = state
    this.onChange(state)
  }
}
