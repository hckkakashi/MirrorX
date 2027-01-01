export interface MirrorState {
  status: 'idle' | 'starting' | 'running' | 'stopping'
  /** Real size of the video scrcpy is receiving, for example "864x1920". */
  videoSize?: string
  /** The phone could not send its sound, so only the picture is mirrored. */
  audioUnavailable?: boolean
  /** User-facing reason why mirroring ended or could not start. */
  error?: string
}
