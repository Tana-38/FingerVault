// Connect / disconnect buttons, link status, and the browser warning.
import { useStore } from '../../data/store'
import { connectTo, disconnectSource } from '../../data/connection'
import { WebSerialSource, webSerialSupported } from '../../data/WebSerialSource'
import { DevReplaySource } from '../../data/DevReplaySource'
import { BridgeSource } from '../../data/BridgeSource'

export default function ConnectionBar() {
  const connection = useStore((s) => s.connection)
  const message = useStore((s) => s.connectionMsg)
  const sourceName = useStore((s) => s.sourceName)
  const busy = connection === 'connecting' || connection === 'connected'

  return (
    <div className="card">
      {!webSerialSupported() && (
        <div className="banner warn">
          This browser has no Web Serial, so it can't talk to the Uno. Use desktop Chrome or Edge.
          (Dev replay still works.)
        </div>
      )}
      <div className="row">
        <button disabled={busy || !webSerialSupported()} onClick={() => connectTo(new WebSerialSource())}>
          Connect Uno
        </button>
        <button disabled={busy} onClick={() => connectTo(new BridgeSource())} title="Uno + Windows Hello through ArchBio_Hello.py">
          Connect via laptop
        </button>
        <button disabled={busy} onClick={() => connectTo(new DevReplaySource())}>
          Dev replay
        </button>
        <button disabled={!busy} onClick={() => disconnectSource()}>
          Disconnect
        </button>
        <span className={`status ${connection}`}>
          {connection}
          {sourceName && connection !== 'disconnected' ? ` (${sourceName})` : ''}
        </span>
      </div>
      {message && <div className="muted">{message}</div>}
    </div>
  )
}
