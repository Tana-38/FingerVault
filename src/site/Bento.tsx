// "Why we made it" as a grid of six feature cards, each with a small moving
// picture: your print lit up in a grid of others, the touch fanning out to
// the sensor, board and register, a ring orbiting the door, the firmware
// that guards the records, the tools riding a belt, and a dot racing round
// a track. Laid out after the UI Able feature block, redrawn in our theme
// with plain CSS (this project has no Tailwind or shadcn).
import { TOOLS } from './tools-data'
import LogoMark from './LogoMark'

const FP_ICON =
  'M12 3a8 8 0 0 0-8 8v6h2v-6a6 6 0 0 1 12 0v6h2v-6a8 8 0 0 0-8-8Zm0 4a4 4 0 0 0-4 4v8h2v-8a2 2 0 0 1 4 0v5h2v-5a4 4 0 0 0-4-4Zm-1 4h2v10h-2z'

/** Card 1: a grid of fingerprints, one of them lit. */
function PrintGrid() {
  const cols = 5, rows = 3, mine = 7
  return (
    <div className="bx-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
      {Array.from({ length: cols * rows }, (_, i) => (
        <div key={i} className={i === mine ? 'bx-cell mine' : 'bx-cell'}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={FP_ICON} /></svg>
        </div>
      ))}
    </div>
  )
}

/** Card 2: the touch fans out from the door to three stops, with pulses running down. */
function Hub() {
  const nodes = [
    { x: 110, label: 'Sensor', d: 'M300,92 C300,130 110,110 110,170' },
    { x: 300, label: 'Board', d: 'M300,92 L300,170' },
    { x: 490, label: 'Register', d: 'M300,92 C300,130 490,110 490,170' },
  ]
  return (
    <div className="bx-hub">
      <svg viewBox="0 0 600 260" aria-hidden="true">
        {nodes.map((n) => (
          <g key={n.label}>
            <path d={n.d} className="bx-wire" />
            <circle r="5" className="bx-pulse">
              <animateMotion dur="2.4s" repeatCount="indefinite" path={n.d} begin={`${n.x / 400}s`} />
            </circle>
          </g>
        ))}
      </svg>
      <div className="bx-hub-top"><LogoMark height={34} /> <b>FingerVault</b></div>
      {nodes.map((n) => (
        <div key={n.label} className="bx-node" style={{ left: `${(n.x / 600) * 100}%` }}>
          <span>{n.label}</span>
        </div>
      ))}
    </div>
  )
}

/** Card 3: a tilted ring orbiting the door logo. */
function Orbit() {
  const ring = 'M40,70 A140,46 0 1 1 320,70 A140,46 0 1 1 40,70'
  return (
    <div className="bx-orbit">
      <svg viewBox="0 0 360 140" aria-hidden="true">
        <path d={ring} className="bx-ring" transform="rotate(-10 180 70)" />
        <g transform="rotate(-10 180 70)">
          <circle r="6" className="bx-pulse">
            <animateMotion dur="5s" repeatCount="indefinite" path={ring} />
          </circle>
        </g>
        <path d="M300,40 l3,-9 3,9 9,3 -9,3 -3,9 -3,-9 -9,-3z" className="bx-spark" />
        <path d="M60,108 l2,-7 2,7 7,2 -7,2 -2,7 -2,-7 -7,-2z" className="bx-spark" />
      </svg>
      <div className="bx-orbit-mark"><LogoMark height={86} /></div>
    </div>
  )
}

/** Card 4: the firmware that keeps records locked (from ArchBio_EMS.ino). */
function Code() {
  return (
    <div className="bx-code">
      <div className="bx-code-bar">
        <span className="dots"><i /><i /><i /></span>
        <span>ArchBio_EMS.ino</span>
        <span>Uno + C++</span>
      </div>
      <pre>
        <div><span className="c">// only ring 0 may touch the records</span></div>
        <div><span className="t">bool</span> <span className="f">requireRing0</span>() {'{'}</div>
        <div>{'  '}<span className="k">if</span> (cpu.cpl == <span className="n">0</span>) <span className="k">return</span> <span className="n">true</span>;</div>
        <div>{'  '}<span className="f">loadSeg</span>(SR_DS, SEL_KDATA); <span className="c">// #GP</span></div>
        <div>{'  '}<span className="k">return</span> <span className="n">false</span>;</div>
        <div>{'}'}</div>
      </pre>
    </div>
  )
}

/** Card 5: our tools riding a curved belt. */
const BELT = 'M-40 172C20 172 55 112 185.5 112C316 112 351 172 411 172'
const RIDERS = TOOLS.filter((t) => ['Arduino Uno', 'C++', 'React', 'TypeScript', 'GSAP', 'Python'].includes(t.name))
function Belt() {
  const dur = 18
  return (
    <svg className="bx-belt" viewBox="0 0 371 258" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {RIDERS.map((t, i) => (
        <g key={t.name}>
          <animateMotion dur={`${dur}s`} begin={`${(-i * dur) / RIDERS.length}s`} repeatCount="indefinite" rotate="auto" path={BELT} />
          <rect x="-28" y="-28" width="56" height="56" rx="15" style={{ fill: t.color }} />
          <svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24"><path d={t.path} fill="#fff" /></svg>
        </g>
      ))}
    </svg>
  )
}

/** Card 6: a door racing round a loopy dashed track. */
function Track() {
  const track = 'M-20,150 C60,150 80,40 170,40 C260,40 250,170 180,170 C110,170 120,90 220,80 C300,72 330,140 400,120'
  return (
    <svg className="bx-track" viewBox="0 0 380 220" aria-hidden="true">
      <path d={track} />
      <g>
        <animateMotion dur="3.2s" repeatCount="indefinite" path={track} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.2 1" />
        <circle r="20" className="bx-runner" />
        <text y="6" textAnchor="middle">0.8s</text>
      </g>
    </svg>
  )
}

export default function Bento() {
  return (
    <div className="bento">
      <div className="bento-row top">
        <article className="bx" data-tilt>
          <h3>Nobody signs in <em>for</em> a friend</h3>
          <PrintGrid />
          <p>A fingerprint can't be lent out. Whoever scans in is the person who is here.</p>
        </article>
        <article className="bx" data-tilt>
          <Hub />
          <h3>One touch, and the time is <em>written</em> down</h3>
        </article>
        <article className="bx" data-tilt>
          <Orbit />
          <h3>Your print stays on the <em>board</em></h3>
        </article>
      </div>
      <div className="bento-row">
        <article className="bx" data-tilt>
          <h3>Nobody can <em>quietly</em> change a record</h3>
          <Code />
        </article>
        <article className="bx" data-tilt>
          <h3 className="sr-only">Built with Arduino, C++, React, TypeScript, GSAP and Python</h3>
          <Belt />
          <p className="bx-foot">Built with tools we trust</p>
        </article>
        <article className="bx" data-tilt>
          <h3>No queue at the <em>register</em></h3>
          <Track />
          <p>One touch takes less than a second.</p>
        </article>
      </div>
    </div>
  )
}
