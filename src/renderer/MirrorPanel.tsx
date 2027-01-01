import { useEffect, useState } from 'react'
import type { Device } from '../shared/devices'
import type { MirrorState } from '../shared/mirror'

const STATUS_TEXT: Record<MirrorState['status'], string> = {
  idle: 'Not mirroring',
  starting: 'Starting…',
  running: 'Mirroring in a separate window',
  stopping: 'Stopping…'
}

export function MirrorPanel({ device }: { device: Device | null }) {
  const [state, setState] = useState<MirrorState>({ status: 'idle' })
  const [requestError, setRequestError] = useState('')

  useEffect(() => {
    const unsubscribe = window.mirrorx.onMirrorChanged(setState)
    window.mirrorx.getMirror().then(setState).catch(console.error)
    return unsubscribe
  }, [])

  const run = (request: Promise<void>): void => {
    setRequestError('')
    request.catch(() => setRequestError('That did not work. Refresh the devices and try again.'))
  }

  const canStart = state.status === 'idle' && device?.status === 'ready'
  const canStop = state.status === 'starting' || state.status === 'running'
  const error = requestError || state.error

  return (
    <section>
      <h2>Mirroring</h2>
      <p role="status">
        {STATUS_TEXT[state.status]}
        {state.videoSize && ` (${state.videoSize.replace('x', ' × ')})`}
      </p>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button
          disabled={!canStart}
          onClick={() => device && run(window.mirrorx.startMirror(device.serial))}
        >
          Start Mirroring
        </button>
        <button disabled={!canStop} onClick={() => run(window.mirrorx.stopMirror())}>
          Stop Mirroring
        </button>
      </div>
      {state.audioUnavailable && (
        <p className="hint">
          This phone is not sending its sound. That needs Android 11 or newer, and on Android 11
          the phone must be unlocked when you start.
        </p>
      )}
      {state.status === 'running' && (
        <p className="hint">Changes to the settings apply the next time you start.</p>
      )}
    </section>
  )
}
