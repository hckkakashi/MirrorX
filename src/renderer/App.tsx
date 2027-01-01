import { useEffect, useState } from 'react'
import type { Device } from '../shared/devices'
import { DevicePanel } from './DevicePanel'
import { MirrorPanel } from './MirrorPanel'
import {
  BIT_RATES,
  findProfile,
  MAX_FPS,
  MAX_SIZES,
  PROFILE_IDS,
  PROFILES,
  type ProfileId,
  type Settings
} from '../shared/settings'

interface SelectProps<T extends number> {
  label: string
  value: T
  options: readonly T[]
  format: (value: T) => string
  onChange: (value: T) => void
}

function Select<T extends number>({ label, value, options, format, onChange }: SelectProps<T>) {
  return (
    <label className="row">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value) as T)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {format(option)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function App() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [device, setDevice] = useState<Device | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    window.mirrorx
      .getSettings()
      .then(setSettings)
      .catch(() => setError('Could not load your settings. Restart MirrorX and try again.'))
  }, [])

  const update = (change: Partial<Settings>): void => {
    if (!settings) return
    const next = { ...settings, ...change }
    setSettings(next)
    window.mirrorx
      .saveSettings(next)
      .then(() => setError(''))
      .catch(() => setError('Could not save your settings.'))
  }

  const profile = settings && findProfile(settings)

  return (
    <main>
      <h1>MirrorX</h1>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <DevicePanel onSelect={setDevice} />
      <MirrorPanel device={device} />

      {settings && (
        <section>
          <h2>Settings</h2>
          <label className="row">
            <span>Performance profile</span>
            <select
              value={profile ?? 'custom'}
              onChange={(e) => update(PROFILES[e.target.value as ProfileId].settings)}
            >
              {PROFILE_IDS.map((id) => (
                <option key={id} value={id}>
                  {PROFILES[id].label}
                </option>
              ))}
              {!profile && (
                <option value="custom" disabled>
                  Custom
                </option>
              )}
            </select>
          </label>
          <Select
            label="Maximum resolution"
            value={settings.maxSize}
            options={MAX_SIZES}
            format={(v) => `${v} px (longest side)`}
            onChange={(maxSize) => update({ maxSize })}
          />
          <Select
            label="Maximum FPS"
            value={settings.maxFps}
            options={MAX_FPS}
            format={(v) => `${v} FPS`}
            onChange={(maxFps) => update({ maxFps })}
          />
          <Select
            label="Video bitrate"
            value={settings.bitRateMbps}
            options={BIT_RATES}
            format={(v) => `${v} Mbps`}
            onChange={(bitRateMbps) => update({ bitRateMbps })}
          />
          <label className="row">
            <span>Play phone audio on this PC</span>
            <input
              type="checkbox"
              checked={settings.audio}
              onChange={(e) => update({ audio: e.target.checked })}
            />
          </label>
          {settings.audio && (
            <p className="hint">The phone itself is silent while its sound plays here.</p>
          )}
        </section>
      )}
    </main>
  )
}
