// Live Dashboard: what the Uno is doing right now.
import { useMemo } from 'react'
import { displayName, useStore } from '../data/store'
import { occupancyCodes } from '../data/codes'
import ConnectionBar from './components/ConnectionBar'
import BitBoxes from './components/BitBoxes'
import { formatTime } from './format'

const FEED_LENGTH = 15

const MODE_NAMES = { RM: 'Real mode', PM: 'Protected mode', VM: 'Virtual-8086' }

export default function Dashboard() {
  const mode = useStore((s) => s.mode)
  const cpl = useStore((s) => s.cpl)
  const adminLeft = useStore((s) => s.adminSecondsLeft)
  const q = useStore((s) => s.occupancy)
  const grayCheckFailed = useStore((s) => s.grayCheckFailed)
  const irqCount = useStore((s) => s.irqCount)
  const faultCount = useStore((s) => s.faultCount)
  const ipc100 = useStore((s) => s.ipc100)
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)

  // BIN / GRAY / BCD of Q, computed the same way as the firmware.
  const codes = useMemo(() => occupancyCodes(q), [q])
  const feed = useMemo(() => attendance.slice(-FEED_LENGTH).reverse(), [attendance])
  const last = attendance.at(-1)

  // In V86 mode the task always runs at ring 3.
  const ring = mode === 'VM' ? 3 : cpl

  return (
    <div className="page">
      <ConnectionBar />

      <div className="grid">
        {/* ---- Mode, ring and admin session ---- */}
        <div className="card">
          <h3>CPU</h3>
          <div className="row">
            <span className="badge">{mode ?? '--'}</span>
            <span className={ring === 0 ? 'badge ring0' : 'badge'}>Ring {ring ?? '-'}</span>
          </div>
          <div className="muted">{mode ? MODE_NAMES[mode] : 'No boot seen yet'}</div>
          {ring === 0 && adminLeft > 0 && <div className="admin">ADMIN RING 0: {adminLeft} s left</div>}
          {ring === 0 && adminLeft === 0 && mode === 'PM' && <div className="admin">SETUP: ring 0 provisioning (enroll admin #1)</div>}
        </div>

        {/* ---- Occupancy counter ---- */}
        <div className="card">
          <h3>Occupancy (Q)</h3>
          {/* key={q}: a new number re-mounts the element, which plays the "pop" animation */}
          <div key={q} className="big-number pop">{q}</div>
          <BitBoxes label="BIN" bits={codes.bin} />
          <BitBoxes label="GRAY" bits={codes.gray} />
          <BitBoxes label="BCD tens" bits={codes.bcdTens} />
          <BitBoxes label="BCD ones" bits={codes.bcdOnes} />
          <div className={codes.grayOk && !grayCheckFailed ? 'ok' : 'error'}>
            Gray check: {codes.grayOk && !grayCheckFailed ? 'OK' : 'FAILED'}
          </div>
        </div>

        {/* ---- Counters ---- */}
        <div className="card">
          <h3>Counters</h3>
          <div>IRQs (INT 0Ah): <b>{irqCount}</b></div>
          <div>Faults (#GP / #SS): <b>{faultCount}</b></div>
          <div>IPC: <b>{ipc100 === null ? 'unknown' : (ipc100 / 100).toFixed(2)}</b></div>
          {ipc100 === null && <div className="muted">Run a V86 dump to read IPC.</div>}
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
        {feed.length === 0 && <div className="muted">Nothing yet. Connect, or use Dev replay.</div>}
        <ul className="feed">
          {feed.map((r) => (
            <li key={r.seq}>
              <span className="muted">{formatTime(r.receivedAt)}</span>{' '}
              <span className={`event-type ${r.type}`}>{r.type}</span>{' '}
              {r.employeeId !== null ? displayName(r.employeeId, employees, nicknames) : r.detail}
              {r.confidence !== null ? ` (conf ${r.confidence})` : ''}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
