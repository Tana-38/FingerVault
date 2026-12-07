// Attendance Log: every IN / OUT / DENY / FAULT / ENROLL / CLEAR / WIPE,
// saved in localStorage, with filters (type, employee, period), a summary
// for one selected employee, and CSV export.
import { useMemo, useState } from 'react'
import { displayName, useStore } from '../data/store'
import type { RecordType } from '../types/employee'
import { attendanceToCsv, downloadCsv } from './csv'
import { formatDateTime, formatDuration, formatTime } from './format'
import { PERIODS, periodStart, summarizeEmployee, type Period } from './attendanceSummary'
import { useNow } from './useNow'

const TYPES: RecordType[] = ['IN', 'OUT', 'DENY', 'FAULT', 'ENROLL', 'CLEAR', 'WIPE']

export default function Attendance() {
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  const clearAttendance = useStore((s) => s.clearAttendance)

  const [typeFilter, setTypeFilter] = useState<RecordType | 'ALL'>('ALL')
  const [empFilter, setEmpFilter] = useState<string>('ALL') // an ID as text, or 'ALL'
  const [period, setPeriod] = useState<Period>('all')

  const nameOf = (id: number | null) => displayName(id, employees, nicknames)
  // Start of the chosen period; useNow ticks each minute, so "today" stays correct.
  const from = periodStart(period, useNow())

  // Employee IDs that appear in the log, for the filter drop-down.
  const idsInLog = useMemo(() => {
    const ids = new Set<number>()
    for (const r of attendance) if (r.employeeId !== null) ids.add(r.employeeId)
    return [...ids].sort((a, b) => a - b)
  }, [attendance])

  // Rows that pass all three filters, newest first.
  const rows = useMemo(
    () =>
      attendance
        .filter((r) => r.receivedAt >= from)
        .filter((r) => typeFilter === 'ALL' || r.type === typeFilter)
        .filter((r) => empFilter === 'ALL' || r.employeeId === Number(empFilter))
        .reverse(),
    [attendance, typeFilter, empFilter, from],
  )

  // Summary card, only when one employee is selected.
  const summary = useMemo(
    () => (empFilter === 'ALL' ? null : summarizeEmployee(attendance, Number(empFilter), from)),
    [attendance, empFilter, from],
  )
  const periodLabel = PERIODS.find((p) => p.key === period)!.label.toLowerCase()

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
          <label>
            Period{' '}
            <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
              {PERIODS.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
          </label>
          <button disabled={rows.length === 0} onClick={exportCsv}>Export CSV</button>
          <button disabled={attendance.length === 0} onClick={clearLog}>Clear log</button>
        </div>
        <div className="muted">
          {rows.length} of {attendance.length} rows. Times are when this computer received each scan
          (the device itself only counts seconds since it was switched on). Export uses the current filters.
        </div>
      </div>

      {summary && (
        <div className="card">
          <h3>
            {nameOf(Number(empFilter))}, {periodLabel}
          </h3>
          <div className="summary-grid">
            <div className="summary-tile">
              <div className="summary-value">{summary.daysPresent}</div>
              <div className="muted">{summary.daysPresent === 1 ? 'day present' : 'days present'}</div>
            </div>
            <div className="summary-tile">
              <div className="summary-value">{summary.checkIns}</div>
              <div className="muted">check-ins</div>
            </div>
            <div className="summary-tile">
              <div className="summary-value">{formatDuration(summary.minutesInside)}</div>
              <div className="muted">time inside (finished visits)</div>
            </div>
            <div className="summary-tile">
              <div className="summary-value">{summary.lastSeen ? formatDateTime(summary.lastSeen).slice(0, 16) : '-'}</div>
              <div className="muted">last seen</div>
            </div>
          </div>
          {summary.insideSince !== null && (
            <div className="admin">Inside now, since {formatTime(summary.insideSince)}</div>
          )}
        </div>
      )}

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
