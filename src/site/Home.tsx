// Homepage: a short introduction to the project. Facts come from the
// blueprint (docs/ArchBio_EMS_Blueprint.pdf). The text lives in the arrays
// below, so wording can be changed without touching the layout.
import Lcd from './Lcd'
import Slider, { type Slide } from './Slider'
import SerialTicker from './SerialTicker'
import Reveal from './Reveal'
import Duotone from './Duotone'
import ScanDemo from './ScanDemo'
import CounterPlayground from './CounterPlayground'
import CountUp from './CountUp'
import Tilt from './Tilt'

interface Props {
  onStartDemo: () => void // opens "See how it works" with the demo running
}

const SLIDES: Slide[] = [
  { tone: 'pink', title: 'Scan in, scan out', text: 'One touch marks you IN. The next marks you OUT.', code: '[INT 0Ah] MATCH id=2 conf=87 -> IN' },
  { tone: 'green', title: 'A counter you can read in binary', text: 'Occupancy shown in binary, Gray code and BCD.', code: 'Q=27   BIN 11011   GRAY 10110   BCD 0010 0111' },
  { tone: 'wine', title: 'Ring 3 cannot cheat', text: 'Admin actions without permission raise a real #GP fault.', code: '[EXC] #GP err=0x10 CPL=3' },
  { tone: 'olive', title: 'An admin finger opens ring 0', text: 'Fifteen seconds of kernel privilege, then back to ring 3.', code: '[PM] admin: trap frame CS/DS patched -> IRET to ring 0' },
  { tone: 'pink', title: 'Old code, new CPU', text: 'A Virtual-8086 task dumps the logs, trapping every port write.', code: '===== V86 TASK: LEGACY LOG DUMP =====' },
  { tone: 'green', title: 'Straight to Excel', text: 'Every event is logged and exports to CSV in one click.' },
]

// Key numbers, all from the blueprint / firmware.
const STATS = [
  { to: 768, decimals: 0, suffix: ' B', label: 'emulated RAM' },
  { to: 3, decimals: 0, suffix: '', label: 'CPU modes' },
  { to: 1.33, decimals: 2, suffix: '', label: 'IPC, U/V pipeline' },
  { to: 16, decimals: 0, suffix: '', label: 'employee slots' },
]

// Why FingerVault is needed: the problem with manual attendance, and the fix.
const WHY = [
  { problem: 'Proxy attendance', fix: 'A fingerprint cannot be lent to a friend, so nobody signs in for someone else.' },
  { problem: 'Slow paper registers', fix: 'One touch records IN or OUT, with the exact time, in under a second.' },
  { problem: 'Nobody knows who is inside', fix: 'A live headcount is always on screen, which matters in an emergency.' },
  { problem: 'Records that can be edited', fix: 'Admin actions are locked behind ring 0, and every event is logged.' },
]

const DLD = ['74HC138 decoder', '74HC153 multiplexer', 'Gray code', 'BCD (double-dabble)', '5-bit up/down counter']
const CPU = ['Real mode', 'Protected mode', 'Virtual-8086', 'Rings 0 and 3', 'GDT and segments', 'Interrupts', 'U/V dual pipeline']

const STEPS = [
  'Finger touches the sensor: INT0 fires.',
  'The CPU jumps through vector 0Ah.',
  'The fingerprint is matched and the counter ticks.',
  'The Uno sends a line over USB.',
  'FingerVault updates instantly.',
]

const TEAM = [
  { initial: 'V', name: 'Viral', role: 'Hardware and firmware' },
  { initial: 'H', name: 'Harshu', role: 'App shell and architecture screens' },
  { initial: 'T', name: 'Tanaya', role: 'Live link and operations screens' },
  { initial: 'S', name: 'Shreenath', role: 'Team member' }, // TODO: Shreenath's role
]

export default function Home({ onStartDemo }: Props) {
  return (
    <>
      {/* ---------------- hero ---------------- */}
      <section className="hero band-hero">
        <div className="wrap">
          <div>
            <h1>
              FingerVault
            </h1>
            <p className="lead">
              Fingerprint attendance on an Arduino Uno that <em>thinks it's an 8086</em>.
            </p>
            <div className="actions">
              <button className="big" onClick={onStartDemo}>See how it works</button>
              <button className="big secondary" onClick={() => document.getElementById('inside')?.scrollIntoView()}>
                What's inside
              </button>
            </div>
          </div>
          <Tilt className="hero-visual">
            <Lcd />
            <SerialTicker />
          </Tilt>
        </div>
      </section>

      {/* ---------------- key numbers ---------------- */}
      <div className="wrap">
        <div className="stats">
          {STATS.map((s) => (
            <div key={s.label} className="stat">
              <div className="stat-value">
                <CountUp to={s.to} decimals={s.decimals} suffix={s.suffix} />
              </div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ---------------- why it's needed ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap why">
            <div className="why-art">
              <div className="why-blob" />
              <Duotone src="/images/fingerprint-puzzle.png" alt="A fingerprint shaped like a puzzle piece" className="why-image" />
            </div>
            <div>
              <h2>Why FingerVault?</h2>
              <ul className="why-list">
                {WHY.map((w) => (
                  <li key={w.problem}>
                    <b>{w.problem}</b>
                    <span>{w.fix}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------------- try a scan ---------------- */}
      <section className="section band-green">
        <Reveal>
          <div className="wrap">
            <h2>Try a scan</h2>
            <ScanDemo />
          </div>
        </Reveal>
      </section>

      {/* ---------------- slider ---------------- */}
      <section className="section">
        <div className="wrap">
          <Reveal>
            <Slider slides={SLIDES} />
          </Reveal>
        </div>
      </section>

      {/* ---------------- what's inside ---------------- */}
      <section className="section band-pink" id="inside">
        <Reveal>
        <div className="wrap">
          <h2>What's inside</h2>
          <div className="two-col">
            <div className="card">
              <h3>Digital logic</h3>
              <div className="chips">
                {DLD.map((c) => <span key={c} className="chip">{c}</span>)}
              </div>
            </div>
            <div className="card">
              <h3>8086 / Pentium</h3>
              <div className="chips">
                {CPU.map((c) => <span key={c} className="chip">{c}</span>)}
              </div>
            </div>
          </div>
        </div>
        </Reveal>
      </section>

      {/* ---------------- counter playground ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap">
            <h2>Play with the counter</h2>
            <p className="intro">The real 5-bit up/down counter logic. Watch which bits flip on each clock.</p>
            <CounterPlayground />
          </div>
        </Reveal>
      </section>

      {/* ---------------- one scan ---------------- */}
      <section className="section band-pink">
        <Reveal>
        <div className="wrap">
          <h2>One scan, five steps</h2>
          <ol className="timeline">
            {STEPS.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
        </Reveal>
      </section>

      {/* ---------------- team ---------------- */}
      <section className="section band-green">
        <Reveal>
        <div className="wrap">
          <h2>Who built it</h2>
          <div className="team-layout">
            <Duotone
              src="/images/team-meeting.png"
              alt="Illustration of a team planning around a table"
              light="var(--cream)"
              className="team-image"
            />
            <div className="team-grid">
              {TEAM.map((m) => (
                <div key={m.name} className="card member">
                  <div className="avatar">{m.initial}</div>
                  <h3>{m.name}</h3>
                  <div className="muted">{m.role}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="cta">
            <h2>Watch it run</h2>
            <button className="big" onClick={onStartDemo}>See how it works</button>
          </div>
        </div>
        </Reveal>
      </section>
    </>
  )
}
