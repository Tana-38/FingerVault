// A look-alike of the Uno's 16x2 LCD, showing "view 0" (status) the same way
// the firmware's opLcd() builds it, using live values from the store.
import { useStore } from '../data/store'

/** Pad or cut a string to exactly 16 characters, like lcdRow(). */
function row16(s: string): string {
  return s.slice(0, 16).padEnd(16, ' ')
}

export default function Lcd() {
  const mode = useStore((s) => s.mode)
  const cpl = useStore((s) => s.cpl)
  const q = useStore((s) => s.occupancy)
  const adminLeft = useStore((s) => s.adminSecondsLeft)
  const inputMode = useStore((s) => s.inputMode)

  let line1: string
  let line2: string
  if (mode === null) {
    // nothing connected yet: show the BIOS splash
    line1 = 'REAL MODE POST'
    line2 = 'ArchBio BIOS 1.0'
  } else {
    line1 = `${mode} R${cpl ?? 0} INSIDE:${String(q).padStart(2, '0')}`
    if (cpl === 0 && adminLeft > 0) line2 = `ADMIN RING0 ${String(adminLeft).padStart(2, ' ')}s`
    else if (cpl === 0) line2 = 'SETUP: ENROLL #1'
    else line2 = inputMode === 'irq' ? 'Touch = INT0 IRQ' : 'Place finger...'
  }

  return (
    <div className="lcd" aria-label="LCD display">
      <div>{row16(line1)}</div>
      <div>{row16(line2)}</div>
    </div>
  )
}
