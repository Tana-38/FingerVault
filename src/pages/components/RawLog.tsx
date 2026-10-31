// Debug panel: the last 500 raw serial lines, auto-scrolling, with a Pause.
import { useEffect, useRef, useState } from 'react'
import { useStore, type RawLine } from '../../data/store'

export default function RawLog() {
  const rawLines = useStore((s) => s.rawLines)
  const [paused, setPaused] = useState(false)
  const [frozen, setFrozen] = useState<RawLine[]>([]) // what we show while paused
  const boxRef = useRef<HTMLDivElement>(null)

  const shown = paused ? frozen : rawLines

  // Scroll to the newest line whenever lines arrive (unless paused).
  useEffect(() => {
    if (!paused && boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [shown, paused])

  function togglePause() {
    if (!paused) setFrozen(rawLines)
    setPaused(!paused)
  }

  return (
    <div className="card">
      <div className="row">
        <h3>Messages from the Arduino</h3>
        <button onClick={togglePause}>{paused ? 'Resume' : 'Pause'}</button>
        <span className="muted">{rawLines.length} lines (last 500 kept)</span>
      </div>
      <div className="raw-log" ref={boxRef}>
        {shown.map((l) => (
          <div key={l.seq}>{l.text || ' '}</div>
        ))}
      </div>
    </div>
  )
}
