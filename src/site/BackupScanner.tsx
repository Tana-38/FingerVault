// Backup demo scanner: the fingerprint button on the live page. Pick who is
// "on the sensor", hold the button, and the scan goes through the same parser
// and store as a real one. New employees can be enrolled here; they go to the
// front of the list. Only shown in the backup version.
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { connectTo, sendText } from '../data/connection'
import { MAX_NAME_LENGTH, commandsBlockedReason } from '../data/commands'
import { BackupDemoSource, LAST_SAMPLE_ID } from '../data/BackupDemoSource'
import { displayName, employeeList, useStore } from '../data/store'
import ScanPad, { type ScanState } from './ScanPad'

const FIRST_SCAN_ID = 2 // Asha
const UNREGISTERED = 'none'
const LCD_NAME_LENGTH = 9 // leaves room for " OUT OK" on the 16-character line
const MAX_COLUMNS = 6

function pad(n: number, w: number) {
  return String(n).padStart(w, '0')
}

export default function BackupScanner() {
  const [selected, setSelected] = useState<number | typeof UNREGISTERED>(FIRST_SCAN_ID)
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'done'>('idle')
  const [newName, setNewName] = useState('')
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  const occupancy = useStore((s) => s.occupancy)
  const attendance = useStore((s) => s.attendance)
  useStore((s) => s.protectedSeen) // re-render when scans become allowed
  useStore((s) => s.connection)
  useStore((s) => s.v86Active)
  const setPendingEnrollName = useStore((s) => s.setPendingEnrollName)

  // Newest enrolled first, then the sample employees.
  const list = useMemo(() => {
    const all = employeeList(employees)
    return [...all.filter((e) => e.id > LAST_SAMPLE_ID).reverse(), ...all.filter((e) => e.id <= LAST_SAMPLE_ID)]
  }, [employees])
  const blocked = commandsBlockedReason()
  // Two even rows for as long as the names fit: 5+5, then 6+5, 6+6.
  const columns = Math.min(MAX_COLUMNS, Math.ceil(list.length / 2))

  // Whoever was enrolled last is the next finger on the sensor.
  const newest = list[0]?.id > LAST_SAMPLE_ID ? list[0].id : null
  // Adjusted while rendering (React's pattern for state that follows a prop),
  // so there is no extra render pass from an effect.
  const [seenNewest, setSeenNewest] = useState<number | null>(null)
  if (newest !== seenNewest) {
    setSeenNewest(newest)
    if (newest !== null) setSelected(newest)
  }

  // The result comes from the store, so it shows what the app really recorded.
  const last = attendance.at(-1)
  const result = phase === 'done' && last && ['IN', 'OUT', 'DENY'].includes(last.type) ? last : null
  const state: ScanState = phase === 'scanning' ? 'scanning' : !result ? 'idle' : result.type === 'DENY' ? 'denied' : 'granted'
  const name = result ? displayName(result.employeeId, employees, nicknames) : ''

  const lcdName = name.slice(0, LCD_NAME_LENGTH)
  const lcd1 = result?.type === 'DENY' ? 'ACCESS DENIED' : result ? `${lcdName} ${result.type.padEnd(3, ' ')} OK` : `PM R3 INSIDE:${pad(occupancy, 2)}`
  const lcd2 = result?.type === 'DENY' ? 'No match in DB' : result ? `C:${pad(result.confidence ?? 0, 3)} Q+=${pad(occupancy, 2)}` : 'Place finger...'

  function finishScan() {
    setPhase('done')
    void sendText(`scan:${selected}`)
    if (selected === UNREGISTERED) return
    // Move on to the next person, so repeated scans bring people in one by one.
    const at = list.findIndex((e) => e.id === selected)
    setSelected(list[(at + 1) % list.length].id)
  }

  function enroll(ev: FormEvent) {
    ev.preventDefault()
    const clean = newName.trim().slice(0, MAX_NAME_LENGTH)
    if (!clean || blocked) return
    setPendingEnrollName(clean) // the store names the ID the enroll reply gives
    void sendText('enroll')
    setNewName('')
    setPhase('idle')
  }

  function reset() {
    useStore.setState({ attendance: [], employees: {}, nicknames: {} })
    setPhase('idle')
    setSelected(FIRST_SCAN_ID)
    void connectTo(new BackupDemoSource())
  }

  return (
    <section className="card backup-scanner">
      <header className="scanner-head">
        <h3>Fingerprint scanner</h3>
        <div className="scanner-count">
          <span>People inside</span>
          {/* key: a new number re-mounts the element, which plays the "pop" animation */}
          <b key={occupancy} className="pop">{occupancy}</b>
        </div>
        <button className="secondary" onClick={reset}>Reset</button>
      </header>

      <div className="scanner-body">
        <div className="scanner-reader">
          <ScanPad
            state={state}
            disabled={blocked !== null}
            onStart={() => setPhase('scanning')}
            onCancel={() => setPhase('idle')}
            onDone={finishScan}
          />
          <div className="scanner-readout">
            <div className="lcd">
              <div>{lcd1.padEnd(16, ' ').slice(0, 16)}</div>
              <div>{lcd2.padEnd(16, ' ').slice(0, 16)}</div>
            </div>
            <div key={`${result?.seq}${state}`} className={`scan-status ${state}`}>
              {state === 'idle' && (blocked ?? 'Press and hold the fingerprint')}
              {state === 'scanning' && 'Scanning... keep holding'}
              {state === 'granted' && <><b>Access granted</b><span>{name} is {result?.type}</span></>}
              {state === 'denied' && <><b>Access denied</b><span>Fingerprint not recognised</span></>}
            </div>
          </div>
        </div>

        <div className="scanner-panel">
          <div className="scanner-label">
            <span>Select employee</span>
            <span className="scanner-legend">Inside</span>
          </div>
          <div className="scanner-people" style={{ '--cols': columns } as CSSProperties}>
            {list.map((e) => {
              const label = displayName(e.id, employees, nicknames)
              return (
                <button
                  key={e.id}
                  title={label}
                  className={`${e.inside ? 'inside' : ''} ${selected === e.id ? 'selected' : ''}`}
                  onClick={() => setSelected(e.id)}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <button
            className={`scanner-unknown ${selected === UNREGISTERED ? 'selected' : ''}`}
            onClick={() => setSelected(UNREGISTERED)}
          >
            Unregistered finger
          </button>

          <form className="scanner-enroll" onSubmit={enroll}>
            <input
              value={newName}
              placeholder="New employee name"
              aria-label="New employee name"
              maxLength={MAX_NAME_LENGTH}
              onChange={(ev) => setNewName(ev.target.value)}
            />
            <button type="submit" disabled={!newName.trim() || blocked !== null}>Enroll</button>
          </form>
        </div>
      </div>
    </section>
  )
}
