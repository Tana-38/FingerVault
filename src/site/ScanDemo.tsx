// "Try a scan": press and hold the fingerprint to simulate a scan.
// The LCD shows the firmware's own text (from accessGranted() /
// accessDenied()), using the same made-up people as the People page; the line
// under it explains the result in everyday words.
// Everything here is local to this widget (it doesn't touch the store).
import { useState } from 'react'
import ScanPad, { type ScanState } from './ScanPad'

const NAMES: Record<number, string> = { 2: 'Asha', 3: 'Rahul', 4: 'Neha', 5: 'Arjun' }

interface Result {
  lcd1: string
  lcd2: string
  explain: string  // what happened, in plain words
  headline: string // the big bold message, e.g. "Welcome in, Asha!"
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
        explain: "We haven't met this finger yet, so the door stays shut and nothing is written down. The person in charge can add someone new in a few seconds.",
        headline: "Hmm, we don't know you yet",
      })
      return
    }
    const id = 2 + Math.floor(Math.random() * 4) // ID 2..5
    const conf = 60 + Math.floor(Math.random() * 120) // realistic confidence
    const name = NAMES[id]
    const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    const goingIn = !inside.includes(id)
    const next = goingIn ? [...inside, id] : inside.filter((x) => x !== id)
    setInside(next)
    setState('granted')
    setResult({
      lcd1: `${name.toUpperCase()} ${goingIn ? 'IN ' : 'OUT'} OK`,
      lcd2: `C:${pad(conf, 3)} Q+=${pad(next.length, 2)}`,
      explain: (goingIn
        ? `${name}'s arrival is noted at ${time}. `
        : `${name} heads home at ${time}, and the day is saved. `)
        + (next.length === 0 ? 'The place is empty now.' : `${next.length} ${next.length === 1 ? 'person is' : 'people are'} inside right now.`),
      headline: goingIn ? `Welcome in, ${name}!` : `See you soon, ${name}!`,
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
        <div className="lcd-key">The scanner's own little screen. C is how sure it is that it's you, Q+ is how many people are inside.</div>
        {/* key: each new result re-mounts the banner so it pops in again */}
        <div key={result.explain + state} className={`scan-status ${state}`}>
          {state === 'idle' && 'Press and hold the fingerprint'}
          {state === 'scanning' && 'Reading your print... keep holding'}
          {state === 'granted' && (
            <>
              <span className="scan-big">✓ Come on in</span>
              <span>{result.headline}</span>
            </>
          )}
          {state === 'denied' && (
            <>
              <span className="scan-big">✕ Door stays shut</span>
              <span>{result.headline}</span>
            </>
          )}
        </div>
        {result.explain && <div className="scan-explain">{result.explain}</div>}
      </div>
    </div>
  )
}
