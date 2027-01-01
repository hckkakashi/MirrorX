import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { DEFAULT_SETTINGS, parseSettings, type Settings } from '../shared/settings'

const filePath = (): string => join(app.getPath('userData'), 'settings.json')

/** Falls back to the defaults when the file is missing, corrupt or out of range. */
export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(readFileSync(filePath(), 'utf8'))) ?? { ...DEFAULT_SETTINGS }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** Writes to a temporary file first so a crash cannot leave a half-written file. */
export function saveSettings(settings: Settings): void {
  const target = filePath()
  const temporary = `${target}.tmp`
  writeFileSync(temporary, JSON.stringify(settings, null, 2), 'utf8')
  renameSync(temporary, target)
}
