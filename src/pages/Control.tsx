// Control Panel of the backup demo: buttons that send the firmware's serial
// test keys. The original website uses SimpleControl instead.
import { useState } from 'react'
import { useStore } from '../data/store'
import {
  COMMANDS, MAX_NAME_LENGTH, WIPE_CONFIRM_WORD, commandsBlockedReason, registerEmployee, sendCommand,
} from '../data/commands'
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
  const pendingName = useStore((s) => s.pendingEnrollName)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [newName, setNewName] = useState('')

  const blocked = commandsBlockedReason()
  const disabled = blocked !== null

  return (
    <div className="page">
      <div className="card">
        <h3>Commands</h3>
        {blocked && <div className="banner warn">Commands disabled: {blocked}</div>}
        {!blocked && cpl === 3 && mode === 'PM' && (
          <div className="banner warn">
            You have <b>user access</b>. Enroll, Clear and Wipe will be refused with a permission error. That is the demo!
            Scan the admin (key 1) to get 15 s of admin access, then try again.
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
        <h3>Register employee</h3>
        <div className="muted">
          Type the person's name, click Enroll, then put the same finger on the sensor twice (follow the LCD).
          The name is saved for the ID the firmware assigns. Needs admin access: scan the admin first.
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault() // stop the page from reloading
            void registerEmployee(newName)
            setNewName('')
          }}
        >
          <input
            value={newName}
            placeholder="Employee name"
            maxLength={MAX_NAME_LENGTH}
            disabled={pendingName !== null}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" disabled={disabled || pendingName !== null || !newName.trim()}>
            Enroll with this name
          </button>
        </form>
        {pendingName && <div className="muted">Enrolling "{pendingName}"... place the finger on the sensor.</div>}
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
