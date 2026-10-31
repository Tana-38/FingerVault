// "Try a scan": press and hold the fingerprint to simulate a scan.
// The LCD shows the firmware's own text (from accessGranted() /
// accessDenied()); the line under it explains the result in everyday words.
// Everything here is local to this widget (it doesn't touch the store).
import { useState } from 'react'
import ScanPad, { type ScanState } from './ScanPad'

const NAMES: Record<number, string> = { 2: 'EMP02', 3: 'EMP03', 4: 'EMP04', 5: 'EMP05' }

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
  const [state, setState] = useState<ScanState>('idle')
  const [inside, setInside] = useState<number[]>([]) // IDs currently inside
  const [result, setResult] = useState<Result>({ lcd1: 'PM R3 INSIDE:00', lcd2: 'Place finger...', explain: '', headline: '' })

  function finishScan() {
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
      <ScanPad state={state} onStart={() => setState('scanning')} onCancel={() => setState('idle')} onDone={finishScan} />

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
