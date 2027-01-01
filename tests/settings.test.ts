import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS, findProfile, parseSettings, PROFILE_IDS, PROFILES } from '../src/shared/settings.ts'

test('accepts valid settings and drops unknown fields', () => {
  assert.deepEqual(parseSettings({ ...DEFAULT_SETTINGS, extra: '--record=x' }), DEFAULT_SETTINGS)
})

test('rejects anything outside the allowed values', () => {
  const bad = [
    null, undefined, 'x', [], {},
    { ...DEFAULT_SETTINGS, maxSize: 4000 },
    { ...DEFAULT_SETTINGS, maxFps: '60' },
    { ...DEFAULT_SETTINGS, bitRateMbps: '8M --no-video' },
    { maxSize: 1920, maxFps: 60 },
    { ...DEFAULT_SETTINGS, audio: 'yes' }
  ]
  for (const input of bad) assert.equal(parseSettings(input), null)
})

test('every profile is valid and recognised, and a changed value is custom', () => {
  for (const id of PROFILE_IDS) {
    const settings = { ...DEFAULT_SETTINGS, ...PROFILES[id].settings }
    assert.deepEqual(parseSettings(settings), settings)
    assert.equal(findProfile(PROFILES[id].settings), id)
  }
  assert.equal(findProfile({ ...DEFAULT_SETTINGS, maxFps: 30 }), null)
})

test('settings saved by version 0.1 still load, with audio on', () => {
  const old = { maxSize: 1280, maxFps: 30, bitRateMbps: 4 }
  assert.deepEqual(parseSettings(old), { ...old, audio: true })
})
