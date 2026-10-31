// The app's single state store (Zustand).
//
// Flow:  DataSource --line--> LineParser --AppEvent--> applyEvent() --> store
//
// applyEvent() is a plain function (state + event -> changes), so it can be
// tested without React. The Zustand part below just wraps it, adds actions,
// and saves the attendance log + nicknames to localStorage.
//
// FIELD NAMES (Harshu's screens read these):
//   connection, connectionMsg, sourceName   link status
//   mode ('RM'|'PM'|'VM'|null), cpl (0|3|null), protectedSeen
//   adminSecondsLeft                        admin ring-0 countdown
//   occupancy (Q, 0..31), grayCheckFailed
//   irqCount, faultCount, ipc100 (IPC x 100, null if unknown)
//   inputMode ('irq'|'poll'|null), sensorOnline (true|false|null)
//   employees (by id), nicknames (by id), attendance
//   rawLines (last 500), postLog, gdtRows, v86Lines, v86Active
//   toast, pendingCommand, pendingEnrollName

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ConnectionStatus } from '../types/DataSource'
import type { AppEvent, CpuMode, EmployeeSnapshot, GdtRow, Ring } from '../types/events'
import type { AttendanceRecord, Employee, RecordType } from '../types/employee'
import { describeEvent, hex, type Tone } from './describe'

export const RAW_LINE_LIMIT = 500
export const ATTENDANCE_LIMIT = 5000 // keeps localStorage well under its ~5 MB limit

export interface RawLine { seq: number; at: number; text: string }
export interface PostEntry { step: number; ok: boolean; detail: string }
export interface Toast { id: number; text: string; tone: Tone }

export interface AppData {
  // link
  connection: ConnectionStatus
  connectionMsg: string
  sourceName: string
  // CPU model
  mode: CpuMode | null          // null = no boot seen yet
  cpl: Ring | null
  protectedSeen: boolean        // commands are allowed only after this
  adminSecondsLeft: number
  // counters
  occupancy: number
  grayCheckFailed: boolean
  irqCount: number
  faultCount: number
  ipc100: number | null
  // hardware
  inputMode: 'irq' | 'poll' | null
  sensorOnline: boolean | null
  // people and history
  employees: Record<number, Employee>
  nicknames: Record<number, string>
  fingerprints: Record<number, string> // ID -> laptop sensor key (laptopFingerprint.ts)
  attendance: AttendanceRecord[]
  nextSeq: number
  // logs for the debug panel and Harshu's screens
  rawLines: RawLine[]
  postLog: PostEntry[]
  gdtRows: GdtRow[]
  v86Lines: string[]
  v86Active: boolean
  // command feedback
  toast: Toast | null
  pendingCommand: { key: string; sentAt: number } | null
  // Name typed in "Register employee", waiting for "[SYS] enrolled template ID N"
  pendingEnrollName: string | null
}

export const initialData: AppData = {
  connection: 'disconnected',
  connectionMsg: '',
  sourceName: '',
  mode: null,
  cpl: null,
  protectedSeen: false,
  adminSecondsLeft: 0,
  occupancy: 0,
  grayCheckFailed: false,
  irqCount: 0,
  faultCount: 0,
  ipc100: null,
  inputMode: null,
  sensorOnline: null,
  employees: {},
  nicknames: {},
  fingerprints: {},
  attendance: [],
  nextSeq: 1,
  rawLines: [],
  postLog: [],
  gdtRows: [],
  v86Lines: [],
  v86Active: false,
  toast: null,
  pendingCommand: null,
  pendingEnrollName: null,
}

const ADMIN_ID = 1 // the firmware's ADMIN_ID

/** Default firmware name for an ID, same format as empCreate(): "EMP02". */
function defaultName(id: number): string {
  return 'EMP' + String(id).padStart(2, '0')
}

/** Get an employee, or a fresh one if we haven't seen this ID yet. */
function getEmployee(s: AppData, id: number): Employee {
  return (
    s.employees[id] ?? {
      id, name: defaultName(id), inside: false, entries: 0, lastUptime: 0, admin: id === ADMIN_ID, lastSeenAt: null,
    }
  )
}

/** Replace the firmware fields of an employee, keep our browser-only fields. */
function withSnapshot(s: AppData, snap: EmployeeSnapshot): Record<number, Employee> {
  if (snap.id < 1) return s.employees // ignore broken lines
  const old = getEmployee(s, snap.id)
  return { ...s.employees, [snap.id]: { ...old, ...snap } }
}

/** Append one row to the attendance log (oldest rows dropped past the limit). */
function addRecord(
  s: AppData, now: number, type: RecordType, employeeId: number | null, confidence: number | null, detail: string,
): Partial<AppData> {
  const rec: AttendanceRecord = { seq: s.nextSeq, receivedAt: now, type, employeeId, confidence, detail }
  return { attendance: [...s.attendance, rec].slice(-ATTENDANCE_LIMIT), nextSeq: s.nextSeq + 1 }
}

/**
 * How ONE event changes the state. Returns only the fields that change.
 * `now` is the browser time (ms) when the line arrived.
 */
export function applyEvent(s: AppData, ev: AppEvent, now: number): Partial<AppData> {
  const changes = changesFor(s, ev, now)

  // If we are waiting for the reply to a command, the first interesting
  // event becomes the toast.
  const said = describeEvent(ev)
  if (s.pendingCommand && said) {
    changes.toast = { id: now, text: said.text, tone: said.tone }
    changes.pendingCommand = null
  }

  // "Register employee": the enroll worked, so the typed name belongs to this ID.
  if (ev.kind === 'Enrolled' && s.pendingEnrollName) {
    changes.nicknames = { ...s.nicknames, [ev.id]: s.pendingEnrollName }
    changes.toast = { id: now, text: `Registered ${s.pendingEnrollName} as ID ${ev.id}`, tone: 'ok' }
    changes.pendingEnrollName = null
  }
  // The enroll was refused or the Uno restarted: forget the name, so it can
  // never be attached to someone enrolled later.
  if (s.pendingEnrollName && (ev.kind === 'GpFault' || ev.kind === 'BootStarted' || ev.kind === 'TripleFault')) {
    changes.pendingEnrollName = null
  }
  return changes
}

function changesFor(s: AppData, ev: AppEvent, now: number): Partial<AppData> {
  switch (ev.kind) {
    // ---------------- boot ----------------
    case 'BootStarted': {
      // The CPU restarts in real mode. POST 8 rebuilds DS with everyone
      // outside and entries=0, so we do the same (but keep IDs + nicknames).
      // The attendance log is kept.
      const employees: Record<number, Employee> = {}
      for (const e of Object.values(s.employees)) employees[e.id] = { ...e, inside: false, entries: 0 }
      return {
        mode: 'RM', cpl: 0, protectedSeen: false, adminSecondsLeft: 0,
        occupancy: 0, grayCheckFailed: false, irqCount: 0, faultCount: 0, ipc100: null,
        inputMode: null, sensorOnline: null,
        postLog: [], gdtRows: [], v86Lines: [], v86Active: false,
        employees,
      }
    }
    case 'PostStep':
      return { postLog: [...s.postLog, { step: ev.step, ok: ev.ok, detail: ev.detail }] }
    case 'SensorInfo': {
      const detail = ev.online
        ? `sensor OK cap=${ev.capacity} secLvl=${ev.securityLevel} templates=${ev.templates}`
        : 'sensor NOT FOUND (use keys 1-9 to simulate)'
      return { sensorOnline: ev.online, postLog: [...s.postLog, { step: 7, ok: ev.online, detail }] }
    }
    case 'InputMode':
      return { inputMode: ev.mode }
    case 'GdtRow':
      return { gdtRows: [...s.gdtRows, ev.row] }

    // ---------------- mode and rings ----------------
    case 'ModeChanged':
      return { mode: ev.mode, protectedSeen: s.protectedSeen || ev.mode === 'PM' }
    case 'CplChanged':
      return { cpl: ev.cpl }
    case 'AdminElevated':
      return { cpl: 0, adminSecondsLeft: ev.seconds }
    case 'AdminExpired':
      return { cpl: 3, adminSecondsLeft: 0 }

    // ---------------- fingerprint ----------------
    case 'AccessGranted': {
      const old = getEmployee(s, ev.id)
      const goingIn = ev.dir === 'IN'
      const emp: Employee = { ...old, inside: goingIn, entries: old.entries + (goingIn ? 1 : 0), lastSeenAt: now }
      return {
        employees: { ...s.employees, [ev.id]: emp },
        irqCount: s.irqCount + 1,
        ...addRecord(s, now, ev.dir, ev.id, ev.conf, `${emp.name} ${ev.dir}`),
      }
    }
    case 'AccessDenied':
      return { irqCount: s.irqCount + 1, ...addRecord(s, now, 'DENY', null, null, 'No match in sensor DB') }

    // ---------------- faults ----------------
    case 'GpFault':
      return {
        faultCount: s.faultCount + 1,
        ...addRecord(s, now, 'FAULT', null, null, `#GP sel=0x${hex(ev.selector)} from ring ${ev.cpl}`),
      }
    case 'SsFault':
      return { faultCount: s.faultCount + 1, ...addRecord(s, now, 'FAULT', null, null, '#SS stack-segment fault') }
    case 'TripleFault':
      return { protectedSeen: false, ...addRecord(s, now, 'FAULT', null, null, 'TRIPLE FAULT -> CPU reset') }

    // ---------------- system calls ----------------
    case 'Enrolled': {
      const emp: Employee = { ...getEmployee(s, ev.id), inside: false, entries: 0 }
      // Firmware: the first enroll in provisioning mode starts a 15 s session.
      const startSession = s.cpl === 0 && s.adminSecondsLeft === 0
      return {
        employees: { ...s.employees, [ev.id]: emp },
        ...(startSession ? { adminSecondsLeft: 15 } : {}),
        ...addRecord(s, now, 'ENROLL', ev.id, null, `Enrolled ${emp.name}`),
      }
    }
    case 'CounterCleared': {
      const employees: Record<number, Employee> = {}
      for (const e of Object.values(s.employees)) employees[e.id] = { ...e, inside: false }
      return { occupancy: 0, employees, ...addRecord(s, now, 'CLEAR', null, null, 'Occupancy cleared (MR pulse)') }
    }
    case 'DbWiped':
      // Templates are gone, so the employee list is empty. Nicknames are kept.
      return { employees: {}, occupancy: 0, adminSecondsLeft: 0, ...addRecord(s, now, 'WIPE', null, null, 'Sensor DB + DS wiped') }

    // ---------------- digital logic ----------------
    case 'CounterChanged':
      return { occupancy: ev.q }
    case 'GrayCheckFailed':
      return { grayCheckFailed: true }

    // ---------------- V86 dump ----------------
    case 'V86Started':
      return { mode: 'VM', v86Active: true, v86Lines: [] }
    case 'V86Line': {
      const changes: Partial<AppData> = { v86Lines: [...s.v86Lines, ev.text] }
      if (ev.employee) changes.employees = withSnapshot(s, ev.employee)
      if (ev.counters) {
        changes.irqCount = ev.counters.irqs
        changes.faultCount = ev.counters.faults
      }
      if (ev.pipeline && ev.pipeline.cycles > 0) {
        changes.ipc100 = Math.round((ev.pipeline.instr * 100) / ev.pipeline.cycles)
      }
      return changes
    }
    case 'V86Ended':
      return { mode: 'PM', v86Active: false }

    // ---------------- proposed lines ----------------
    case 'Stat':
      return {
        mode: s.v86Active ? 'VM' : ev.mode,
        cpl: ev.cpl,
        protectedSeen: s.protectedSeen || ev.mode !== 'RM',
        occupancy: ev.occ,
        ipc100: ev.ipc100,
        irqCount: ev.irq,
        faultCount: ev.faults,
        adminSecondsLeft: ev.adminLeft,
      }
    case 'EmployeeLine':
      return { employees: withSnapshot(s, ev.employee) }

    case 'RawLine':
      return {}
  }
}

// =========================== Zustand store ================================

interface Actions {
  /** One line arrived: keep it in the raw log (the parsed event goes to applyEvent). */
  addRawLine(text: string): void
  handleEvent(ev: AppEvent): void
  setConnection(status: ConnectionStatus, msg?: string): void
  setSourceName(name: string): void
  /** Called once a second: runs the local admin countdown. */
  tickAdmin(): void
  setNickname(id: number, nickname: string): void
  clearAttendance(): void
  showToast(text: string, tone: Tone): void
  dismissToast(): void
  setPendingCommand(key: string | null): void
  setPendingEnrollName(name: string | null): void
}

export type AppState = AppData & Actions

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...initialData,

      addRawLine: (text) => {
        const s = get()
        const line: RawLine = { seq: (s.rawLines.at(-1)?.seq ?? 0) + 1, at: Date.now(), text }
        set({ rawLines: [...s.rawLines, line].slice(-RAW_LINE_LIMIT) })
      },

      handleEvent: (ev) => set(applyEvent(get(), ev, Date.now())),

      setConnection: (status, msg = '') => {
        // Once the link is gone, the firmware state we knew is stale.
        if (status === 'disconnected' || status === 'error') {
          set({ connection: status, connectionMsg: msg, protectedSeen: false, pendingCommand: null, pendingEnrollName: null })
        } else {
          set({ connection: status, connectionMsg: msg })
        }
      },

      setSourceName: (name) => set({ sourceName: name }),

      tickAdmin: () => {
        const left = get().adminSecondsLeft
        if (left > 0) set({ adminSecondsLeft: left - 1 })
      },

      setNickname: (id, nickname) => {
        const nicknames = { ...get().nicknames }
        if (nickname.trim()) nicknames[id] = nickname.trim()
        else delete nicknames[id]
        set({ nicknames })
      },

      clearAttendance: () => set({ attendance: [] }),

      showToast: (text, tone) => set({ toast: { id: Date.now(), text, tone } }),
      dismissToast: () => set({ toast: null }),
      setPendingCommand: (key) => set({ pendingCommand: key ? { key, sentAt: Date.now() } : null }),
      setPendingEnrollName: (name) => set({ pendingEnrollName: name }),
    }),
    {
      name: 'archbio-ems', // localStorage key
      // Only these survive a page reload; everything else comes from the Uno.
      partialize: (s) => ({ attendance: s.attendance, nicknames: s.nicknames, fingerprints: s.fingerprints, nextSeq: s.nextSeq }),
    },
  ),
)

// ======================= helpers for the screens ==========================

/** Display name: the nickname if set, otherwise the firmware name. */
export function displayName(id: number | null, employees: Record<number, Employee>, nicknames: Record<number, string>): string {
  if (id === null) return '-'
  return nicknames[id] ?? employees[id]?.name ?? defaultName(id)
}

/** Employees sorted by ID. Use inside useMemo: it builds a new array. */
export function employeeList(employees: Record<number, Employee>): Employee[] {
  return Object.values(employees).sort((a, b) => a.id - b.id)
}
