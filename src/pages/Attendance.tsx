// Attendance Log: every IN / OUT / DENY / FAULT / ENROLL / CLEAR / WIPE,
// saved in localStorage, with filters and CSV export.
import { useMemo, useState } from 'react'
import { displayName, useStore } from '../data/store'
import type { RecordType } from '../types/employee'
import { attendanceToCsv, downloadCsv } from './csv'
import { formatDateTime } from './format'

const TYPES: RecordType[] = ['IN', 'OUT', 'DENY', 'FAULT', 'ENROLL', 'CLEAR', 'WIPE']

export default function Attendance() {
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  const clearAttendance = useStore((s) => s.clearAttendance)

  const [typeFilter, setTypeFilter] = useState<RecordType | 'ALL'>('ALL')
  const [empFilter, setEmpFilter] = useState<string>('ALL') // an ID as text, or 'ALL'

  const nameOf = (id: number | null) => displayName(id, employees, nicknames)

  // Employee IDs that appear in the log, for the filter drop-down.
  const idsInLog = useMemo(() => {
    const ids = new Set<number>()
    for (const r of attendance) if (r.employeeId !== null) ids.add(r.employeeId)
    return [...ids].sort((a, b) => a - b)
  }, [attendance])

  // Rows that pass both filters, newest first.
  const rows = useMemo(
    () =>
      attendance
        .filter((r) => typeFilter === 'ALL' || r.type === typeFilter)
        .filter((r) => empFilter === 'ALL' || r.employeeId === Number(empFilter))
        .reverse(),
    [attendance, typeFilter, empFilter],
  )

  function exportCsv() {
    const oldestFirst = [...rows].reverse()
    const stamp = formatDateTime(Date.now()).replace(/[: ]/g, '-')
    downloadCsv(attendanceToCsv(oldestFirst, nameOf), `fingervault-attendance-${stamp}.csv`)
  }

  function clearLog() {
    if (window.confirm(`Delete all ${attendance.length} rows of the attendance log? This cannot be undone.`)) {
      clearAttendance()
    }
  }

  return (
    <div className="page">
      <div className="card">
        <div className="row">
          <h3>Attendance log</h3>
          <label>
            Type{' '}
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as RecordType | 'ALL')}>
              <option value="ALL">All</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Employee{' '}
            <select value={empFilter} onChange={(e) => setEmpFilter(e.target.value)}>
              <option value="ALL">All</option>
              {idsInLog.map((id) => (
                <option key={id} value={String(id)}>{id}: {nameOf(id)}</option>
              ))}
            </select>
          </label>
          <button disabled={rows.length === 0} onClick={exportCsv}>Export CSV</button>
          <button disabled={attendance.length === 0} onClick={clearLog}>Clear log</button>
        </div>
        <div className="muted">
          {rows.length} of {attendance.length} rows. Times are when the browser received the line
          (the firmware only knows its uptime). Export uses the current filters.
        </div>
      </div>

      <div className="card">
        {rows.length === 0 ? (
          <div className="muted">No rows.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Employee</th>
                <th>Confidence</th>
                <th>Direction</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.seq}>
                  <td>{formatDateTime(r.receivedAt)}</td>
                  <td className={`event-type ${r.type}`}>{r.type}</td>
                  <td>{r.employeeId === null ? '-' : `${r.employeeId}: ${nameOf(r.employeeId)}`}</td>
                  <td>{r.confidence ?? '-'}</td>
                  <td>{r.type === 'IN' || r.type === 'OUT' ? r.type : '-'}</td>
                  <td>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
