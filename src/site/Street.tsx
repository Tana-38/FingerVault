// The walking street: our man from the door intro strolls along a line-drawn
// street that slides past behind him, and the label above names the stop he
// is passing. Modelled on the street marquee on pleurat.com, with our stops.
// The street is drawn once and repeated, so the loop has no seam.
import { useEffect, useState } from 'react'
import markup from './door-scene.html?raw'
import { reduced } from './motion'

// The man's four walk frames, borrowed from the door scene drawing.
const FRAMES = [...(markup.match(/<svg class="ds-man"[\s\S]*?<\/svg>/)?.[0] ?? '').matchAll(/ d="([^"]+)"/g)].map((m) => m[1])

const STOPS = [
  { name: 'The gate', role: 'One touch and the door opens' },
  { name: 'The board', role: 'An Arduino Uno playing a 1978 computer' },
  { name: 'The register', role: 'Your time, written down for you' },
  { name: 'The office', role: 'Who is in, at a glance' },
  { name: 'The paper', role: 'The research behind it' },
]
const LOOP_S = 40 // one full street, in seconds (matches .street-track in theme.css)

/** One stretch of street, 1600 wide. Drawn in thin ink lines. */
function Stretch() {
  const tree = (x: number, r = 22) => (
    <g key={`t${x}`}>
      <line x1={x} y1={150} x2={x} y2={150 - r * 2.2} />
      <circle cx={x} cy={150 - r * 2.6} r={r} className="fill-leaf" />
    </g>
  )
  const lamp = (x: number) => (
    <g key={`l${x}`}>
      <line x1={x} y1={150} x2={x} y2={70} />
      <path d={`M${x},70 q14,0 14,10`} />
      <circle cx={x + 14} cy={84} r={4} className="fill-lime" />
    </g>
  )
  const windows = (x: number, y: number, cols: number, rows: number) =>
    Array.from({ length: cols * rows }, (_, i) => (
      <rect key={`w${x}${i}`} x={x + (i % cols) * 16} y={y + Math.floor(i / cols) * 18} width={9} height={11} />
    ))
  return (
    <g className="street-ink">
      <line x1={0} y1={150} x2={1600} y2={150} />
      {/* 1 the gate: the fingerprint door in an arch */}
      <rect x={60} y={50} width={150} height={100} />
      <path d="M95,150 V95 a40,40 0 0 1 80,0 V150" className="fill-cream" />
      <path d="M115,150 V100 a20,20 0 0 1 40,0 V140 M135,150 V104" className="hib" />
      <circle cx={166} cy={118} r={3} className="fill-ink" />
      {tree(250)} {lamp(300)}
      {/* 2 the board: a little factory with chip pins on the roof */}
      <rect x={350} y={80} width={170} height={70} />
      {Array.from({ length: 8 }, (_, i) => <line key={i} x1={362 + i * 20} y1={80} x2={362 + i * 20} y2={68} />)}
      <rect x={400} y={96} width={70} height={36} className="fill-leaf" />
      <text x={435} y={119} textAnchor="middle" className="street-label">8086</text>
      {tree(560, 18)} {tree(600, 26)}
      {/* 3 the register: a long building with a clock */}
      <rect x={650} y={60} width={220} height={90} />
      <path d="M640,60 L760,24 L880,60" />
      <circle cx={760} cy={44} r={11} className="fill-cream" />
      <path d="M760,44 v-7 M760,44 h5" />
      {windows(672, 78, 11, 3)}
      {lamp(910)}
      {/* 4 the office: two towers */}
      <rect x={950} y={30} width={80} height={120} />
      {windows(960, 42, 4, 5)}
      <rect x={1040} y={60} width={90} height={90} />
      {windows(1050, 72, 5, 3)}
      {tree(1170, 20)}
      {/* 5 the paper: a library with columns */}
      <rect x={1220} y={70} width={180} height={80} />
      <path d="M1210,70 L1310,36 L1410,70Z" className="fill-cream" />
      {Array.from({ length: 6 }, (_, i) => <line key={i} x1={1240 + i * 28} y1={78} x2={1240 + i * 28} y2={150} />)}
      {tree(1460, 24)} {lamp(1520)}
      {/* benches and shrubs */}
      <path d="M1560,150 v-14 h30 v14 M1556,136 h38" />
      <path d="M20,150 q8,-16 16,0 q8,-16 16,0" className="fill-leaf" />
    </g>
  )
}

export default function Street() {
  const [stop, setStop] = useState(0)

  useEffect(() => {
    if (reduced()) return
    const next = setInterval(() => setStop((s) => (s + 1) % STOPS.length), (LOOP_S / STOPS.length) * 1000)
    return () => clearInterval(next)
  }, [])

  const s = STOPS[stop]
  return (
    <section className="street" data-live aria-label="A walk past the parts of FingerVault">
      <div className="street-head">
        <span key={stop} className="street-now">
          <i>0{stop + 1}</i> <b>{s.name}</b> <span>{s.role}</span>
        </span>
        <span className="street-next">Next stop</span>
      </div>
      <div className="street-view">
        <div className="street-track">
          <svg viewBox="0 0 1600 160" preserveAspectRatio="xMinYMax meet"><Stretch /></svg>
          <svg viewBox="0 0 1600 160" preserveAspectRatio="xMinYMax meet"><Stretch /></svg>
        </div>
        <svg className="street-man" viewBox="0 0 440 1000" aria-hidden="true">
          {/* all four walk frames; CSS shows one at a time (.street-man in theme.css) */}
          {FRAMES.map((d, i) => <path key={i} d={d} />)}
        </svg>
      </div>
    </section>
  )
}
