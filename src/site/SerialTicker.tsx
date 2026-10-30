// A small terminal that "types" firmware lines one by one, like the Uno's
// serial output scrolling by. The lines come from the same fixture the demo
// uses, so they are the firmware's own messages. Loops forever.
import { useEffect, useState } from 'react'
import fixture from '../fixtures/sample-session.txt?raw'

const LINE_MS = 1300 // a new line every 1.3 s
const VISIBLE = 5 // how many lines the box shows

// Only the tagged lines ([RM], [PM], [INT 0Ah], ...) look good here.
const LINES = fixture
  .split('\n')
  .map((l) => l.replace(/\r$/, ''))
  .filter((l) => l.startsWith('['))

export default function SerialTicker() {
  const [count, setCount] = useState(VISIBLE) // how many lines have "arrived"

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return // stay still
    const timer = window.setInterval(() => setCount((n) => n + 1), LINE_MS)
    return () => clearInterval(timer)
  }, [])

  // The last VISIBLE lines, wrapping around to the start of the list.
  const shown: string[] = []
  for (let i = count - VISIBLE; i < count; i++) shown.push(LINES[i % LINES.length])

  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-bar">
        <span /> <span /> <span /> <b>serial · 115200 baud</b>
      </div>
      {shown.map((line, i) => (
        <div key={count - VISIBLE + i} className={i === VISIBLE - 1 ? 'ticker-line newest' : 'ticker-line'}>
          {line}
        </div>
      ))}
    </div>
  )
}
