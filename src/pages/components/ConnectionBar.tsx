// Connect / disconnect buttons, link status, and the browser warning.
import { useStore } from '../../data/store'
import { connectTo, disconnectSource } from '../../data/connection'
import { WebSerialSource, webSerialSupported } from '../../data/WebSerialSource'
import { DevReplaySource } from '../../data/DevReplaySource'
import { BridgeSource } from '../../data/BridgeSource'

const STATUS_WORDS = {
  disconnected: 'Not connected', connecting: 'Connecting...', connected: 'Connected', error: 'Could not connect',
}

export default function ConnectionBar() {
  const connection = useStore((s) => s.connection)
  const message = useStore((s) => s.connectionMsg)
  const sourceName = useStore((s) => s.sourceName)
  const busy = connection === 'connecting' || connection === 'connected'

  return (
    <div className="card">
      {!webSerialSupported() && (
        <div className="banner warn">
          This web browser cannot talk to the Arduino. Please use Chrome or Edge on a computer.
          (Practice mode still works.)
        </div>
      )}
      <div className="row">
        <button disabled={busy || !webSerialSupported()} onClick={() => connectTo(new WebSerialSource())}>
          Connect the Arduino
        </button>
        <button disabled={busy} onClick={() => connectTo(new BridgeSource())} title="Uno + Windows Hello through ArchBio_Hello.py">
          Connect using the laptop app
        </button>
        <button disabled={busy} onClick={() => connectTo(new DevReplaySource())}>
          Practice mode
        </button>
        <button disabled={!busy} onClick={() => disconnectSource()}>
          Disconnect
        </button>
        <span className={`status ${connection}`}>
          {STATUS_WORDS[connection]}
          {sourceName && connection !== 'disconnected' ? ` (${sourceName})` : ''}
        </span>
      </div>
      {message && <div className="muted">{message}</div>}
    </div>
  )
}
