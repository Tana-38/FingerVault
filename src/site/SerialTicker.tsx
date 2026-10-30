// A small "live activity" box that adds one line at a time, like the Uno's
// serial output scrolling by, but in everyday words. The lines come from the
// same fixture the demo uses, translated by the parser + humanize().
import { useEffect, useState } from 'react'
import fixture from '../fixtures/sample-session.txt?raw'
import { LineParser } from '../data/parser'
import { humanize } from './humanize'

const LINE_MS = 1300 // a new line every 1.3 s
const VISIBLE = 5 // how many lines the box shows

// Translate every fixture line once, keeping only the ones with a sentence.
const LINES: string[] = (() => {
  const parser = new LineParser()
  const out: string[] = []
  for (const raw of fixture.split('\n')) {
    const ev = parser.feed(raw)
    const text = ev ? humanize(ev) : null
    if (text) out.push(text)
  }
  return out
})()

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
        <span /> <span /> <span /> <b>Live activity</b>
      </div>
      {shown.map((line, i) => (
        <div key={count - VISIBLE + i} className={i === VISIBLE - 1 ? 'ticker-line newest' : 'ticker-line'}>
          {line}
        </div>
      ))}
    </div>
  )
}
