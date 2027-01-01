import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScrcpyArgs, isAudioUnavailable, parseVideoSize } from '../src/main/scrcpy-args.ts'
import { DEFAULT_SETTINGS } from '../src/shared/settings.ts'

test('builds the launch arguments from the settings', () => {
  const args = buildScrcpyArgs('ABC123', DEFAULT_SETTINGS)
  for (const expected of [
    '--serial=ABC123',
    '--no-control',
    '--video-codec=h264',
    '--max-size=1920',
    '--max-fps=60',
    '--video-bit-rate=8M'
  ]) {
    assert.ok(args.includes(expected), expected)
  }
})

test('reads the video size from scrcpy output', () => {
  assert.equal(parseVideoSize('INFO: Texture (D3D11VA): 864x1920'), '864x1920')
  assert.equal(parseVideoSize('INFO: Texture: 1920x864'), '1920x864')
  assert.equal(parseVideoSize('INFO: Renderer: direct3d11'), null)
})

test('audio is only disabled when the setting is off', () => {
  assert.ok(!buildScrcpyArgs('A', DEFAULT_SETTINGS).includes('--no-audio'))
  assert.ok(buildScrcpyArgs('A', { ...DEFAULT_SETTINGS, audio: false }).includes('--no-audio'))
})

test('notices when the phone cannot send audio', () => {
  assert.ok(isAudioUnavailable("WARN: Demuxer 'audio': stream explicitly disabled by the device"))
  assert.ok(!isAudioUnavailable("DEBUG: Demuxer 'audio': starting thread"))
})
