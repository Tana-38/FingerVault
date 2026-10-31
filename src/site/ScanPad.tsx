// The fingerprint button: press and hold it to simulate a scan.
// Used by "Try a scan" on the Home page and by the backup demo scanner.
import { useRef } from 'react'

const HOLD_MS = 1100 // how long you must hold for a scan

export type ScanState = 'idle' | 'scanning' | 'granted' | 'denied'

interface Props {
  state: ScanState
  disabled?: boolean
  onStart: () => void
  onCancel: () => void // released too early
  onDone: () => void   // held long enough
}

export default function ScanPad({ state, disabled, onStart, onCancel, onDone }: Props) {
  const timer = useRef<number | null>(null)

  function startHold() {
    if (state === 'scanning') return
    onStart()
    timer.current = window.setTimeout(() => {
      timer.current = null
      onDone()
    }, HOLD_MS)
  }

  function cancelHold() {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    if (state === 'scanning') onCancel()
  }

  return (
    <button
      className={`scan-pad ${state}`}
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      aria-label="Press and hold to scan a finger"
    >
      <svg viewBox="0 0 100 120" aria-hidden="true">
        <g fill="none" strokeWidth="3" strokeLinecap="round">
          <path d="M20 60c0-18 13-32 30-32s30 14 30 32" />
          <path d="M28 66c0-14 10-26 22-26s22 12 22 26v6" />
          <path d="M36 72c0-10 6-18 14-18s14 8 14 18v10" />
          <path d="M44 78c0-5 3-9 6-9s6 4 6 9v14" />
          <path d="M12 50c5-20 20-34 38-34s33 14 38 34" />
          <path d="M28 90c4 8 9 14 14 18" />
          <path d="M72 86c-2 10-6 18-10 24" />
        </g>
      </svg>
      <span className="scan-line" />
    </button>
  )
}
