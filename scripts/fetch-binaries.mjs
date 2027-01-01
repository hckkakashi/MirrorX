// Downloads the pinned third-party binaries into resources/bin and verifies their SHA-256.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const PACKAGES = [
  {
    name: 'adb',
    version: '37.0.3',
    url: 'https://dl.google.com/android/repository/platform-tools_r37.0.3-win.zip',
    sha256: '89d108360a3bf2924d3bea837239edaccc22fd6ff5befd3787c4348a9fe4f09d',
    root: 'platform-tools',
    files: ['adb.exe', 'AdbWinApi.dll', 'AdbWinUsbApi.dll', 'NOTICE.txt']
  },
  {
    name: 'scrcpy',
    version: '5.2',
    url: 'https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-win64-v5.2.zip',
    sha256: 'f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa',
    root: 'scrcpy-win64-v5.2',
    // Its adb.exe is left out: scrcpy is told to use the one above.
    files: [
      'scrcpy.exe',
      'scrcpy-server',
      'SDL3.dll',
      'avcodec-63.dll',
      'avformat-63.dll',
      'avutil-61.dll',
      'swresample-7.dll',
      'libusb-1.0.dll',
      'scrcpy.png',
      'disconnected.png',
      'LICENSE.txt'
    ]
  }
]

const binDir = resolve(import.meta.dirname, '../resources/bin')
// Windows' own bsdtar reads zip files; a tar found on PATH may not.
const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')

for (const pkg of PACKAGES) {
  const target = join(binDir, pkg.name)
  const marker = join(target, 'version.txt')
  const complete = pkg.files.every((file) => existsSync(join(target, file)))
  if (complete && existsSync(marker) && readFileSync(marker, 'utf8') === pkg.sha256) {
    console.log(`${pkg.name} ${pkg.version} is already present`)
    continue
  }

  console.log(`Downloading ${pkg.name} ${pkg.version}`)
  const response = await fetch(pkg.url)
  if (!response.ok) throw new Error(`${pkg.url} returned HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const actual = createHash('sha256').update(data).digest('hex')
  if (actual !== pkg.sha256) {
    throw new Error(`Checksum mismatch for ${pkg.name}: expected ${pkg.sha256}, got ${actual}`)
  }

  const work = mkdtempSync(join(tmpdir(), 'mirrorx-'))
  try {
    const archive = join(work, 'package.zip')
    writeFileSync(archive, data)
    const result = spawnSync(tar, ['-xf', archive, '-C', work], { stdio: 'inherit' })
    if (result.status !== 0) throw new Error(`Could not extract ${pkg.name}`)
    mkdirSync(target, { recursive: true })
    for (const file of pkg.files) cpSync(join(work, pkg.root, file), join(target, file))
    writeFileSync(marker, pkg.sha256)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
  console.log(`${pkg.name} ${pkg.version} installed`)
}
