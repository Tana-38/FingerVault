// Short human-readable text for an event, used by toasts and the event feed.
// Returns null for events that aren't worth telling the user about.
import type { AppEvent } from '../types/events'

export type Tone = 'ok' | 'info' | 'warn' | 'error'

// The backup demo keeps the firmware's terms; the original website says it plainly.
const PLAIN_WORDS = import.meta.env.MODE !== 'backup'

/** Everyday wording for the replies people see after using the Control tab. */
function plainText(ev: AppEvent): string | null {
  switch (ev.kind) {
    case 'AccessGranted':
      return ev.dir === 'IN' ? 'Welcome! Marked as IN.' : 'Goodbye! Marked as OUT.'
    case 'AccessDenied':
      return 'Fingerprint not recognised'
    case 'BootStarted':
      return 'The Arduino is restarting'
    case 'AdminElevated':
      return `Admin is here: changes are open for ${ev.seconds} seconds`
    case 'AdminExpired':
      return 'Changes are closed again'
    case 'GpFault':
      return 'Not allowed yet: the admin (the person in charge) must scan first'
    case 'Enrolled':
      return 'Person added'
    case 'CounterCleared':
      return 'People inside is back to 0'
    case 'DbWiped':
      return 'Everyone has been removed'
    case 'V86Started':
      return 'Getting the newest numbers...'
    default:
      return null
  }
}

export function describeEvent(ev: AppEvent): { text: string; tone: Tone } | null {
  const said = firmwareText(ev)
  const plain = PLAIN_WORDS ? plainText(ev) : null
  return said && plain ? { ...said, text: plain } : said
}

function firmwareText(ev: AppEvent): { text: string; tone: Tone } | null {
  switch (ev.kind) {
    case 'AccessGranted':
      return { text: `ID ${ev.id} -> ${ev.dir} (confidence ${ev.conf})`, tone: 'ok' }
    case 'AccessDenied':
      return { text: 'NO MATCH -> access denied', tone: 'error' }
    case 'AdminElevated':
      return { text: `Admin: IRET to ring 0 for ${ev.seconds} s`, tone: 'ok' }
    case 'AdminExpired':
      return { text: 'Admin session over -> ring 3', tone: 'info' }
    case 'GpFault':
      return { text: `#GP: selector 0x${hex(ev.selector)} blocked from ring ${ev.cpl}`, tone: 'error' }
    case 'SsFault':
      return { text: '#SS stack-segment fault', tone: 'error' }
    case 'TripleFault':
      return { text: 'TRIPLE FAULT -> CPU reset', tone: 'error' }
    case 'Enrolled':
      return { text: `Enrolled template ID ${ev.id}`, tone: 'ok' }
    case 'CounterCleared':
      return { text: 'Occupancy counter cleared (Q=0)', tone: 'ok' }
    case 'DbWiped':
      return { text: 'Sensor DB + DS wiped', tone: 'warn' }
    case 'InputMode':
      return { text: ev.mode === 'poll' ? 'Fingerprint: polling mode' : 'Fingerprint: touch IRQ (INT0)', tone: 'info' }
    case 'V86Started':
      return { text: 'Log dump started (Virtual-8086 mode)', tone: 'info' }
    case 'EmployeeLine':
      return { text: 'Employee list received', tone: 'info' }
    case 'BootStarted':
      return { text: 'Uno reset: boot POST running', tone: 'warn' }
    default:
      return null
  }
}

/** 16 -> "10" */
export function hex(n: number): string {
  return n.toString(16).toUpperCase().padStart(2, '0')
}
