import type { Settings } from '../shared/settings'

/** Arguments checked against `scrcpy --help` of the bundled version, 5.2. */
export function buildScrcpyArgs(serial: string, settings: Settings): string[] {
  return [
    `--serial=${serial}`,
    '--no-control',
    // Audio is on unless disabled. Its defaults are kept: Opus at 128 kbps, 50 ms buffer.
    ...(settings.audio ? [] : ['--no-audio']),
    '--video-codec=h264',
    `--max-size=${settings.maxSize}`,
    `--max-fps=${settings.maxFps}`,
    `--video-bit-rate=${settings.bitRateMbps}M`,
    '--window-title=MirrorX - Phone screen'
  ]
}

/** True when the phone cannot send audio. scrcpy then goes on with video only. */
export function isAudioUnavailable(line: string): boolean {
  return /Demuxer 'audio': stream (?:explicitly disabled|configuration error)/.test(line)
}

/** scrcpy logs "Texture: 864x1920" or "Texture (D3D11VA): 864x1920" on the first frame. */
export function parseVideoSize(line: string): string | null {
  return /INFO: Texture(?: \([^)]*\))?: (\d+x\d+)/.exec(line)?.[1] ?? null
}
