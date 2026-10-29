// Control Panel: buttons that send the firmware's serial test keys.
import { useState } from 'react'
import { useStore } from '../data/store'
import { COMMANDS, WIPE_CONFIRM_WORD, commandsBlockedReason, sendCommand } from '../data/commands'
import ConnectionBar from './components/ConnectionBar'
import ConfirmDialog from './components/ConfirmDialog'
import RawLog from './components/RawLog'

// Order of the main buttons. 'x' (wipe) is separate because it needs a confirm.
const MAIN_KEYS = ['e', 'v', 'd', 'c', 'p', 'l']
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export default function Control() {
  // Subscribing to these makes the page re-render when the gate opens/closes.
  useStore((s) => s.connection)
  useStore((s) => s.protectedSeen)
  useStore((s) => s.v86Active)
  const cpl = useStore((s) => s.cpl)
  const mode = useStore((s) => s.mode)
  const pending = useStore((s) => s.pendingCommand)
  const [confirmWipe, setConfirmWipe] = useState(false)

  const blocked = commandsBlockedReason()
  const disabled = blocked !== null

  return (
    <div className="page">
      <ConnectionBar />

      <div className="card">
        <h3>Commands</h3>
        {blocked && <div className="banner warn">Commands disabled: {blocked}</div>}
        {!blocked && cpl === 3 && mode === 'PM' && (
          <div className="banner warn">
            You are in <b>ring 3</b>. Enroll, Clear and Wipe will raise a real <b>#GP</b> fault. That is the demo!
            Scan the admin (key 1) to get 15 s of ring 0, then try again.
          </div>
        )}
        <div className="row">
          {MAIN_KEYS.map((key) => (
            <button key={key} disabled={disabled} title={COMMANDS[key].hint} onClick={() => sendCommand(key)}>
              {COMMANDS[key].label} ({key})
            </button>
          ))}
          <button disabled={disabled} title={COMMANDS.x.hint} onClick={() => setConfirmWipe(true)}>
            Wipe sensor DB (x)
          </button>
        </div>
        {pending && <div className="muted">Waiting for the firmware's reply to "{pending.key}"...</div>}
      </div>

      <div className="card">
        <h3>Simulate finger match</h3>
        <div className="muted">Sends 1-9: the firmware acts as if that ID's finger matched (confidence 99). ID 1 is the admin.</div>
        <div className="row">
          {KEYPAD.map((key) => (
            <button key={key} disabled={disabled} onClick={() => sendCommand(key)}>
              {key}{key === '1' ? ' (admin)' : ''}
            </button>
          ))}
        </div>
      </div>

      <RawLog />

      {confirmWipe && (
        <ConfirmDialog
          title="Wipe the fingerprint database?"
          message="This deletes every enrolled fingerprint on the sensor and clears the employee table. It cannot be undone."
          word={WIPE_CONFIRM_WORD}
          onConfirm={(typed) => {
            setConfirmWipe(false)
            void sendCommand('x', typed)
          }}
          onCancel={() => setConfirmWipe(false)}
        />
      )}
    </div>
  )
}
