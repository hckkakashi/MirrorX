import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { app } from 'electron'

export const binDir = app.isPackaged
  ? join(process.resourcesPath, 'bin')
  : join(app.getAppPath(), 'resources', 'bin')

export const adbPath = join(binDir, 'adb', 'adb.exe')

/** Runs adb with an argument list (never through a shell) and returns its stdout. */
export function runAdb(args: string[], timeoutMs = 10_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(adbPath, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: timeoutMs
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(stdout)
      else reject(new Error(`adb ${args[0]} failed (${code ?? 'timed out'}): ${stderr.trim()}`))
    })
  })
}

/** Starts the adb server if needed. Returns true if this call started it. */
export async function startServer(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn(adbPath, ['start-server'], {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: 20_000
    })
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    // 'exit' rather than 'close': the server outlives this process and may hold the pipe open.
    child.on('exit', (code) => {
      if (code === 0) resolve(stderr.includes('daemon started successfully'))
      else reject(new Error(`adb start-server failed (${code ?? 'timed out'}): ${stderr.trim()}`))
    })
  })
}

/** Long-running process that prints whenever a device connects, disconnects or changes state. */
export function spawnTracker(): ChildProcess {
  return spawn(adbPath, ['track-devices'], {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  })
}
