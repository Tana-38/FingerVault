// Period filters and the per-employee summary for the Attendance page.
// Pure functions (no React), so they are unit-tested in attendanceSummary.test.ts.
import type { AttendanceRecord } from '../types/employee'

export type Period = 'today' | '7d' | '30d' | 'all'

export const PERIODS: { key: Period; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
]

const DAY_MS = 24 * 60 * 60 * 1000

/** The earliest time (ms) that belongs to the period. */
export function periodStart(period: Period, now: number): number {
  if (period === 'all') return 0
  if (period === 'today') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0) // midnight today, local time
    return d.getTime()
  }
  return now - (period === '7d' ? 7 : 30) * DAY_MS
}

export interface EmployeeSummary {
  daysPresent: number        // different calendar days with at least one IN
  checkIns: number
  checkOuts: number
  minutesInside: number      // total of completed IN -> OUT visits
  insideSince: number | null // time of the last IN if they haven't gone OUT yet
  lastSeen: number | null    // time of their latest IN or OUT
}

/** Summary of one employee's IN/OUT records from `from` onwards. */
export function summarizeEmployee(records: AttendanceRecord[], employeeId: number, from: number): EmployeeSummary {
  const mine = records
    .filter((r) => r.employeeId === employeeId && r.receivedAt >= from && (r.type === 'IN' || r.type === 'OUT'))
    .sort((a, b) => a.receivedAt - b.receivedAt)

  const days = new Set<string>()
  let checkIns = 0
  let checkOuts = 0
  let totalMs = 0
  let openSince: number | null = null // when the current visit started

  for (const r of mine) {
    if (r.type === 'IN') {
      checkIns++
      days.add(new Date(r.receivedAt).toDateString()) // one entry per calendar day
      openSince = r.receivedAt
    } else {
      checkOuts++
      if (openSince !== null) totalMs += r.receivedAt - openSince // visit finished
      openSince = null
    }
  }

  return {
    daysPresent: days.size,
    checkIns,
    checkOuts,
    minutesInside: Math.round(totalMs / 60000),
    insideSince: openSince,
    lastSeen: mine.length ? mine[mine.length - 1].receivedAt : null,
  }
}
