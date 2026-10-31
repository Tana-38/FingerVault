// DevReplaySource: a fake Uno for developing with no hardware attached.
// (Harshu's src/mock/MockSource.ts is the real demo replay. This one is only
// for testing my screens and commands.)
//
// 1. On connect it plays src/fixtures/sample-session.txt line by line,
//    exactly as if the Uno had just reset.
// 2. After that it answers commands with the same text the firmware would
//    print, using a very small model of the firmware's state.

import type { ConnectionStatus, DataSource } from '../types/DataSource'
import fixture from '../fixtures/sample-session.txt?raw'

const LINE_DELAY_MS = 120 // time between replayed lines
const ADMIN_SESSION_MS = 15000

export class DevReplaySource implements DataSource {
  readonly name: string = 'Practice mode'

  private lineCb: (line: string) => void = () => {}
  private statusCb: (s: ConnectionStatus, msg?: string) => void = () => {}
  private timers: number[] = []
  protected lineDelayMs = LINE_DELAY_MS
  protected replaying = false
  private queued = '' // keys sent during the replay, run when it ends

  // Tiny firmware model. Starts as the fixture ends: EMP01..03 enrolled,
  // nobody inside, Q=0, task at ring 3.
  protected enrolled = new Set([1, 2, 3])
  protected inside = new Set<number>()
  private cpl = 3
  private polling = true
  private adminTimer: number | null = null

  onLine(cb: (line: string) => void) { this.lineCb = cb }
  onStatus(cb: (s: ConnectionStatus, msg?: string) => void) { this.statusCb = cb }

  async connect() {
    this.statusCb('connecting')
    this.later(300, () => {
      this.statusCb('connected')
      this.replayFixture()
    })
  }

  async disconnect() {
    for (const t of this.timers) clearTimeout(t)
    this.timers = []
    if (this.adminTimer !== null) clearTimeout(this.adminTimer)
    this.statusCb('disconnected')
  }

  async send(text: string) {
    // Like the real Uno: while busy, keys wait in the receive buffer.
    if (this.replaying) {
      this.queued += text
      return
    }
    for (const ch of text) this.handleKey(ch)
  }

  // ---------------------------------------------------------------------

  /** The lines played on connect. BackupDemoSource replaces these. */
  protected startupLines(): string[] {
    return fixture.split('\n').map((l) => l.replace(/\r$/, ''))
  }

  /** Name printed in the V86 dump. BackupDemoSource replaces this. */
  protected firmwareName(id: number): string {
    return `EMP${String(id).padStart(2, '0')}`
  }

  private replayFixture() {
    this.replaying = true
    const lines = this.startupLines()
    lines.forEach((line, i) => this.later(i * this.lineDelayMs, () => this.lineCb(line)))
    this.later(lines.length * this.lineDelayMs, () => {
      this.replaying = false
      const keys = this.queued
      this.queued = ''
      for (const ch of keys) this.handleKey(ch)
    })
  }

  /** Run fn after ms, and remember the timer so disconnect() can cancel it. */
  private later(ms: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, ms))
  }

  /** Print several lines a little apart, like the real serial port. */
  protected print(...lines: string[]) {
    lines.forEach((line, i) => this.later(20 + i * 15, () => this.lineCb(line)))
  }

  private gpFault() {
    this.print('[EXC] #GP err=0x10 CPL=3 -> privileged op blocked, instruction skipped')
  }

  private handleKey(ch: string) {
    if (ch >= '1' && ch <= '9') return this.match(Number(ch))
    switch (ch) {
      case 'c':
        if (this.cpl !== 0) return this.gpFault()
        this.inside.clear()
        return this.print('[SYS] counter cleared')
      case 'e': {
        if (this.cpl !== 0) return this.gpFault()
        let id = 1
        while (this.enrolled.has(id)) id++
        this.enrolled.add(id)
        // Like sysEnroll(): the first enroll in setup starts the 15 s session.
        if (this.adminTimer === null) this.startAdminTimer()
        return this.print(`[SYS] enrolled template ID ${id}`)
      }
      case 'x':
        if (this.cpl !== 0) return this.gpFault()
        this.enrolled.clear()
        this.inside.clear()
        // Like sysWipe(): no timer, stay in ring 0 = back to setup.
        if (this.adminTimer !== null) clearTimeout(this.adminTimer)
        this.adminTimer = null
        return this.print('[SYS] sensor DB + DS wiped')
      case 'p':
        this.polling = !this.polling
        return this.print(this.polling ? '[CFG] FP polling mode' : '[CFG] FP touch IRQ mode (INT0)')
      case 'd':
        return this.v86Dump()
      // 'v' only changes the LCD view and 'l' is not in the firmware yet,
      // so the real Uno prints nothing for them. Neither do we.
    }
  }

  /** Same output as accessGranted() for a simulated finger. */
  protected match(id: number, conf = 99) {
    this.enrolled.add(id) // firmware creates the record if it was missing
    const goingIn = !this.inside.has(id)
    if (goingIn) this.inside.add(id)
    else this.inside.delete(id)

    const lines = [`[INT 0Ah] MATCH id=${id} conf=${conf} -> ${goingIn ? 'IN' : 'OUT'}`]
    if (id === 1) {
      lines.push('[PM] admin: trap frame CS/DS patched -> IRET to ring 0')
      this.cpl = 0
      this.startAdminTimer() // every admin scan restarts the 15 s
    }
    lines.push(`[DLD] counter Q=${this.inside.size}`)
    this.print(...lines)
  }

  /** (Re)start the 15 s ring-0 session; when it ends, drop to ring 3 like opTimer(). */
  private startAdminTimer() {
    if (this.adminTimer !== null) clearTimeout(this.adminTimer)
    this.adminTimer = window.setTimeout(() => {
      this.adminTimer = null
      this.cpl = 3
      this.print('[PM] admin session over -> CPL=3')
    }, ADMIN_SESSION_MS)
  }

  /** A shortened V86 dump in the firmware's format. */
  private v86Dump() {
    const pad = (n: number, w: number) => String(n).padStart(w, '0')
    const rows = [...this.enrolled].sort((a, b) => a - b).map((id) => {
      const name = this.firmwareName(id).padEnd(8, ' ')
      const admin = id === 1 ? ' [ADMIN]' : ''
      return `${pad(id, 2)} ${name} ${this.inside.has(id) ? 'Y' : 'N'} 0001    00000${admin}`
    })
    const q = this.inside.size
    const bin = q.toString(2).padStart(5, '0')
    const gray = (q ^ (q >> 1)).toString(2).padStart(5, '0')
    this.print(
      '',
      '===== V86 TASK: LEGACY LOG DUMP via COM1 (0x3F8) =====',
      'Real-mode addressing inside PM: CS=0008 DS=0010 ES=0028 (phys = seg*16 + off)',
      'ID NAME     IN ENTRIES LAST(s)',
      ...rows,
      '--- EVENT LOG (ES segment, oldest first) ---',
      `OCCUPANCY BIN=${bin} GRAY=${gray}`,
      'PIPELINE cycles=600000 instr=800000 paired=200000',
      'IRQs=0 faults=0 V86 I/O traps=500',
      '===== END V86 TASK =====',
    )
  }
}
