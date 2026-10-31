// BackupDemoSource: the presentation fallback for when the hardware is down.
// It only runs in the backup version (npm run dev:backup). Plain `npm run dev`
// never starts it, so the Web Serial path is untouched.
//
// Like DevReplaySource it prints the firmware's own text, so the parser, store
// and screens work exactly as they do with the real Uno. The differences:
//   - 10 hardcoded employees instead of EMP01..03
//   - a short boot with no recorded history, so occupancy starts at 0
//   - a scanner: send('scan:2') is employee 2's finger, send('scan:none') is
//     a finger that is not registered
//   - send('enroll') adds an employee from any ring. The name comes from the
//     store's pending name and is kept as a nickname, so it survives a reload

import { DevReplaySource } from './DevReplaySource'
import { useStore } from './store'

/** True only when started with `vite --mode backup`. */
export const BACKUP_MODE = import.meta.env.MODE === 'backup'

// One word each: [EMP] and V86 lines split on spaces. ID 1 is the admin, as in
// the firmware.
export const BACKUP_EMPLOYEES: Record<number, string> = {
  1: 'Priya', 2: 'Asha', 3: 'Rahul', 4: 'Neha', 5: 'Arjun',
  6: 'Kavya', 7: 'Rohan', 8: 'Sneha', 9: 'Vikram', 10: 'Meera',
}

const IDS = Object.keys(BACKUP_EMPLOYEES).map(Number)
/** IDs above this were enrolled during the demo. */
export const LAST_SAMPLE_ID = IDS.length
const LAST_BOOT_LINE = 'keys:' // the fixture's boot ends with the key help line

export class BackupDemoSource extends DevReplaySource {
  override readonly name = 'Backup demo'
  protected override enrolled = new Set(IDS)
  protected override lineDelayMs = 40

  protected override startupLines(): string[] {
    const lines = super.startupLines()
    const end = lines.findIndex((l) => l.startsWith(LAST_BOOT_LINE))
    const boot = lines.slice(0, end + 1).map((l) =>
      l.replace('templates=3', `templates=${IDS.length}`).replace('employees=3', `employees=${IDS.length}`),
    )
    // Employees enrolled before a reload are still known by their nicknames.
    const nicknames = useStore.getState().nicknames
    for (const id of Object.keys(nicknames).map(Number)) {
      if (id > LAST_SAMPLE_ID) this.enrolled.add(id)
    }
    const people = [...this.enrolled].map(
      (id) => `[EMP] id=${id} name=${this.firmwareName(id)} in=0 entries=0 last=0 admin=${id === 1 ? 1 : 0}`,
    )
    return [...boot, ...people]
  }

  protected override firmwareName(id: number): string {
    return BACKUP_EMPLOYEES[id] ?? super.firmwareName(id)
  }

  override async send(text: string) {
    if (text === 'enroll') {
      if (!this.replaying) this.enrollNext()
      return
    }
    if (!text.startsWith('scan:')) return super.send(text)
    if (this.replaying) return
    const target = text.slice('scan:'.length)
    if (target === 'none') return this.print('[INT 0Ah] NO MATCH -> DENY')
    this.match(Number(target), 60 + Math.floor(Math.random() * 120)) // realistic confidence
  }

  private enrollNext() {
    let id = LAST_SAMPLE_ID + 1
    while (this.enrolled.has(id)) id++
    this.enrolled.add(id)
    this.print(`[SYS] enrolled template ID ${id}`)
  }
}
