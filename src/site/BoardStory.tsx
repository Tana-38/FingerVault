// "What the little screen says": the section pins and, as you scroll, the
// board on the right walks through six real moments. The LCD shows the exact
// 16x2 text the firmware prints (ArchBio_EMS.ino) and the serial lines come
// from the recorded session (fixtures/sample-session.txt). The pad lights
// green for a match and red for a stranger.
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { reduced } from './motion'

type Moment = {
  title: string
  script: string // the word set in the script font
  text: string
  lcd: [string, string]
  log: string[]
  pad?: 'grant' | 'deny' | 'scan'
}

const MOMENTS: Moment[] = [
  {
    title: 'It wakes up and', script: 'says hello',
    text: 'The Uno starts up and says hello on its little screen.',
    lcd: ['STARTING UP', 'ArchBio EMS 1.0'],
    log: ['==== ArchBio-EMS : RESET ===='],
  },
  {
    title: 'It checks its own', script: 'chips',
    text: 'The decoder, the multiplexer, all 768 bytes of memory and the fingerprint sensor get tested before anyone walks in.',
    lcd: ['POST 3: RAM 768B', 'pass'],
    log: ['POST1 decoder walk done', 'POST3 RAM ok', 'sensor OK cap=162 secLvl=3 templates=3'],
  },
  {
    title: 'Then it waits for a', script: 'finger',
    text: 'It goes into watch mode, where it can read the register but not change it.',
    lcd: ['READY', 'Place finger'],
    log: ['mode: watch', 'waiting for a finger'],
    pad: 'scan',
  },
  {
    title: 'A touch, and you are', script: 'in',
    text: 'The sensor finds a match, marks the person IN (or OUT on the next tap), and the time is written down.',
    lcd: ['NEHA IN  OK', 'C:087 Q+=01'],
    log: ['MATCH id=2 conf=87 -> IN', 'counter Q=1'],
    pad: 'grant',
  },
  {
    title: 'A stranger stays', script: 'outside',
    text: 'No match in the database means no entry, three short beeps, and a line in the log.',
    lcd: ['ACCESS DENIED', 'No match in DB'],
    log: ['NO MATCH -> DENY'],
    pad: 'deny',
  },
  {
    title: 'Nobody edits what they', script: "shouldn't",
    text: 'If anything tries to change the records without permission, the board refuses and carries on.',
    lcd: ['NOT ALLOWED', 'Records locked'],
    log: ['write to records blocked, skipped'],
    pad: 'deny',
  },
]

const row16 = (s: string) => s.slice(0, 16).padEnd(16, ' ')

export default function BoardStory({ onStartDemo }: { onStartDemo: () => void }) {
  const section = useRef<HTMLElement>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (reduced() || !section.current) return
    const ctx = gsap.context(() => {
      gsap.timeline({
        scrollTrigger: {
          trigger: section.current, start: 'top top', end: `+=${MOMENTS.length * 70}%`, pin: true, scrub: 0.5,
          onUpdate: (st) => setStep(Math.min(MOMENTS.length - 1, Math.floor(st.progress * MOMENTS.length))),
        },
      })
        .fromTo('.bs-device', { rotateY: -18, rotateX: 8, scale: 0.92 }, { rotateY: 10, rotateX: -4, scale: 1, ease: 'none' })
        .fromTo('.bs-progress i', { scaleY: 0 }, { scaleY: 1, ease: 'none' }, 0)
    }, section)
    return () => ctx.revert()
  }, [])

  const m = MOMENTS[step]
  // Every log line up to this moment, newest last.
  const log = MOMENTS.slice(0, step + 1).flatMap((x) => x.log).slice(-7)

  return (
    <div>{/* React-owned wrapper around GSAP's pin spacer */}
    <section className="bstory fit" ref={section} data-live>
      <div className="wrap bs-grid">
        <div className="bs-copy">
          <div className="bs-progress" aria-hidden="true"><i /></div>
          <div className="tag">Live from the board</div>
          <p className="bs-count">{String(step + 1).padStart(2, '0')} / {String(MOMENTS.length).padStart(2, '0')}</p>
          <h2 key={step} className="bs-title">
            {m.title} <em>{m.script}</em>
          </h2>
          <p key={`t${step}`} className="bs-text">{m.text}</p>
          <button className="pill" onClick={onStartDemo}>Watch it live</button>
        </div>

        <div className="bs-stage">
          <div className="bs-device">
            <div className="bs-lcd" aria-label={`LCD: ${m.lcd.join(' / ')}`}>
              {m.lcd.map((line, r) => (
                <div key={r} className="bs-row">
                  {row16(line).split('').map((c, i) => (
                    <span key={`${step}-${r}-${i}`} style={{ animationDelay: `${(r * 16 + i) * 18}ms` }}>{c}</span>
                  ))}
                </div>
              ))}
            </div>
            <div className="bs-under">
              <div className={`bs-pad ${m.pad ?? ''}`} key={`p${step}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3a8 8 0 0 0-8 8v6h2v-6a6 6 0 0 1 12 0v6h2v-6a8 8 0 0 0-8-8Zm0 4a4 4 0 0 0-4 4v8h2v-8a2 2 0 0 1 4 0v5h2v-5a4 4 0 0 0-4-4Zm-1 4h2v10h-2z" />
                </svg>
              </div>
              <div className="bs-leds">
                <span className={m.pad === 'grant' ? 'on g' : ''} />
                <span className={m.pad === 'deny' ? 'on r' : ''} />
                <span className="on y" />
              </div>
            </div>
            <div className="bs-term">
              <div className="bs-term-bar"><span /><span /><span /> <b>COM3 · 115200</b></div>
              {log.map((l, i) => (
                <div key={`${l}-${i}`} className={i === log.length - 1 ? 'new' : ''}>{l}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
    </div>
  )
}
