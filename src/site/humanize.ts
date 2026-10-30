// Turns a firmware event into an everyday sentence for the homepage.
// (The parser already understands every firmware line; this only picks
// friendly words. Returns null for events visitors don't need to see.)
import type { AppEvent } from '../types/events'

const POST_TEXT: Record<number, string> = {
  1: 'Checked the status lights',
  2: 'Read the board ID',
  3: 'Tested the memory',
  4: 'Set up the interrupt table',
  5: 'Set up memory protection',
  6: 'Loaded the main program',
}

export function humanize(ev: AppEvent): string | null {
  switch (ev.kind) {
    case 'BootStarted':
      return 'Device switched on, running start-up checks'
    case 'PostStep':
      if (ev.step === 8) return `Found ${ev.detail.replace('employees=', '')} registered employees`
      if (ev.step === 3 && !ev.ok) return 'Memory test failed'
      return POST_TEXT[ev.step] ?? null
    case 'SensorInfo':
      return ev.online ? `Fingerprint sensor ready (${ev.templates} fingerprints stored)` : 'Fingerprint sensor not found'
    case 'InputMode':
      return ev.mode === 'irq' ? 'Waiting for a finger to touch the sensor' : 'Checking the sensor for a finger'
    case 'ModeChanged':
      return 'Start-up finished, ready to scan'
    case 'CplChanged':
      return ev.cpl === 3 ? 'Running normally (no admin access)' : 'No employees yet: setup mode'
    case 'AccessGranted':
      return `Employee ${ev.id} checked ${ev.dir} (match score ${ev.conf})`
    case 'AdminElevated':
      return `Admin recognised: admin access for ${ev.seconds} seconds`
    case 'AdminExpired':
      return 'Admin access ended'
    case 'AccessDenied':
      return 'Unknown fingerprint: access denied'
    case 'GpFault':
    case 'SsFault':
      return 'Blocked: that action needs admin access'
    case 'Enrolled':
      return `New employee registered as number ${ev.id}`
    case 'CounterCleared':
      return 'Headcount reset to zero'
    case 'DbWiped':
      return 'All fingerprints deleted'
    case 'CounterChanged':
      return `People inside: ${ev.q}`
    default:
      return null
  }
}
