import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseDetails, parseDevices } from '../src/main/adb-parse.ts'

test('reads every device state and ignores headers and daemon messages', () => {
  const output = [
    '* daemon started successfully',
    'List of devices attached',
    'AAA111                 device product:p model:M device:d transport_id:1',
    'BBB222                 unauthorized transport_id:2',
    'CCC333                 offline transport_id:3',
    'DDD444                 authorizing transport_id:4',
    'EEE555                 recovery transport_id:5',
    ''
  ].join('\r\n')
  assert.deepEqual(parseDevices(output), [
    { serial: 'AAA111', status: 'ready' },
    { serial: 'BBB222', status: 'unauthorized' },
    { serial: 'CCC333', status: 'offline' },
    { serial: 'DDD444', status: 'connecting' },
    { serial: 'EEE555', status: 'unsupported' }
  ])
})

test('ignores wireless devices and emulators', () => {
  const output = [
    '192.168.1.5:5555 device',
    'adb-XYZ-abc._adb-tls-connect._tcp device',
    'emulator-5554 device'
  ].join('\n')
  assert.deepEqual(parseDevices(output), [])
})

test('reads details and tolerates missing properties', () => {
  assert.deepEqual(parseDetails('Google\r\nPixel 8\r\n\r\n15\r\n'), {
    manufacturer: 'Google',
    model: 'Pixel 8',
    name: undefined,
    androidVersion: '15'
  })
})
