// Values match scrcpy's --max-size, --max-fps and --video-bit-rate (in Mbps).
export const MAX_SIZES = [1920, 1600, 1280, 1024] as const
export const MAX_FPS = [60, 45, 30] as const
export const BIT_RATES = [2, 4, 8, 12, 16] as const

/** The part of the settings that a performance profile controls. */
export interface VideoSettings {
  maxSize: (typeof MAX_SIZES)[number]
  maxFps: (typeof MAX_FPS)[number]
  bitRateMbps: (typeof BIT_RATES)[number]
}

export interface Settings extends VideoSettings {
  /** Play the phone's sound on the PC. */
  audio: boolean
}

export const PROFILES = {
  balanced: { label: 'Balanced', settings: { maxSize: 1920, maxFps: 60, bitRateMbps: 8 } },
  quality: { label: 'Quality', settings: { maxSize: 1920, maxFps: 60, bitRateMbps: 16 } },
  lowResource: { label: 'Low Resource', settings: { maxSize: 1280, maxFps: 30, bitRateMbps: 4 } }
} as const satisfies Record<string, { label: string; settings: VideoSettings }>

export type ProfileId = keyof typeof PROFILES
export const PROFILE_IDS = Object.keys(PROFILES) as ProfileId[]

export const DEFAULT_SETTINGS: Settings = { ...PROFILES.balanced.settings, audio: true }

/** The profile these settings belong to, or null if the user has changed something. */
export function findProfile(settings: VideoSettings): ProfileId | null {
  const match = PROFILE_IDS.find((id) => {
    const profile = PROFILES[id].settings
    return (
      profile.maxSize === settings.maxSize &&
      profile.maxFps === settings.maxFps &&
      profile.bitRateMbps === settings.bitRateMbps
    )
  })
  return match ?? null
}

const isOneOf = <T>(allowed: readonly T[], value: unknown): value is T =>
  (allowed as readonly unknown[]).includes(value)

/** Returns a clean copy, or null if any field is missing or not an allowed value. */
export function parseSettings(input: unknown): Settings | null {
  if (typeof input !== 'object' || input === null) return null
  // Settings saved before version 0.2 have no audio field.
  const { maxSize, maxFps, bitRateMbps, audio = DEFAULT_SETTINGS.audio } = input as Record<string, unknown>
  if (!isOneOf(MAX_SIZES, maxSize)) return null
  if (!isOneOf(MAX_FPS, maxFps)) return null
  if (!isOneOf(BIT_RATES, bitRateMbps)) return null
  if (typeof audio !== 'boolean') return null
  return { maxSize, maxFps, bitRateMbps, audio }
}
