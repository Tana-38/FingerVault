// CSV export for the Attendance Log.
// Made to open cleanly in Excel:
//  - starts with a UTF-8 BOM, so Excel reads the text as UTF-8
//  - uses CRLF line endings (Windows style)
//  - wraps a field in quotes if it contains a comma, quote or newline
//  - puts ' in front of text that starts with = + - @, so Excel doesn't run it
//    as a formula (nicknames are typed by users)
import type { AttendanceRecord } from '../types/employee'
import { formatDateTime } from './format'

const BOM = '﻿'
const HEADER = ['Time', 'Type', 'Employee ID', 'Employee', 'Confidence', 'Direction', 'Detail']

export function csvField(value: string | number | null): string {
  let text = value === null ? '' : String(value)
  if (/^[=+\-@]/.test(text)) text = "'" + text
  if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"'
  return text
}

/** nameOf(id) gives the display name (nickname or firmware name). */
export function attendanceToCsv(records: AttendanceRecord[], nameOf: (id: number | null) => string): string {
  const rows = records.map((r) => [
    formatDateTime(r.receivedAt),
    r.type,
    r.employeeId,
    r.employeeId === null ? '' : nameOf(r.employeeId),
    r.confidence,
    r.type === 'IN' || r.type === 'OUT' ? r.type : '',
    r.detail,
  ])
  const lines = [HEADER, ...rows].map((row) => row.map(csvField).join(','))
  return BOM + lines.join('\r\n') + '\r\n'
}

/** Make the browser download `text` as a file. */
export function downloadCsv(text: string, filename: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
