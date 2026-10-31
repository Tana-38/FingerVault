// Control tab of the original website, for the laptop with the fingerprint
// sensor: scan, add and remove people, in words anyone can read. Everything on
// this page is centred. The fingerprint itself is in data/laptopFingerprint.ts.
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { displayName, useStore } from '../data/store'
import { MAX_NAME_LENGTH, commandsBlockedReason, sendCommand } from '../data/commands'
import {
  MAX_PEOPLE, addPerson, checkFinger, fingerprintErrorText, laptopSensorReady, nextFreeId, removePerson,
} from '../data/laptopFingerprint'
import { BRIDGE_NAME, requestLaptopScan } from '../data/BridgeSource'
import ConnectionBar from './components/ConnectionBar'
import ConfirmDialog from './components/ConfirmDialog'
import RawLog from './components/RawLog'

const ADMIN_ID = 1
const MAX_COLUMNS = 5

export default function SimpleControl() {
  // Subscribing to these makes the page re-render when the gate opens/closes.
  const connection = useStore((s) => s.connection)
  const sourceName = useStore((s) => s.sourceName)
  const started = useStore((s) => s.protectedSeen)
  useStore((s) => s.v86Active)
  const cpl = useStore((s) => s.cpl)
  const adminLeft = useStore((s) => s.adminSecondsLeft)
  const fingerprints = useStore((s) => s.fingerprints)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  const attendance = useStore((s) => s.attendance)
  const showToast = useStore((s) => s.showToast)

  const [sensorReady, setSensorReady] = useState(true)
  const [waiting, setWaiting] = useState(false)  // Windows is waiting for a finger
  const [scanned, setScanned] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const [newName, setNewName] = useState('')
  const [removing, setRemoving] = useState<number | null>(null)

  useEffect(() => {
    void laptopSensorReady().then(setSensorReady)
  }, [])

  const people = useMemo(() => Object.keys(fingerprints).map(Number).sort((a, b) => a - b), [fingerprints])
  const nameOf = (id: number) => displayName(id, employees, nicknames)
  const columns = { '--cols': Math.min(MAX_COLUMNS, Math.ceil(people.length / 2)) || 1 } as CSSProperties

  const offline = commandsBlockedReason() !== null
  const hasAdmin = ADMIN_ID in fingerprints
  const locked = hasAdmin && cpl === 3 // the Uno is in ring 3 and will refuse
  const unlocked = cpl === 0 && adminLeft > 0
  const full = nextFreeId(fingerprints) === null

  let status = 'Tap your name, then touch the fingerprint sensor.'
  if (connection !== 'connected') status = 'First, connect the Arduino (the small computer box) using the button below.'
  else if (!started) status = 'The Arduino is waking up. Please wait a moment.'
  else if (!hasAdmin) status = 'Add the first person below. They will be the admin (the person in charge).'
  else if (unlocked) status = `The admin is here. Changes are open for ${adminLeft} more seconds.`
  else if (locked) status = `Tap your name to scan. To change anything, ${nameOf(ADMIN_ID)} (the admin) must scan first.`

  // What the Arduino really recorded for the last scan.
  const last = attendance.at(-1)
  const result = scanned !== null && last?.employeeId === scanned && (last.type === 'IN' || last.type === 'OUT') ? last : null

  /** Admin-only changes: when locked, the Uno itself refuses and counts it. */
  function asAdmin(change: () => void) {
    if (locked) void sendCommand('e')
    else change()
  }

  async function scan(id: number) {
    setProblem('')
    setScanned(null)
    setWaiting(true)
    try {
      if (sourceName === BRIDGE_NAME) {
        await requestLaptopScan(id) // the laptop app checks the finger and tells the Uno
        setScanned(id)
      } else {
        await checkFinger(id)
        if (await sendCommand(String(id))) setScanned(id)
      }
    } catch (e) {
      setProblem(fingerprintErrorText(e))
    }
    setWaiting(false)
  }

  async function add() {
    const name = newName.trim().slice(0, MAX_NAME_LENGTH)
    if (!name) return
    setProblem('')
    setWaiting(true)
    try {
      await addPerson(name)
      setNewName('')
      showToast(`${name} has been added`, 'ok')
    } catch (e) {
      setProblem(fingerprintErrorText(e))
    }
    setWaiting(false)
  }

  async function remove(id: number) {
    setRemoving(null)
    const name = nameOf(id)
    if (employees[id]?.inside) await sendCommand(String(id)) // walk them out first
    removePerson(id)
    if (scanned === id) setScanned(null)
    showToast(`${name} has been removed`, 'info')
  }

  return (
    <div className="page control-page">
      <div className="banner unlocked">{status}</div>

      {!sensorReady && (
        <div className="banner warn">
          This laptop has no fingerprint sensor ready. Turn on Windows Hello fingerprint in Settings, then come back.
        </div>
      )}

      <ConnectionBar />

      <div className="card">
        <h3>Scan your finger</h3>
        {people.length === 0 ? (
          <div className="muted">Nobody has been added yet.</div>
        ) : (
          <div className="scanner-people" style={columns}>
            {people.map((id) => (
              <button
                key={id}
                title={nameOf(id)}
                className={employees[id]?.inside ? 'inside' : ''}
                disabled={offline || waiting}
                onClick={() => void scan(id)}
              >
                {nameOf(id)}
              </button>
            ))}
          </div>
        )}
        <div className="muted">A green dot means that person is inside.</div>
        <div className={`control-result ${problem ? 'bad' : result ? 'good' : ''}`}>
          {waiting && 'Touch the fingerprint sensor now.'}
          {!waiting && problem}
          {!waiting && !problem && result && (
            <b>{nameOf(result.employeeId as number)} is {result.type === 'IN' ? 'IN. Welcome!' : 'OUT. Goodbye!'}</b>
          )}
          {!waiting && !problem && !result && 'Waiting for a scan.'}
        </div>
      </div>

      <div className="card">
        <h3>Add a new person</h3>
        <div className="muted">
          {full
            ? `The list is full. It can hold ${MAX_PEOPLE} people.`
            : 'Type the name, click Add, then touch the fingerprint sensor.'}
        </div>
        <form
          className="control-enroll"
          onSubmit={(ev) => {
            ev.preventDefault() // stop the page from reloading
            asAdmin(() => void add())
          }}
        >
          <input
            value={newName}
            placeholder="Person's name"
            aria-label="Person's name"
            maxLength={MAX_NAME_LENGTH}
            disabled={full || waiting}
            onChange={(ev) => setNewName(ev.target.value)}
          />
          <button type="submit" disabled={offline || waiting || full || !newName.trim()}>Add</button>
        </form>
      </div>

      <div className="control-actions">
        <div className="card">
          <h3>Update the numbers</h3>
          <div className="muted">Get the newest information from the Arduino.</div>
          <button disabled={offline} onClick={() => sendCommand('d')}>Update</button>
        </div>
        <div className="card">
          <h3>Start the count again</h3>
          <div className="muted">Sets people inside to 0. Good for the end of the day.</div>
          <button disabled={offline} onClick={() => sendCommand('c')}>Start again</button>
        </div>
      </div>

      {people.length > 0 && (
        <div className="card">
          <h3>Remove a person</h3>
          <div className="muted">Tap a name to remove that person from the list.</div>
          <div className="scanner-people" style={columns}>
            {people.map((id) => (
              <button
                key={id}
                title={nameOf(id)}
                // The admin goes last, or nobody could unlock changes.
                disabled={offline || waiting || (id === ADMIN_ID && people.length > 1)}
                onClick={() => asAdmin(() => setRemoving(id))}
              >
                {nameOf(id)}
              </button>
            ))}
          </div>
        </div>
      )}

      <details className="card control-troubleshooting">
        <summary>Something not working?</summary>
        <div className="muted">If the sensor stops reading, tap a name to mark that person in or out without a finger.</div>
        <div className="scanner-people" style={columns}>
          {people.map((id) => (
            <button key={id} title={nameOf(id)} disabled={offline} onClick={() => sendCommand(String(id))}>
              {nameOf(id)}
            </button>
          ))}
        </div>
        <RawLog />
      </details>

      {removing !== null && (
        <ConfirmDialog
          title={`Remove ${nameOf(removing)}?`}
          message="They will need to be added again to scan."
          word="YES"
          onConfirm={() => void remove(removing)}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
