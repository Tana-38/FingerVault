// SHARED TYPE (agreed with Harshu).
import type { EmployeeSnapshot } from './events'

/** An employee as the app keeps it: the firmware data plus browser-only extras. */
export interface Employee extends EmployeeSnapshot {
  nickname?: string          // typed in the Employees page, saved in localStorage
  lastSeenAt: number | null  // browser time (ms since 1970) of their last scan
}

/** The kinds of rows shown in the Attendance Log. */
export type RecordType = 'IN' | 'OUT' | 'DENY' | 'FAULT' | 'ENROLL' | 'CLEAR' | 'WIPE'

/** One row of the Attendance Log. */
export interface AttendanceRecord {
  seq: number                 // running number, unique per row
  receivedAt: number          // browser time (ms); the firmware only knows uptime
  type: RecordType
  employeeId: number | null   // null for DENY / FAULT / CLEAR / WIPE
  confidence: number | null   // fingerprint match confidence, IN/OUT only
  detail: string              // short human text, e.g. "#GP sel=0x10 from ring 3"
}
