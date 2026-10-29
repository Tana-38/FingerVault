// LineParser: turns ONE firmware text line into ONE AppEvent (or null).
//
// Every pattern below was copied from a Serial.print in the firmware
// (docs/ArchBio_EMS_Blueprint.pdf, Appendix B). Pure logic: no React, no
// browser APIs, so it can be unit-tested on its own.
//
// It needs a little state because two outputs span several lines:
//   - the GDT table during POST (rows have no "[RM]" tag)
//   - the V86 log dump (all lines between the START and END banners)

import type { AppEvent, CpuMode, EmployeeSnapshot, Ring } from '../types/events'

type State = 'normal' | 'gdt' | 'v86'

// One rule = a regular expression + a function that builds the event from
// the regex match (m[1], m[2], ... are the parts in brackets).
interface Rule {
  re: RegExp
  make: (m: RegExpMatchArray) => AppEvent
}

// Rules for normal lines, checked from top to bottom. \s+ instead of a
// single space so that small spacing changes in the firmware don't break us.
const RULES: Rule[] = [
  // ---- Real-mode POST ----
  { re: /^\[RM\] POST1 decoder walk done/, make: () => ({ kind: 'PostStep', step: 1, ok: true, detail: '74138 decoder walk done' }) },
  {
    re: /^\[RM\] POST2 strap .*=\s*0x([0-9A-F]+)/i,
    make: (m) => {
      const value = parseInt(m[1], 16)
      return { kind: 'PostStep', step: 2, ok: value === 0xa, detail: `strap=0x${value.toString(16).toUpperCase()}` }
    },
  },
  { re: /^\[RM\] POST3 RAM (ok|FAIL)/, make: (m) => ({ kind: 'PostStep', step: 3, ok: m[1] === 'ok', detail: `RAM ${m[1]}` }) },
  { re: /^\[RM\] POST4 IVT/, make: () => ({ kind: 'PostStep', step: 4, ok: true, detail: 'IVT built' }) },
  // (the "[RM] GDT:" header is handled in feed() because it changes state)
  { re: /^\[RM\] POST6 micro-program/, make: () => ({ kind: 'PostStep', step: 6, ok: true, detail: 'micro-program copied to CS' }) },
  {
    re: /^\[RM\] sensor OK cap=(\d+)\s+secLvl=(\d+)\s+templates=(\d+)/,
    make: (m) => ({ kind: 'SensorInfo', online: true, capacity: +m[1], securityLevel: +m[2], templates: +m[3] }),
  },
  { re: /^\[RM\] sensor NOT FOUND/, make: () => ({ kind: 'SensorInfo', online: false }) },
  {
    re: /^\[RM\] touch idle (LOW|HIGH)\s+-> INT0 on (RISING|FALLING)/,
    make: (m) => ({ kind: 'InputMode', mode: 'irq', edge: m[2] as 'RISING' | 'FALLING' }),
  },
  { re: /^\[RM\] touch line/, make: () => ({ kind: 'InputMode', mode: 'poll' }) }, // "unstable" or "FORCE_POLLING=1"
  {
    re: /^\[RM\] POST8 DS rebuilt, employees=(\d+)/,
    make: (m) => ({ kind: 'PostStep', step: 8, ok: true, detail: `employees=${m[1]}` }),
  },

  // ---- Protected mode and rings ----
  { re: /^\[PM\] CR0\.PE=1.*PROTECTED MODE/, make: () => ({ kind: 'ModeChanged', mode: 'PM' }) },
  { re: /^\[PM\] task at CPL=3/, make: () => ({ kind: 'CplChanged', cpl: 3, reason: 'task' }) },
  { re: /^\[PM\] no employees: CPL=0 provisioning/, make: () => ({ kind: 'CplChanged', cpl: 0, reason: 'provisioning' }) },
  { re: /^\[PM\] admin: trap frame .*ring 0/, make: () => ({ kind: 'AdminElevated', seconds: 15 }) }, // ADMIN_SESSION_MS
  { re: /^\[PM\] admin session over/, make: () => ({ kind: 'AdminExpired' }) },

  // ---- Fingerprint interrupt ----
  {
    re: /^\[INT 0Ah\] MATCH id=(\d+)\s+conf=(\d+)\s+->\s+(IN|OUT)/,
    make: (m) => ({ kind: 'AccessGranted', id: +m[1], conf: +m[2], dir: m[3] as 'IN' | 'OUT' }),
  },
  { re: /^\[INT 0Ah\] NO MATCH/, make: () => ({ kind: 'AccessDenied' }) },

  // ---- Exceptions ----
  {
    re: /^\[EXC\] #GP err=0x([0-9A-F]+)\s+CPL=(\d)/i,
    make: (m) => ({ kind: 'GpFault', selector: parseInt(m[1], 16), cpl: (+m[2] === 0 ? 0 : 3) as Ring }),
  },
  { re: /^\[EXC\] #SS/, make: () => ({ kind: 'SsFault' }) },
  { re: /TRIPLE FAULT/, make: () => ({ kind: 'TripleFault' }) },

  // ---- System calls ----
  { re: /^\[SYS\] enrolled template ID (\d+)/, make: (m) => ({ kind: 'Enrolled', id: +m[1] }) },
  { re: /^\[SYS\] counter cleared/, make: () => ({ kind: 'CounterCleared' }) },
  { re: /^\[SYS\] sensor DB \+ DS wiped/, make: () => ({ kind: 'DbWiped' }) },

  // ---- Digital logic ----
  { re: /^\[DLD\] counter Q=(\d+)/, make: (m) => ({ kind: 'CounterChanged', q: +m[1] }) },
  { re: /^\[DLD\] Gray check FAILED/, make: () => ({ kind: 'GrayCheckFailed' }) },

  // ---- Config ----
  { re: /^\[CFG\] FP polling mode/, make: () => ({ kind: 'InputMode', mode: 'poll' }) },
  { re: /^\[CFG\] FP touch IRQ mode/, make: () => ({ kind: 'InputMode', mode: 'irq' }) },

  // ---- PROPOSED lines (asked from Viral; may not exist yet) ----
  { re: /^\[STAT\] (.*)$/, make: (m) => statEvent(keyValues(m[1])) },
  { re: /^\[EMP\] (.*)$/, make: (m) => ({ kind: 'EmployeeLine', employee: empFromKeyValues(keyValues(m[1])) }) },
]

// Lines that matter no matter what state we are in.
const BOOT_BANNER = /^==== ArchBio-EMS : RESET -> REAL MODE/
const GDT_HEADER = /^\[RM\] GDT:/
const V86_START = /^===== V86 TASK/
const V86_END = /^===== END V86 TASK/

// A GDT row, e.g. "    4   23  100  0FF  E0  3   DATA RO"
const GDT_ROW = /^\s*(\d+)\s+([0-9A-F]{2})\s+([0-9A-F]{3})\s+([0-9A-F]{3})\s+([0-9A-F]{2})\s+(\d)\s+(CODE|DATA RW|DATA RO)\s*$/i

// V86 dump lines we can pull numbers out of.
const V86_EMP_ROW = /^(\d{2})\s+(\S+)\s+([YN])\s+(\d+)\s+(\d+)\s*(\[ADMIN\])?\s*$/ // "01 EMP01    N 0001    00047 [ADMIN]"
const V86_COUNTERS = /IRQs=(\d+)\s+faults=(\d+)\s+V86 I\/O traps=(\d+)/
const V86_PIPELINE = /PIPELINE cycles=(\d+)\s+instr=(\d+)\s+paired=(\d+)/

export class LineParser {
  private state: State = 'normal'

  /** Forget any half-finished block (call this when a new connection starts). */
  reset() {
    this.state = 'normal'
  }

  /** Parse one line. Returns null for blank lines. Never throws. */
  feed(rawLine: string): AppEvent | null {
    const line = rawLine.replace(/\s+$/, '') // drop \r and trailing spaces
    if (line.trim() === '') return null

    // A reset can happen at any moment (even in the middle of a V86 dump).
    if (BOOT_BANNER.test(line)) {
      this.state = 'normal'
      return { kind: 'BootStarted' }
    }

    // ---- Inside the V86 dump: everything is a V86Line until the END banner ----
    if (this.state === 'v86') {
      if (V86_END.test(line)) {
        this.state = 'normal'
        return { kind: 'V86Ended' }
      }
      return v86LineEvent(line)
    }

    // ---- Inside the GDT table: rows until the first line that isn't a row ----
    if (this.state === 'gdt') {
      const m = line.match(GDT_ROW)
      if (m) {
        return {
          kind: 'GdtRow',
          row: {
            index: +m[1],
            selector: parseInt(m[2], 16),
            base: parseInt(m[3], 16),
            limit: parseInt(m[4], 16),
            access: parseInt(m[5], 16),
            dpl: +m[6],
            type: m[7].toUpperCase(),
          },
        }
      }
      this.state = 'normal' // table finished; fall through and parse normally
    }

    // ---- Normal lines ----
    if (GDT_HEADER.test(line)) {
      this.state = 'gdt'
      return { kind: 'PostStep', step: 5, ok: true, detail: 'GDT built' }
    }
    if (V86_START.test(line)) {
      this.state = 'v86'
      return { kind: 'V86Started' }
    }
    for (const rule of RULES) {
      const m = line.match(rule.re)
      if (m) return rule.make(m)
    }
    return { kind: 'RawLine', text: line }
  }
}

// ----------------------------- helpers ------------------------------------

/** Build a V86Line, attaching any numbers we recognise in it. */
function v86LineEvent(line: string): AppEvent {
  const ev: Extract<AppEvent, { kind: 'V86Line' }> = { kind: 'V86Line', text: line }

  const e = line.match(V86_EMP_ROW)
  if (e) {
    ev.employee = { id: +e[1], name: e[2], inside: e[3] === 'Y', entries: +e[4], lastUptime: +e[5], admin: !!e[6] }
  }
  const c = line.match(V86_COUNTERS)
  if (c) ev.counters = { irqs: +c[1], faults: +c[2], v86Traps: +c[3] }
  const p = line.match(V86_PIPELINE)
  if (p) ev.pipeline = { cycles: +p[1], instr: +p[2], paired: +p[3] }

  return ev
}

/** "a=1 b=xyz" -> { a: "1", b: "xyz" } */
function keyValues(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of text.trim().split(/\s+/)) {
    const eq = part.indexOf('=')
    if (eq > 0) out[part.slice(0, eq)] = part.slice(eq + 1)
  }
  return out
}

/** Read a number field, using 0 if it is missing or not a number. */
function num(kv: Record<string, string>, key: string): number {
  const n = Number(kv[key])
  return Number.isFinite(n) ? n : 0
}

function statEvent(kv: Record<string, string>): AppEvent {
  const mode: CpuMode = kv.mode === 'RM' || kv.mode === 'VM' ? kv.mode : 'PM'
  return {
    kind: 'Stat',
    mode,
    cpl: num(kv, 'cpl') === 0 ? 0 : 3,
    occ: num(kv, 'occ'),
    ipc100: num(kv, 'ipc'),
    irq: num(kv, 'irq'),
    faults: num(kv, 'faults'),
    adminLeft: num(kv, 'admin'),
  }
}

function empFromKeyValues(kv: Record<string, string>): EmployeeSnapshot {
  const id = num(kv, 'id')
  return {
    id,
    name: kv.name ?? `EMP${String(id).padStart(2, '0')}`,
    inside: kv.in === '1',
    entries: num(kv, 'entries'),
    lastUptime: num(kv, 'last'),
    admin: kv.admin === '1',
  }
}
