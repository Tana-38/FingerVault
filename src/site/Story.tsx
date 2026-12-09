// Behind it: what FingerVault is made of, in plain words, and who built it.
import Reveal from './Reveal'
import Duotone from './Duotone'

interface Props {
  onStartDemo: () => void
}

// The proper names stay as small chips "for the curious"; the sentences say it plainly.
const PARTS = [
  {
    title: 'The wiring',
    text: 'A handful of classic logic chips do the counting and the choosing, the same building blocks you would find inside an old calculator.',
    chips: ['74HC138 decoder', '74HC153 multiplexer', 'Gray code', 'BCD (double-dabble)', '5-bit up/down counter'],
  },
  {
    title: 'The brain',
    text: "A tiny Arduino Uno pretends to be a famous computer from 1978, complete with its strict rules about who's allowed to do what.",
    chips: ['Real mode', 'Protected mode', 'Virtual-8086', 'Rings 0 and 3', 'GDT and segments', 'Interrupts', 'U/V dual pipeline'],
  },
]

const TEAM = [
  { initial: 'V', name: 'Viral', role: 'Built the scanner and taught it to think' },
  { initial: 'H', name: 'Harshali', role: 'Shaped the app and drew how it all fits together' },
  { initial: 'T', name: 'Tanaya', role: 'Connected the scanner to this website and built the everyday screens' },
  { initial: 'S', name: 'Shreenath', role: 'Research and Documentation with a vast knowledge of Literature review' }, // TODO: Shreenath's role
]

export default function Story({ onStartDemo }: Props) {
  return (
    <>
      <section className="page-hero band-hero">
        <div className="wrap">
          <div className="kicker">Behind it</div>
          <h1 data-lines>A little board with big ideas</h1>
          <p className="lead">
            Inside FingerVault is a board smaller than your palm, doing a surprisingly good impression of a classic
            computer. Here's what it's made of, and the people who put it together.
          </p>
        </div>
      </section>

      {/* ---------------- what's inside ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap">
            <h2 data-lines>What's inside</h2>
            <div className="two-col">
              {PARTS.map((p) => (
                <div key={p.title} className="card part">
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                  <div className="for-curious">For the curious</div>
                  <div className="chips">
                    {p.chips.map((c) => <span key={c} className="chip">{c}</span>)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------------- team ---------------- */}
      <section className="section band-green">
        <Reveal>
          <div className="wrap">
            <h2 data-lines>The people behind it</h2>
            <p className="intro">Four teammates, one tiny board and one very patient fingerprint sensor.</p>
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
              <h2 data-lines>Watch it run</h2>
              <button className="big" onClick={onStartDemo}>See how it works</button>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  )
}
