import { describe, expect, it } from 'vitest'
import { LineParser } from './parser'
import type { AppEvent } from '../types/events'
// "?raw" makes Vite give us the file contents as a plain string.
import fixture from '../fixtures/sample-session.txt?raw'

/** Feed every fixture line through a fresh parser, keep the non-null events. */
function parseFixture(): AppEvent[] {
  const parser = new LineParser()
  const events: AppEvent[] = []
  for (const line of fixture.split('\n')) {
    const ev = parser.feed(line)
    if (ev) events.push(ev)
  }
  return events
}

const events = parseFixture()
const ofKind = <K extends AppEvent['kind']>(kind: K) =>
  events.filter((e): e is Extract<AppEvent, { kind: K }> => e.kind === kind)

describe('LineParser on sample-session.txt', () => {
  it('starts with the boot banner', () => {
    expect(events[0]).toEqual({ kind: 'BootStarted' })
  })

  it('reads the POST steps, including the strap value', () => {
    const steps = ofKind('PostStep').map((s) => s.step)
    expect(steps).toEqual([1, 2, 3, 4, 5, 6, 8])
    expect(ofKind('PostStep').find((s) => s.step === 2)).toMatchObject({ ok: true, detail: 'strap=0xA' })
    expect(ofKind('PostStep').find((s) => s.step === 8)?.detail).toBe('employees=3')
  })

  it('reads all six GDT rows (they have no [RM] tag)', () => {
    const rows = ofKind('GdtRow').map((e) => e.row)
    expect(rows).toHaveLength(6)
    expect(rows[3]).toEqual({ index: 4, selector: 0x23, base: 0x100, limit: 0xff, access: 0xe0, dpl: 3, type: 'DATA RO' })
  })

  it('leaves the GDT state when the table ends', () => {
    // POST6 comes straight after the table and must still be recognised.
    expect(ofKind('PostStep').some((s) => s.step === 6)).toBe(true)
  })

  it('reads sensor info and the touch IRQ edge', () => {
    expect(ofKind('SensorInfo')[0]).toEqual({ kind: 'SensorInfo', online: true, capacity: 162, securityLevel: 3, templates: 3 })
    expect(ofKind('InputMode')[0]).toEqual({ kind: 'InputMode', mode: 'irq', edge: 'RISING' })
  })

  it('sees protected mode and ring 3', () => {
    expect(ofKind('ModeChanged')).toEqual([{ kind: 'ModeChanged', mode: 'PM' }])
    expect(ofKind('CplChanged')).toEqual([{ kind: 'CplChanged', cpl: 3, reason: 'task' }])
  })

  it('reads staff IN, staff OUT and the admin scan', () => {
    expect(ofKind('AccessGranted')).toEqual([
      { kind: 'AccessGranted', id: 2, conf: 87, dir: 'IN' },
      { kind: 'AccessGranted', id: 3, conf: 99, dir: 'IN' },
      { kind: 'AccessGranted', id: 2, conf: 112, dir: 'OUT' },
      { kind: 'AccessGranted', id: 1, conf: 156, dir: 'IN' },
    ])
    expect(ofKind('AdminElevated')).toEqual([{ kind: 'AdminElevated', seconds: 15 }])
    expect(ofKind('AdminExpired')).toHaveLength(1)
  })

  it('reads the ring-3 #GP with its selector', () => {
    expect(ofKind('GpFault')).toEqual([{ kind: 'GpFault', selector: 0x10, cpl: 3 }])
  })

  it('reads counter changes and the clear', () => {
    expect(ofKind('CounterChanged').map((e) => e.q)).toEqual([1, 2, 1, 2])
    expect(ofKind('CounterCleared')).toHaveLength(1)
  })

  it('wraps the V86 dump and pulls employee rows and counters out of it', () => {
    const start = events.findIndex((e) => e.kind === 'V86Started')
    const end = events.findIndex((e) => e.kind === 'V86Ended')
    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    // Everything in between is a V86Line (event log rows are NOT read as MATCH etc.)
    expect(events.slice(start + 1, end).every((e) => e.kind === 'V86Line')).toBe(true)

    const lines = ofKind('V86Line')
    const emps = lines.filter((l) => l.employee).map((l) => l.employee)
    expect(emps).toEqual([
      { id: 1, name: 'EMP01', inside: false, entries: 1, lastUptime: 47, admin: true },
      { id: 2, name: 'EMP02', inside: false, entries: 1, lastUptime: 33, admin: false },
      { id: 3, name: 'EMP03', inside: false, entries: 1, lastUptime: 25, admin: false },
    ])
    expect(lines.find((l) => l.counters)?.counters).toEqual({ irqs: 4, faults: 1, v86Traps: 731 })
    expect(lines.find((l) => l.pipeline)?.pipeline).toEqual({ cycles: 412345, instr: 549793, paired: 137448 })
  })

  it('reads NO MATCH and the polling toggle after the dump', () => {
    expect(ofKind('AccessDenied')).toHaveLength(1)
    expect(events[events.length - 1]).toEqual({ kind: 'InputMode', mode: 'poll' })
  })

  it('keeps unknown lines as RawLine', () => {
    const raw = ofKind('RawLine').map((e) => e.text)
    expect(raw).toContain('[RM] map: IVT 000 | GDT 040 | CS 080 | DS 100 | SS 200 | ES/LOG 280')
    expect(raw.some((t) => t.startsWith('keys:'))).toBe(true)
  })
})

describe('LineParser edge cases', () => {
  it('strips \\r and ignores blank lines', () => {
    const p = new LineParser()
    expect(p.feed('[DLD] counter Q=7\r')).toEqual({ kind: 'CounterChanged', q: 7 })
    expect(p.feed('\r')).toBeNull()
    expect(p.feed('')).toBeNull()
  })

  it('never throws on junk', () => {
    const p = new LineParser()
    for (const junk of ['\u0000ÿ', '[INT 0Ah] MATCH id=', '[STAT]', '=====', '    1   08']) {
      expect(() => p.feed(junk)).not.toThrow()
    }
  })

  it('a reset in the middle of a V86 dump starts a fresh boot', () => {
    const p = new LineParser()
    p.feed('===== V86 TASK: LEGACY LOG DUMP via COM1 (0x3F8) =====')
    expect(p.feed('==== ArchBio-EMS : RESET -> REAL MODE (CR0.PE=0) ====')).toEqual({ kind: 'BootStarted' })
    expect(p.feed('[DLD] counter Q=0')).toEqual({ kind: 'CounterChanged', q: 0 })
  })

  it('reads the other boot variants', () => {
    const p = new LineParser()
    expect(p.feed('[RM] sensor NOT FOUND (check TX/RX swap, 5V) - use keys 1-9 to simulate')).toEqual({ kind: 'SensorInfo', online: false })
    expect(p.feed('[RM] touch idle HIGH -> INT0 on FALLING edge')).toEqual({ kind: 'InputMode', mode: 'irq', edge: 'FALLING' })
    expect(p.feed('[RM] touch line unstable -> polling fallback')).toEqual({ kind: 'InputMode', mode: 'poll' })
    expect(p.feed('[RM] POST3 RAM FAIL')).toMatchObject({ kind: 'PostStep', step: 3, ok: false })
    expect(p.feed('[PM] no employees: CPL=0 provisioning, press ENROLL')).toEqual({ kind: 'CplChanged', cpl: 0, reason: 'provisioning' })
    expect(p.feed('[CFG] FP touch IRQ mode (INT0)')).toEqual({ kind: 'InputMode', mode: 'irq' })
  })

  it('reads system calls and other faults', () => {
    const p = new LineParser()
    expect(p.feed('[SYS] enrolled template ID 4')).toEqual({ kind: 'Enrolled', id: 4 })
    expect(p.feed('[SYS] sensor DB + DS wiped')).toEqual({ kind: 'DbWiped' })
    expect(p.feed('[EXC] #SS stack-segment fault')).toEqual({ kind: 'SsFault' })
    expect(p.feed('*** TRIPLE FAULT -> CPU RESET ***')).toEqual({ kind: 'TripleFault' })
    expect(p.feed('[DLD] Gray check FAILED')).toEqual({ kind: 'GrayCheckFailed' })
  })

  it('reads the PROPOSED [STAT] and [EMP] lines', () => {
    const p = new LineParser()
    expect(p.feed('[STAT] mode=PM cpl=3 occ=5 ipc=133 irq=4 faults=1 admin=12')).toEqual({
      kind: 'Stat', mode: 'PM', cpl: 3, occ: 5, ipc100: 133, irq: 4, faults: 1, adminLeft: 12,
    })
    expect(p.feed('[EMP] id=1 name=EMP01 in=1 entries=3 last=120 admin=1')).toEqual({
      kind: 'EmployeeLine',
      employee: { id: 1, name: 'EMP01', inside: true, entries: 3, lastUptime: 120, admin: true },
    })
  })
})
