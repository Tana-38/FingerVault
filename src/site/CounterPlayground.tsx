// Counter playground: clock the 5-bit synchronous up/down counter yourself.
// Uses the T flip-flop model in src/arch/counter.ts, so the T inputs, the
// next state and the ENABLE gating are exactly the firmware's logic.
import { useState } from 'react'
import { COUNTER_BITS, COUNTER_MAX, bcdDigits, bin2gray, counterClock, enableBlocked, toBCD16 } from '../arch/counter'

/** Number -> bits, most significant first. */
function bits(v: number, n: number): number[] {
  const out: number[] = []
  for (let i = n - 1; i >= 0; i--) out.push((v >> i) & 1)
  return out
}

/** One row of bit boxes; boxes that changed since the last clock glow. */
function BitRow({ label, now, before }: { label: string; now: number[]; before: number[] }) {
  return (
    <div className="bits">
      <span className="bits-label">{label}</span>
      {now.map((b, i) => (
        // key includes the value, so a changed bit re-mounts and plays its flip animation
        <span key={`${i}-${b}`} className={`bit ${b ? 'on' : ''} ${b !== before[i] ? 'changed' : ''}`}>
          {b}
        </span>
      ))}
    </div>
  )
}

function codes(q: number) {
  const [, , tens, ones] = bcdDigits(toBCD16(q))
  return { bin: bits(q, COUNTER_BITS), gray: bits(bin2gray(q), COUNTER_BITS), tens: bits(tens, 4), ones: bits(ones, 4) }
}

export default function CounterPlayground() {
  const [q, setQ] = useState(6)
  const [prevQ, setPrevQ] = useState(6)
  const [note, setNote] = useState('Click UP or DOWN to send one clock edge.')

  function clock(up: boolean) {
    // ENABLE gating: the real counter refuses to wrap past 31 or below 0.
    if (enableBlocked(q, up)) {
      setNote(up ? `Q is ${COUNTER_MAX}: ENABLE blocks UP, no wrap to 0.` : 'Q is 0: ENABLE blocks DOWN, no wrap to 31.')
      return
    }
    const r = counterClock(q, up)
    // T inputs as text, T4..T0 (leftmost = T4)
    const t = [...r.t].reverse().map((x) => (x ? 1 : 0)).join('')
    setPrevQ(q)
    setQ(r.next)
    setNote(`${up ? 'UP' : 'DOWN'} clock: T4..T0 = ${t}, so those flip-flops toggle. Q ${q} -> ${r.next}.`)
  }

  const now = codes(q)
  const before = codes(prevQ)

  return (
    <div className="playground card">
      <div className="playground-top">
        <button className="secondary" onClick={() => clock(false)} aria-label="Count down">▼ DOWN</button>
        <div key={q} className="big-number pop">{q}</div>
        <button onClick={() => clock(true)} aria-label="Count up">▲ UP</button>
      </div>
      <BitRow label="BIN" now={now.bin} before={before.bin} />
      <BitRow label="GRAY" now={now.gray} before={before.gray} />
      <BitRow label="BCD tens" now={now.tens} before={before.tens} />
      <BitRow label="BCD ones" now={now.ones} before={before.ones} />
      <div className="muted playground-note">{note}</div>
    </div>
  )
}
