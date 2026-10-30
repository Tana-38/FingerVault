import { describe, expect, it } from 'vitest'
import { periodStart, summarizeEmployee } from './attendanceSummary'
import type { AttendanceRecord, RecordType } from '../types/employee'

let seq = 1
function rec(type: RecordType, employeeId: number | null, at: Date): AttendanceRecord {
  return { seq: seq++, receivedAt: at.getTime(), type, employeeId, confidence: null, detail: '' }
}

// Two days of records for employee 2, plus noise from others.
const records: AttendanceRecord[] = [
  rec('IN', 2, new Date(2026, 9, 28, 9, 0)),
  rec('OUT', 2, new Date(2026, 9, 28, 17, 30)), // 8 h 30 min
  rec('IN', 3, new Date(2026, 9, 28, 9, 5)),
  rec('DENY', null, new Date(2026, 9, 28, 10, 0)),
  rec('IN', 2, new Date(2026, 9, 29, 9, 15)),
  rec('OUT', 2, new Date(2026, 9, 29, 12, 15)), // 3 h
  rec('IN', 2, new Date(2026, 9, 29, 13, 0)),   // still inside
]

describe('summarizeEmployee', () => {
  it('counts days, check-ins, time inside, and an open visit', () => {
    expect(summarizeEmployee(records, 2, 0)).toEqual({
      daysPresent: 2,
      checkIns: 3,
      checkOuts: 2,
      minutesInside: 11 * 60 + 30,
      insideSince: new Date(2026, 9, 29, 13, 0).getTime(),
      lastSeen: new Date(2026, 9, 29, 13, 0).getTime(),
    })
  })

  it('only uses records from the start of the period', () => {
    const s = summarizeEmployee(records, 2, new Date(2026, 9, 29, 0, 0).getTime())
    expect(s.daysPresent).toBe(1)
    expect(s.minutesInside).toBe(180)
  })

  it('returns zeros for someone with no records', () => {
    expect(summarizeEmployee(records, 9, 0)).toMatchObject({ daysPresent: 0, checkIns: 0, minutesInside: 0, lastSeen: null })
  })
})

describe('periodStart', () => {
  const now = new Date(2026, 9, 30, 15, 45).getTime()
  it('today starts at local midnight', () => {
    expect(periodStart('today', now)).toBe(new Date(2026, 9, 30, 0, 0).getTime())
  })
  it('last 30 days goes back 30 x 24 hours', () => {
    expect(periodStart('30d', now)).toBe(now - 30 * 24 * 60 * 60 * 1000)
  })
  it('all time starts at 0', () => {
    expect(periodStart('all', now)).toBe(0)
  })
})
