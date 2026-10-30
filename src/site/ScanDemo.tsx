// "Try a scan": press and hold the fingerprint to simulate a scan.
// The LCD shows the firmware's own text (from accessGranted() /
// accessDenied()); the line under it explains the result in everyday words.
// Everything here is local to this widget (it doesn't touch the store).
import { useRef, useState } from 'react'

const HOLD_MS = 1100 // how long you must hold for a scan
const NAMES: Record<number, string> = { 2: 'EMP02', 3: 'EMP03', 4: 'EMP04', 5: 'EMP05' }

type State = 'idle' | 'scanning' | 'granted' | 'denied'

interface Result {
  lcd1: string
  lcd2: string
  explain: string  // what happened, in plain words
  headline: string // the big bold message, e.g. "EMP02 is IN"
}

/** Format like the firmware's LCD line 2: "C:087 Q+=03" */
function pad(n: number, w: number) {
  return String(n).padStart(w, '0')
}

export default function ScanDemo() {
  const [state, setState] = useState<State>('idle')
  const [inside, setInside] = useState<number[]>([]) // IDs currently inside
  const [result, setResult] = useState<Result>({ lcd1: 'PM R3 INSIDE:00', lcd2: 'Place finger...', explain: '', headline: '' })
  const timer = useRef<number | null>(null)

  function startHold() {
    if (state === 'scanning') return
    setState('scanning')
    timer.current = window.setTimeout(finishScan, HOLD_MS)
  }

  function cancelHold() {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    if (state === 'scanning') setState('idle')
  }

  function finishScan() {
    timer.current = null
    // About 1 scan in 6 doesn't match, like a badly placed finger.
    if (Math.random() < 1 / 6) {
      setState('denied')
      setResult({
        lcd1: 'ACCESS DENIED',
        lcd2: 'No match in DB',
        explain: "This fingerprint isn't registered, so nothing is recorded and the door stays closed.",
        headline: 'Fingerprint not recognised',
      })
      return
    }
    const id = 2 + Math.floor(Math.random() * 4) // ID 2..5
    const conf = 60 + Math.floor(Math.random() * 120) // realistic confidence
    const goingIn = !inside.includes(id)
    const next = goingIn ? [...inside, id] : inside.filter((x) => x !== id)
    setInside(next)
    setState('granted')
    setResult({
      lcd1: `${NAMES[id]} ${goingIn ? 'IN ' : 'OUT'} OK`,
      lcd2: `C:${pad(conf, 3)} Q+=${pad(next.length, 2)}`,
      explain: goingIn
        ? `Employee ${id} was recognised (match score ${conf}) and marked as arriving. ${next.length} ${next.length === 1 ? 'person is' : 'people are'} now inside.`
        : `Employee ${id} was recognised (match score ${conf}) and marked as leaving. ${next.length} ${next.length === 1 ? 'person is' : 'people are'} now inside.`,
      headline: `${NAMES[id]} is ${goingIn ? 'IN' : 'OUT'}`,
    })
  }

  return (
    <div className="scan-demo">
      <button
        className={`scan-pad ${state}`}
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

      <div className="scan-side">
        <div className="lcd">
          <div>{result.lcd1.padEnd(16, ' ').slice(0, 16)}</div>
          <div>{result.lcd2.padEnd(16, ' ').slice(0, 16)}</div>
        </div>
        <div className="lcd-key">C = match confidence · Q+ = people inside after this scan</div>
        {/* key: each new result re-mounts the banner so it pops in again */}
        <div key={result.explain + state} className={`scan-status ${state}`}>
          {state === 'idle' && 'Press and hold the fingerprint'}
          {state === 'scanning' && 'Scanning... keep holding'}
          {state === 'granted' && (
            <>
              <span className="scan-big">✓ ACCESS GRANTED</span>
              <span>{result.headline}</span>
            </>
          )}
          {state === 'denied' && (
            <>
              <span className="scan-big">✕ ACCESS DENIED</span>
              <span>{result.headline}</span>
            </>
          )}
        </div>
        {result.explain && <div className="scan-explain">{result.explain}</div>}
      </div>
    </div>
  )
}
