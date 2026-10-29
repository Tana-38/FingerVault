// SHARED TYPE (agreed with Harshu).
// An AppEvent is the meaning of ONE line printed by the firmware.
// The parser (src/data/parser.ts) turns text lines into these events, and the
// store (src/data/store.ts) updates the app state from them.

/** CPU mode the firmware is emulating: Real, Protected or Virtual-8086. */
export type CpuMode = 'RM' | 'PM' | 'VM'

/** Privilege ring. The firmware only ever uses ring 0 (kernel) and ring 3 (user). */
export type Ring = 0 | 3

/** One employee as the firmware reports it (V86 dump row or [EMP] line). */
export interface EmployeeSnapshot {
  id: number          // sensor slot 1..16 (ID 1 is the admin)
  name: string        // firmware name, e.g. "EMP01"
  inside: boolean
  entries: number     // how many times they came IN since boot
  lastUptime: number  // firmware uptime in seconds at their last scan
  admin: boolean
}

/** One row of the GDT table printed during the real-mode POST. */
export interface GdtRow {
  index: number
  selector: number
  base: number
  limit: number
  access: number
  dpl: number
  type: string        // "CODE", "DATA RW" or "DATA RO"
}

export type AppEvent =
  // ---- Real-mode boot (POST) ----
  | { kind: 'BootStarted' }
  | { kind: 'PostStep'; step: number; ok: boolean; detail: string }
  | { kind: 'SensorInfo'; online: boolean; capacity?: number; securityLevel?: number; templates?: number }
  | { kind: 'InputMode'; mode: 'irq' | 'poll'; edge?: 'RISING' | 'FALLING' }
  | { kind: 'GdtRow'; row: GdtRow }
  // ---- Mode and privilege ----
  | { kind: 'ModeChanged'; mode: CpuMode }
  | { kind: 'CplChanged'; cpl: Ring; reason: 'task' | 'provisioning' }
  | { kind: 'AdminElevated'; seconds: number } // means CPL is now 0
  | { kind: 'AdminExpired' }                   // means CPL is now 3
  // ---- Fingerprint interrupt (INT 0Ah) ----
  | { kind: 'AccessGranted'; id: number; conf: number; dir: 'IN' | 'OUT' }
  | { kind: 'AccessDenied' }
  // ---- Exceptions ----
  | { kind: 'GpFault'; selector: number; cpl: Ring }
  | { kind: 'SsFault' }
  | { kind: 'TripleFault' }
  // ---- System calls ----
  | { kind: 'Enrolled'; id: number }
  | { kind: 'CounterCleared' }
  | { kind: 'DbWiped' }
  // ---- Digital logic ----
  | { kind: 'CounterChanged'; q: number }
  | { kind: 'GrayCheckFailed' }
  // ---- Virtual-8086 log dump (a multi-line block) ----
  | { kind: 'V86Started' }
  | {
      kind: 'V86Line'
      text: string
      employee?: EmployeeSnapshot
      counters?: { irqs: number; faults: number; v86Traps: number }
      pipeline?: { cycles: number; instr: number; paired: number }
    }
  | { kind: 'V86Ended' }
  // ---- PROPOSED firmware lines (may not exist yet) ----
  | { kind: 'Stat'; mode: CpuMode; cpl: Ring; occ: number; ipc100: number; irq: number; faults: number; adminLeft: number }
  | { kind: 'EmployeeLine'; employee: EmployeeSnapshot }
  // ---- Anything we don't recognise ----
  | { kind: 'RawLine'; text: string }
