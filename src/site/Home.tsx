// Homepage: the door intro, a warm hello, why FingerVault exists, and doors
// into the rest of the site. The longer stories live on their own pages:
// Features (Features.tsx), People (People.tsx) and Behind it (Story.tsx).
// The text lives in the arrays below, so wording can change without touching
// the layout.
import Lcd from './Lcd'
import SerialTicker from './SerialTicker'
import Reveal from './Reveal'
import Duotone from './Duotone'
import CountUp from './CountUp'
import DoorScene from './DoorScene'
import { BACKUP_MODE } from '../data/BackupDemoSource'
import type { Page } from '../App'

interface Props {
  onStartDemo: () => void // opens "See how it works" with the demo running
  go: (page: Page) => void
}

// A few numbers worth smiling at. Backup demo only.
const STATS = [
  { to: 768, decimals: 0, suffix: ' bytes', label: 'of memory, about one text message' },
  { to: 1, decimals: 0, suffix: ' touch', label: 'to come in or go home' },
  { to: 15, decimals: 0, suffix: ' s', label: 'of trust for the person in charge' },
  { to: 16, decimals: 0, suffix: '', label: 'people it can remember' },
]

// Why FingerVault: the everyday annoyances it fixes.
const WHY = [
  { problem: 'No more signing in for a friend', fix: "A fingerprint can't be lent out. Whoever scans in is the person who's actually here." },
  { problem: 'No more queues at the register', fix: 'One touch and you are in, with the time written down for you. It takes less than a second.' },
  { problem: 'Always know who is in the building', fix: 'The count of people inside is always right, which matters most on the day you hope never comes.' },
  { problem: 'Records nobody can quietly change', fix: 'Only the person in charge can change anything, and only right after scanning their own finger.' },
]

const EXPLORE: { page: Page; tone: string; kicker: string; title: string; text: string; cta: string }[] = [
  { page: 'features', tone: 'pink', kicker: 'Features', title: 'Try it with your own finger', text: 'Press the pad, watch the door open, and flick through what FingerVault can do.', cta: 'See the features' },
  { page: 'people', tone: 'green', kicker: 'People', title: 'Who came in, and when', text: 'A friendly dashboard of everyone: their days, their mornings, their streaks.', cta: 'Meet the people' },
  { page: 'story', tone: 'olive', kicker: 'Behind it', title: 'How it was made', text: 'A tiny board pretending to be a classic computer, and the four of us who built it.', cta: 'Read the story' },
]

export default function Home({ onStartDemo, go }: Props) {
  return (
    <>
      {/* ---------------- scroll intro: the fingerprint door (plays once) ---------------- */}
      <DoorScene />

      {/* ---------------- hero ---------------- */}
      <section className="hero band-hero">
        <div className="wrap">
          <div>
            <h1>FingerVault</h1>
            <p className="lead">
              Walk in, touch the sensor, and you're in. No sign-in sheets, no lost ID cards, no one signing in for a
              friend. Just a quiet little scanner that <em>remembers everyone</em>.
            </p>
            <div className="actions">
              <button className="big" onClick={onStartDemo}>See how it works</button>
              <button className="big secondary" onClick={() => go('features')}>Try a scan</button>
            </div>
          </div>
          <div className="hero-visual">
            <Lcd />
            <SerialTicker />
          </div>
        </div>
      </section>

      {/* ---------------- a few numbers ---------------- */}
      {BACKUP_MODE && (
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
      )}

      {/* ---------------- why it's needed ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap why">
            <div className="why-art">
              <div className="why-blob" />
              <Duotone src="/images/fingerprint-puzzle.png" alt="A fingerprint shaped like a puzzle piece" className="why-image" />
            </div>
            <div>
              <div className="kicker">Why we made it</div>
              <h2>Because mornings are busy enough</h2>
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

      {/* ---------------- where to next ---------------- */}
      <section className="section band-green">
        <Reveal>
          <div className="wrap">
            <h2 className="center">Where would you like to go next?</h2>
            <div className="explore">
              {EXPLORE.map((e) => (
                <button key={e.page} className={`explore-card ${e.tone}`} onClick={() => go(e.page)}>
                  <span className="kicker">{e.kicker}</span>
                  <span className="explore-title">{e.title}</span>
                  <span className="explore-text">{e.text}</span>
                  <span className="explore-cta">{e.cta} <span aria-hidden="true">→</span></span>
                </button>
              ))}
            </div>
          </div>
        </Reveal>
      </section>
    </>
  )
}
