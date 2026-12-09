import { describe, expect, it } from 'vitest'
import type { AttendanceRecord } from '../types/employee'
import {
  DEPARTMENTS, SAMPLE_DEPT, SAMPLE_PEOPLE, applySlice, arrivalBins, clockTime, hoursText, longestStreak, openDates, perPerson, personDays, sampleRecords, totals,
} from './peopleStats'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
let seq = 1
const rec = (type: 'IN' | 'OUT' | 'DENY', id: number | null, ms: number): AttendanceRecord =>
  ({ seq: seq++, receivedAt: ms, type, employeeId: id, confidence: null, detail: '' })

const LOG = [
  rec('IN', 2, at(1, 9, 0)), rec('OUT', 2, at(1, 12, 0)), // lunch break
  rec('IN', 2, at(1, 13, 0)), rec('OUT', 2, at(1, 17, 0)),
  rec('IN', 3, at(1, 10, 0)), rec('OUT', 3, at(1, 18, 0)),
  rec('IN', 2, at(2, 9, 15)), // still inside: no minutes yet
  rec('DENY', null, at(2, 9, 20)),
]

describe('personDays', () => {
  const days = personDays(LOG)

  it('makes one row per person per day, adding up every finished visit', () => {
    const asha = days.filter((d) => d.id === 2).sort((a, b) => a.date.localeCompare(b.date))
    expect(asha).toHaveLength(2)
    expect(asha[0]).toMatchObject({ date: '2026-12-01', firstIn: 540, minutes: 7 * 60 })
    expect(asha[1]).toMatchObject({ date: '2026-12-02', firstIn: 555, minutes: 0 })
  })

  it('slices by date, weekday and person, and counts open days', () => {
    const slice = { from: '2026-12-01', to: '2026-12-01', weekdays: new Set([0, 1, 2, 3, 4, 5, 6]), ids: new Set([3]) }
    expect(applySlice(days, slice).map((d) => d.id)).toEqual([3])
    expect(openDates(days, { ...slice, to: '2026-12-02' })).toEqual(['2026-12-01', '2026-12-02'])
  })

  it('summarises arrival, hours and punctuality', () => {
    const t = totals(days)
    expect(t.personDays).toBe(3)
    expect(t.avgMinutes).toBe(7.5 * 60) // the unfinished day is left out
    expect(t.onTimeShare).toBeCloseTo(2 / 3)
    const rows = perPerson(days, [2, 3], 2)
    expect(rows[0]).toMatchObject({ id: 2, personDays: 2, rate: 1 })
    expect(rows[1]).toMatchObject({ id: 3, personDays: 1, rate: 0.5 })
  })

  it('finds the longest run of open days in a row', () => {
    const open = ['2026-12-01', '2026-12-02', '2026-12-03']
    expect(longestStreak(days, 2, open)).toBe(2)
    expect(longestStreak(days, 3, open)).toBe(1)
  })

  it('bins arrival times, keeping outliers in the end bins', () => {
    const bins = arrivalBins(days, 540, 600, 30)
    expect(bins.map((b) => b.count)).toEqual([2, 1])
  })
})

describe('wording and sample data', () => {
  it('formats times kindly', () => {
    expect(clockTime(545)).toBe('9:05 am')
    expect(clockTime(13 * 60)).toBe('1:00 pm')
    expect(hoursText(490)).toBe('8 h 10 min')
  })

  it('builds the same sample every time, with nobody in at weekends', () => {
    const now = at(7, 12)
    const a = sampleRecords(now)
    expect(a).toEqual(sampleRecords(now))
    expect(a.length).toBeGreaterThan(300)
    expect(personDays(a).some((d) => d.dow === 0 || d.dow === 6)).toBe(false)
  })

  it('has a fake company of 200-500 uniquely named people, each in a known department', () => {
    const ids = Object.keys(SAMPLE_PEOPLE).map(Number)
    expect(ids.length).toBeGreaterThanOrEqual(200)
    expect(ids.length).toBeLessThanOrEqual(500)
    expect(new Set(Object.values(SAMPLE_PEOPLE)).size).toBe(ids.length)
    expect(ids.every((id) => DEPARTMENTS.includes(SAMPLE_DEPT[id]))).toBe(true)
    const seen = new Set(personDays(sampleRecords(at(7, 12))).map((d) => d.id))
    expect(seen.size).toBeGreaterThan(ids.length * 0.9) // nearly everyone shows up at least once
  })
})
