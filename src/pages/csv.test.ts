import { describe, expect, it } from 'vitest'
import { attendanceToCsv, csvField } from './csv'
import type { AttendanceRecord } from '../types/employee'

describe('csvField', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('two\nlines')).toBe('"two\nlines"')
    expect(csvField(null)).toBe('')
    expect(csvField(87)).toBe('87')
  })

  it('stops Excel from treating text as a formula', () => {
    expect(csvField('=1+1')).toBe("'=1+1")
    expect(csvField('@cmd')).toBe("'@cmd")
  })
})

describe('attendanceToCsv', () => {
  it('has a BOM, a header, CRLF endings and one row per record', () => {
    const recs: AttendanceRecord[] = [
      { seq: 1, receivedAt: new Date(2026, 9, 30, 14, 5, 9).getTime(), type: 'IN', employeeId: 2, confidence: 87, detail: 'EMP02 IN' },
      { seq: 2, receivedAt: new Date(2026, 9, 30, 14, 6, 0).getTime(), type: 'FAULT', employeeId: null, confidence: null, detail: '#GP sel=0x10 from ring 3' },
    ]
    const csv = attendanceToCsv(recs, (id) => (id === 2 ? 'Asha, Lab' : '?'))
    expect(csv.startsWith('﻿')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('Time,Type,Employee ID,Employee,Confidence,Direction,Detail')
    expect(lines[1]).toBe('2026-10-30 14:05:09,IN,2,"Asha, Lab",87,IN,EMP02 IN')
    expect(lines[2]).toBe('2026-10-30 14:06:00,FAULT,,,,,#GP sel=0x10 from ring 3')
    expect(lines[3]).toBe('') // file ends with CRLF
  })
})
