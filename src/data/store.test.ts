import { describe, expect, it } from 'vitest'
import { applyEvent, initialData, type AppData } from './store'
import { LineParser } from './parser'
import fixture from '../fixtures/sample-session.txt?raw'

/** Run every fixture line through parser + applyEvent, starting from `start`. */
function replay(start: AppData = initialData): AppData {
  const parser = new LineParser()
  let s = start
  let now = 1_000_000
  for (const line of fixture.split('\n')) {
    const ev = parser.feed(line)
    if (ev) s = { ...s, ...applyEvent(s, ev, now++) }
  }
  return s
}

describe('applyEvent on the sample session', () => {
  const s = replay()

  it('ends in protected mode, ring 3, after the admin session expired', () => {
    expect(s.mode).toBe('PM')
    expect(s.cpl).toBe(3)
    expect(s.protectedSeen).toBe(true)
    expect(s.adminSecondsLeft).toBe(0)
  })

  it('has Q=0 after the clear, and nobody inside', () => {
    expect(s.occupancy).toBe(0)
    expect(Object.values(s.employees).some((e) => e.inside)).toBe(false)
  })

  it('knows the three employees and that ID 1 is admin', () => {
    expect(Object.keys(s.employees).map(Number)).toEqual([1, 2, 3])
    expect(s.employees[1].admin).toBe(true)
    expect(s.employees[2]).toMatchObject({ name: 'EMP02', entries: 1, lastUptime: 33 })
  })

  it('takes counters and IPC from the V86 footer, then counts the later DENY', () => {
    expect(s.faultCount).toBe(1)
    expect(s.irqCount).toBe(5) // 4 from the dump + the NO MATCH after it
    expect(s.ipc100).toBe(133)
  })

  it('logs IN, IN, OUT, FAULT, IN, CLEAR, DENY in order', () => {
    expect(s.attendance.map((r) => r.type)).toEqual(['IN', 'IN', 'OUT', 'FAULT', 'IN', 'CLEAR', 'DENY'])
    expect(s.attendance[0]).toMatchObject({ employeeId: 2, confidence: 87 })
  })

  it('collects the POST log, GDT rows and V86 lines', () => {
    expect(s.postLog.map((p) => p.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(s.gdtRows).toHaveLength(6)
    expect(s.v86Lines[0]).toMatch(/^Real-mode addressing/)
    expect(s.v86Active).toBe(false)
    expect(s.inputMode).toBe('poll')
  })

  it('a second boot resets the CPU but keeps the attendance log and employee IDs', () => {
    const again = replay(s)
    expect(again.attendance).toHaveLength(14)
    expect(again.employees[2].entries).toBe(1) // reset to 0 at boot, then 1 IN
  })
})

describe('applyEvent details', () => {
  it('admin elevation sets ring 0 and a 15 s countdown', () => {
    const c = applyEvent({ ...initialData, cpl: 3 }, { kind: 'AdminElevated', seconds: 15 }, 0)
    expect(c).toMatchObject({ cpl: 0, adminSecondsLeft: 15 })
  })

  it('first enroll in provisioning starts the 15 s session (like sysEnroll)', () => {
    const c = applyEvent({ ...initialData, cpl: 0 }, { kind: 'Enrolled', id: 1 }, 0)
    expect(c.adminSecondsLeft).toBe(15)
  })

  it('Register employee: the typed name is saved for the ID the firmware enrolled', () => {
    const s = { ...initialData, cpl: 0 as const, pendingEnrollName: 'Asha', pendingCommand: { key: 'e', sentAt: 0 } }
    const c = applyEvent(s, { kind: 'Enrolled', id: 4 }, 5)
    expect(c.nicknames).toEqual({ 4: 'Asha' })
    expect(c.pendingEnrollName).toBeNull()
    expect(c.toast?.text).toBe('Registered Asha as ID 4')
  })

  it('Register employee: a #GP (ring 3) forgets the name instead of saving it', () => {
    const s = { ...initialData, cpl: 3 as const, pendingEnrollName: 'Asha' }
    const c = applyEvent(s, { kind: 'GpFault', selector: 0x10, cpl: 3 }, 5)
    expect(c.pendingEnrollName).toBeNull()
    expect(c.nicknames).toBeUndefined()
  })

  it('a pending command turns the next interesting event into a toast', () => {
    const s = { ...initialData, pendingCommand: { key: 'c', sentAt: 0 } }
    const c = applyEvent(s, { kind: 'GpFault', selector: 0x10, cpl: 3 }, 5)
    expect(c.toast?.text).toBe('Not allowed yet: the admin (the person in charge) must scan first')
    expect(c.pendingCommand).toBeNull()
  })
})
