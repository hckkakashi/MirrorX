// Measures the phone without mirroring and with each performance profile.
// Play a full-screen 60 FPS video on the phone first. Usage: npm run benchmark [-- seconds]
// Everything is read from the phone and from scrcpy. Nothing is estimated.
import { spawn, spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as sleep } from 'node:timers/promises'
import { buildScrcpyArgs } from '../src/main/scrcpy-args.ts'
import { DEFAULT_SETTINGS, PROFILES, type Settings } from '../src/shared/settings.ts'

const SECONDS = Math.max(3, Number(process.argv[2]) || 10)
const SETTLE_MS = 3_000
const MIN_PHONE_FPS = 20

const bin = resolve(import.meta.dirname, '../resources/bin')
const adb = resolve(bin, 'adb/adb.exe')
const scrcpy = resolve(bin, 'scrcpy/scrcpy.exe')

function runAdb(...args: string[]): string {
  const result = spawnSync(adb, args, { encoding: 'utf8', timeout: 20_000, windowsHide: true })
  if (result.status !== 0) throw new Error(`adb ${args[0]} failed: ${result.stderr}`)
  return result.stdout
}

const startedServer = spawnSync(adb, ['start-server'], {
  encoding: 'utf8',
  windowsHide: true
}).stderr.includes('started successfully')
await sleep(1_000)
const ready = runAdb('devices')
  .split(/\r?\n/)
  .map((line) => line.split('\t'))
  .filter(([, state]) => state === 'device')
const serial = ready[0]?.[0]

const shell = (command: string): string => runAdb('-s', serial ?? '', 'shell', command)

interface Sample {
  busy: number
  total: number
  /** kHz x time and time, summed per CPU cluster. */
  clusters: { weighted: number; time: number }[]
  availableMb: number
  batteryC: number
  cpuC: number
}

const SAMPLE_COMMAND = [
  'head -1 /proc/stat',
  'grep MemAvailable /proc/meminfo',
  'dumpsys battery | grep temperature',
  'echo ==',
  'for f in /sys/devices/system/cpu/cpufreq/policy*/stats/time_in_state; do cat $f; echo --; done',
  'echo ==',
  'dumpsys thermalservice | sed -n "/Current temperatures from HAL/,/Current cooling/p"'
].join('; ')

function sample(): Sample {
  const [head = '', freq = '', thermal = ''] = shell(SAMPLE_COMMAND).split(/^==\r?$/m)
  const cpu = (/^cpu\s+(.+)$/m.exec(head)?.[1] ?? '').trim().split(/\s+/).map(Number)
  const total = cpu.slice(0, 8).reduce((sum, value) => sum + value, 0)
  const idle = (cpu[3] ?? 0) + (cpu[4] ?? 0)
  const clusters = freq
    .split(/^--\r?$/m)
    .filter((block) => block.trim())
    .map((block) => {
      let weighted = 0
      let time = 0
      for (const line of block.trim().split(/\r?\n/)) {
        const [khz = 0, ticks = 0] = line.trim().split(/\s+/).map(Number)
        weighted += khz * ticks
        time += ticks
      }
      return { weighted, time }
    })
  const cpuTemps = [...thermal.matchAll(/mValue=([\d.]+), mType=0/g)].map((m) => Number(m[1]))
  return {
    busy: total - idle,
    total,
    clusters,
    availableMb: Number(/MemAvailable:\s+(\d+)/.exec(head)?.[1]) / 1024,
    batteryC: Number(/temperature: (\d+)/.exec(head)?.[1]) / 10,
    cpuC: cpuTemps.length ? Math.max(...cpuTemps) : NaN
  }
}

/** Frame counts of the busiest layer on the phone, which is the video or game being shown. */
function phoneFrames(): { frames: number; dropped: number } {
  const dump = shell('dumpsys SurfaceFlinger --timestats -dump')
  let best = { frames: 0, dropped: 0 }
  for (const layer of dump.split(/^layerName = /m).slice(1)) {
    const frames = Number(/^totalFrames = (\d+)/m.exec(layer)?.[1] ?? 0)
    const dropped = Number(/^droppedFrames = (\d+)/m.exec(layer)?.[1] ?? 0)
    if (frames > best.frames) best = { frames, dropped }
  }
  return best
}

const resetFrames = (): string => shell('dumpsys SurfaceFlinger --timestats -clear -enable')

async function measure(label: string, settings: Settings | null) {
  const fps: number[] = []
  let skipped = 0
  let videoSize = '-'
  let recording = false
  const child =
    settings &&
    spawn(scrcpy, [...buildScrcpyArgs(serial ?? '', settings), '--print-fps'], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, ADB: adb }
    })
  const exited = child && new Promise<void>((done) => child.on('exit', () => done()))
  if (child) {
    createInterface({ input: child.stdout }).on('line', (line) => {
      videoSize = /Texture.*: (\d+x\d+)/.exec(line)?.[1] ?? videoSize
      const match = /INFO: (\d+) fps(?: \(\+(\d+) frames skipped\))?/.exec(line)
      if (!match || !recording) return
      fps.push(Number(match[1]))
      skipped += Number(match[2] ?? 0)
    })
  }
  try {
    await sleep(SETTLE_MS)
    resetFrames()
    const before = sample()
    const startedAt = Date.now()
    recording = true
    await sleep(SECONDS * 1_000)
    recording = false
    const after = sample()
    const elapsed = (Date.now() - startedAt) / 1_000
    const phone = phoneFrames()
    if (child && child.exitCode !== null) throw new Error(`scrcpy stopped during "${label}"`)
    const clock = after.clusters.map((cluster, i) => {
      const start = before.clusters[i] ?? { weighted: 0, time: 0 }
      return Math.round((cluster.weighted - start.weighted) / (cluster.time - start.time) / 1_000)
    })
    const mean = fps.reduce((sum, value) => sum + value, 0) / fps.length
    return {
      test: label,
      'phone CPU %': +((100 * (after.busy - before.busy)) / (after.total - before.total)).toFixed(1),
      'CPU clock MHz': clock.join(' / '),
      'free RAM MB': Math.round(after.availableMb),
      'battery °C': after.batteryC,
      'CPU °C': after.cpuC,
      'phone FPS': +(phone.frames / elapsed).toFixed(1),
      'phone dropped': phone.dropped,
      'mirror size': videoSize,
      'mirror FPS avg': fps.length ? +mean.toFixed(1) : '-',
      'mirror FPS min': fps.length ? Math.min(...fps) : '-',
      'mirror skipped': child ? skipped : '-'
    }
  } finally {
    if (child?.pid && child.exitCode === null) {
      spawnSync('taskkill', ['/PID', String(child.pid)], { windowsHide: true })
      await Promise.race([exited, sleep(4_000)])
      if (child.exitCode === null) child.kill()
    }
  }
}

try {
  if (!serial) throw new Error('No authorized phone is connected.')
  resetFrames()
  await sleep(3_000)
  const motion = phoneFrames().frames / 3
  if (motion < MIN_PHONE_FPS) {
    throw new Error(
      `The phone screen is nearly still (${motion.toFixed(0)} FPS). ` +
        'Play a full-screen 60 FPS video on the phone and run this again.'
    )
  }
  // The video's own load drifts, so each profile is compared with the unmirrored
  // measurements directly before and after it instead of with a single baseline.
  const results = [await measure('No mirroring', null)]
  const profiles = Object.values(PROFILES)
  for (const { label, settings } of profiles) {
    results.push(await measure(label, { ...DEFAULT_SETTINGS, ...settings }), await measure('No mirroring', null))
  }
  console.table(results)
  console.table(
    profiles.map(({ label }, index) => {
      const at = index * 2 + 1
      const change = (key: 'phone CPU %' | 'phone FPS' | 'free RAM MB'): string => {
        const [before, during, after] = [results[at - 1], results[at], results[at + 1]]
        const baseline = ((before?.[key] ?? NaN) + (after?.[key] ?? NaN)) / 2
        const spread = Math.abs((before?.[key] ?? NaN) - (after?.[key] ?? NaN))
        const difference = (during?.[key] ?? NaN) - baseline
        return `${difference >= 0 ? '+' : ''}${difference.toFixed(1)} (baselines differ by ${spread.toFixed(1)})`
      }
      return {
        profile: label,
        'phone CPU points': change('phone CPU %'),
        'phone FPS': change('phone FPS'),
        'free RAM MB': change('free RAM MB')
      }
    })
  )
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  // The phone may have been unplugged, so failures here are ignored.
  const cleanUp = (...args: string[]): void => {
    spawnSync(adb, args, { timeout: 10_000, windowsHide: true })
  }
  if (serial) cleanUp('-s', serial, 'shell', 'dumpsys SurfaceFlinger --timestats -disable')
  if (startedServer) cleanUp('kill-server')
}
