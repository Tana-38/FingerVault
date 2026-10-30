// Employees: everyone the firmware has told us about.
// Built from MATCH / ENROLL events and the V86 dump rows (or [EMP] lines once
// the firmware has them). Nicknames are ours only, saved in localStorage.
import { useMemo, useState } from 'react'
import { employeeList, useStore } from '../data/store'
import { commandsBlockedReason, sendCommand } from '../data/commands'
import { formatTime } from './format'

export default function Employees() {
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  useStore((s) => s.protectedSeen) // re-render when commands become allowed
  useStore((s) => s.connection)
  const list = useMemo(() => employeeList(employees), [employees])
  const blocked = commandsBlockedReason()

  return (
    <div className="page">
      <div className="card">
        <div className="row">
          <h3>Employees</h3>
          <button disabled={blocked !== null} title={blocked ?? ''} onClick={() => sendCommand('l')}>
            Refresh employees
          </button>
        </div>
        <div className="muted">Refresh asks the device for the list, or runs a log dump if the firmware cannot list them yet.</div>
      </div>

      <div className="card">
        {list.length === 0 ? (
          <div className="muted">No employees yet. Connect and press Refresh, or scan a finger.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Firmware name</th>
                <th>Nickname</th>
                <th>Inside</th>
                <th>Entries</th>
                <th>Last seen</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td>{e.id}</td>
                  <td>{e.name}</td>
                  <td>
                    {/* key: rebuild the box when the saved name changes (e.g. set by Register employee) */}
                    <NicknameInput key={nicknames[e.id] ?? ''} id={e.id} saved={nicknames[e.id] ?? ''} />
                  </td>
                  <td>{e.inside ? 'Y' : 'N'}</td>
                  <td>{e.entries}</td>
                  <td>{lastSeen(e.lastSeenAt, e.lastUptime)}</td>
                  <td>{e.admin ? <span className="badge ring0">ADMIN</span> : 'Staff'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

/** Browser time if we saw the scan ourselves, else the firmware's uptime. */
function lastSeen(lastSeenAt: number | null, lastUptime: number): string {
  if (lastSeenAt !== null) return formatTime(lastSeenAt)
  if (lastUptime > 0) return `${lastUptime} s after boot`
  return '-'
}

/** Text box that saves the nickname when you press Enter or leave the box. */
function NicknameInput({ id, saved }: { id: number; saved: string }) {
  const setNickname = useStore((s) => s.setNickname)
  const [draft, setDraft] = useState(saved)

  return (
    <input
      value={draft}
      placeholder="add nickname"
      maxLength={30}
      onChange={(ev) => setDraft(ev.target.value)}
      onBlur={() => setNickname(id, draft)}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur()
      }}
    />
  )
}
