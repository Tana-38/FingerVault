// Features: try a scan, flick through what FingerVault does, and follow one
// touch from finger to screen.
import Slider, { type Slide } from './Slider'
import Reveal from './Reveal'
import ScanDemo from './ScanDemo'

interface Props {
  onStartDemo: () => void
}

const SLIDES: Slide[] = [
  { tone: 'pink', title: 'One touch in, one touch out' },
  { tone: 'green', title: 'It always knows who is inside' },
  { tone: 'wine', title: 'Nobody can sneak a change past it' },
  { tone: 'olive', title: 'The person in charge gets fifteen seconds of trust' },
  { tone: 'pink', title: 'Old programs still feel at home' },
  { tone: 'green', title: 'Every day lands neatly in a spreadsheet' },
]

const STEPS = [
  'You rest your finger on the sensor.',
  'The scanner wakes up and pays attention.',
  'It finds you among everyone it knows, and counts you in.',
  'It sends a quick note to the computer.',
  'This website shows it the moment it happens.',
]

export default function Features({ onStartDemo }: Props) {
  return (
    <>
      <section className="page-hero band-hero">
        <div className="wrap">
          <div className="kicker">Features</div>
          <h1 data-lines>Small touches, kinder mornings</h1>
          <p className="lead">
            FingerVault does one simple thing really well: it notices you walked in. Have a go yourself, then see what
            else it quietly takes care of.
          </p>
        </div>
      </section>

      {/* ---------------- try a scan ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap">
            <h2 data-lines>Try a scan</h2>
            <p className="intro">
              Press and hold the fingerprint, just like you would at the door. Most of the time it knows you; now and
              then it meets a stranger.
            </p>
            <ScanDemo />
          </div>
        </Reveal>
      </section>

      {/* ---------------- what it does ---------------- */}
      <section className="section band-green">
        <div className="wrap">
          <Reveal>
            <h2 data-lines>What it takes care of</h2>
            <p className="intro">Use the arrows, or click the slides and press ← and →.</p>
            <Slider slides={SLIDES} label="What FingerVault does" />
          </Reveal>
        </div>
      </section>

      {/* ---------------- one touch ---------------- */}
      <section className="section">
        <Reveal>
          <div className="wrap">
            <h2 data-lines>One touch, five little steps</h2>
            <p className="intro">All of this happens in less time than it takes to say “good morning”.</p>
            <ol className="timeline">
              {STEPS.map((s) => <li key={s}>{s}</li>)}
            </ol>
            <div className="cta">
              <h2 data-lines>Want to see the real thing?</h2>
              <button className="big" onClick={onStartDemo}>See how it works</button>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  )
}
