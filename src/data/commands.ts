// commands.ts: the ONLY way the UI sends anything to the firmware.
//
// Rules:
//  - Only whitelisted single characters can be sent (e v d c x p l 1-9).
//  - Nothing is sent until PROTECTED MODE has been seen. During the boot POST
//    the Uno can't run commands yet: it buffers up to 64 bytes and would run
//    them later, so a stray 'x' could fire long after the click.
//  - 'x' (wipe the fingerprint DB) needs the confirm word "WIPE".
//  - After sending, the next interesting firmware event becomes a toast
//    (see applyEvent in store.ts). If nothing comes back in time, we say so.

import { sendText } from './connection'
import { useStore } from './store'

export interface CommandInfo {
  label: string
  replyTimeoutMs: number // 0 = the firmware never prints anything for it
  hint?: string
}

export const COMMANDS: Record<string, CommandInfo> = {
  e: { label: 'Enroll', replyTimeoutMs: 30000, hint: 'Ring 0 only. Waits up to ~25 s for a finger on the sensor.' },
  v: { label: 'Next LCD view', replyTimeoutMs: 0 },
  d: { label: 'V86 dump', replyTimeoutMs: 3000 },
  c: { label: 'Clear occupancy', replyTimeoutMs: 3000, hint: 'Ring 0 only.' },
  x: { label: 'Wipe sensor DB', replyTimeoutMs: 5000, hint: 'Ring 0 only. Deletes every fingerprint.' },
  p: { label: 'Toggle IRQ / polling', replyTimeoutMs: 3000 },
  l: { label: 'Refresh employees', replyTimeoutMs: 1500 },
}
for (let id = 1; id <= 9; id++) {
  COMMANDS[String(id)] = { label: `Simulate finger ID ${id}`, replyTimeoutMs: 3000 }
}

export const WIPE_CONFIRM_WORD = 'WIPE'

/** True only for the whitelisted single characters. */
export function isAllowedCommand(key: string): boolean {
  return key.length === 1 && key in COMMANDS
}

/** Why commands can't be sent right now, or null if they can. */
export function commandsBlockedReason(): string | null {
  const s = useStore.getState()
  if (s.connection !== 'connected') return 'Not connected.'
  if (!s.protectedSeen) return 'Waiting for the boot POST to reach PROTECTED MODE.'
  if (s.v86Active) return 'V86 dump in progress.'
  return null
}

/**
 * Send one command. For 'x' pass the word the user typed in the confirm
 * dialog; anything other than "WIPE" is refused.
 */
export async function sendCommand(key: string, confirmWord?: string): Promise<void> {
  const store = useStore.getState()

  if (!isAllowedCommand(key)) {
    store.showToast(`"${key}" is not an allowed command.`, 'error')
    return
  }
  if (key === 'x' && confirmWord !== WIPE_CONFIRM_WORD) {
    store.showToast(`Wipe cancelled: type ${WIPE_CONFIRM_WORD} to confirm.`, 'warn')
    return
  }
  const blocked = commandsBlockedReason()
  if (blocked) {
    store.showToast(blocked, 'warn')
    return
  }

  const info = COMMANDS[key]
  try {
    if (info.replyTimeoutMs > 0) store.setPendingCommand(key)
    await sendText(key)
  } catch (e) {
    store.setPendingCommand(null)
    store.showToast('Send failed: ' + (e instanceof Error ? e.message : String(e)), 'error')
    return
  }

  if (info.replyTimeoutMs === 0) {
    store.showToast(`Sent "${key}": ${info.label} (the firmware prints nothing for this key).`, 'info')
    return
  }
  waitForReply(key, info.replyTimeoutMs)
}

/** If the pending command is still unanswered after `ms`, react to that. */
function waitForReply(key: string, ms: number) {
  const sentAt = useStore.getState().pendingCommand?.sentAt
  window.setTimeout(() => {
    const s = useStore.getState()
    if (s.pendingCommand?.key !== key || s.pendingCommand.sentAt !== sentAt) return // answered

    if (key === 'l') {
      // Today's firmware has no 'l' key (no [EMP] lines), so fall back to
      // the V86 dump, which also lists the employees.
      s.setPendingCommand(null)
      void sendCommand('d')
      return
    }
    s.setPendingCommand(null)
    s.showToast(`No serial reply to "${key}". Check the LCD (e.g. "ENROLL FAILED").`, 'warn')
  }, ms)
}
