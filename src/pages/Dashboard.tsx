// Live Dashboard: what the Uno is doing right now.
import { useMemo } from 'react'
import { displayName, useStore } from '../data/store'
import { bitArray } from '../data/codes'
import ConnectionBar from './components/ConnectionBar'
import BitBoxes from './components/BitBoxes'
import { formatTime } from './format'
import { BACKUP_MODE } from '../data/BackupDemoSource'

const FEED_LENGTH = 15

const MODE_NAMES = { RM: 'Real mode', PM: 'Protected mode', VM: 'Virtual-8086' }

export default function Dashboard() {
  const mode = useStore((s) => s.mode)
  const cpl = useStore((s) => s.cpl)
  const adminLeft = useStore((s) => s.adminSecondsLeft)
  const q = useStore((s) => s.occupancy)
  const irqCount = useStore((s) => s.irqCount)
  const faultCount = useStore((s) => s.faultCount)
  const ipc100 = useStore((s) => s.ipc100)
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)

  const binary = useMemo(() => bitArray(q, 5), [q]) // the counter is 5 bits wide
  const feed = useMemo(() => attendance.slice(-FEED_LENGTH).reverse(), [attendance])
  const last = attendance.at(-1)

  // In Virtual-8086 mode the task always runs at ring 3.
  const ring = mode === 'VM' ? 3 : cpl

  return (
    <div className="page">
      {!BACKUP_MODE && <ConnectionBar />}

      <div className="grid">
        {/* ---- Mode, ring and admin session ---- */}
        <div className="card">
          <h3>Processor</h3>
          <div className="row">
            <span className="badge">{mode ? MODE_NAMES[mode] : 'Waiting'}</span>
            <span className={ring === 0 ? 'badge ring0' : 'badge'}>
              {ring === null ? 'Ring -' : ring === 0 ? 'Ring 0 (admin)' : 'Ring 3 (user)'}
            </span>
          </div>
          {mode === null && <div className="muted">Waiting for the device to start up.</div>}
          {ring === 0 && adminLeft > 0 && <div className="admin">Admin access: {adminLeft} seconds left</div>}
          {ring === 0 && adminLeft === 0 && mode === 'PM' && (
            <div className="admin">Setup: enroll the first person (they become the admin)</div>
          )}
        </div>

        {/* ---- Occupancy counter ---- */}
        <div className="card">
          <h3>People inside</h3>
          {/* key={q}: a new number re-mounts the element, which plays the "pop" animation */}
          <div key={q} className="big-number pop">{q}</div>
          <BitBoxes label="In binary" bits={binary} />
        </div>

        {/* ---- Counters ---- */}
        <div className="card">
          <h3>Counters</h3>
          <div className="stat-line">
            Fingerprint scans: <b>{irqCount}</b>
            <div className="muted">Times the sensor interrupted the processor</div>
          </div>
          <div className="stat-line">
            Blocked actions: <b>{faultCount}</b>
            <div className="muted">Admin-only actions tried without admin access</div>
          </div>
          <div className="stat-line">
            Pipeline efficiency: <b>{ipc100 === null ? 'not measured yet' : `${(ipc100 / 100).toFixed(2)} instructions per cycle`}</b>
            <div className="muted">
              {ipc100 === null
                ? `Press "${BACKUP_MODE ? 'Log dump' : 'Update'}" on the Control tab to measure it.`
                : 'Above 1 because two pipelines can finish two instructions at once'}
            </div>
          </div>
        </div>

        {/* ---- Last event ---- */}
        <div className="card">
          <h3>Last event</h3>
          {last ? (
            <>
              <div className={`event-type ${last.type}`}>{last.type}</div>
              <div>{last.employeeId !== null ? displayName(last.employeeId, employees, nicknames) : last.detail}</div>
              {last.confidence !== null && <div>Confidence: {last.confidence}</div>}
              <div className="muted">{formatTime(last.receivedAt)}</div>
            </>
          ) : (
            <div className="muted">None yet</div>
          )}
        </div>
      </div>

      {/* ---- Live feed ---- */}
      <div className="card">
        <h3>Live event feed</h3>
        {feed.length === 0 && <div className="muted">{BACKUP_MODE ? 'Nothing yet. Scan a finger above.' : 'Nothing yet. Connect the Arduino, or use Practice mode.'}</div>}
        <ul className="feed">
          {feed.map((r) => (
            <li key={r.seq}>
              <span className="muted">{formatTime(r.receivedAt)}</span>{' '}
              <span className={`event-type ${r.type}`}>{r.type}</span>{' '}
              {r.employeeId !== null ? displayName(r.employeeId, employees, nicknames) : r.detail}
              {r.confidence !== null ? ` (confidence ${r.confidence})` : ''}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
