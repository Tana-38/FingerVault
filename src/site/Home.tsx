// Homepage, top to bottom: the door intro (it lands as the logo), a blue hero
// with moving fingerprint lines and the local clock, the walking street, a
// word marquee, why we made it (a grid of feature cards), the board's little
// screen as a scroll story, a 3D wall of numbers, the research paper, the
// tools, and doors into the rest of the site. Each section fills the screen.
// Animations are data attributes read by motion.ts; the text lives in the
// arrays below, so wording can change without touching the layout.
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import DoorScene from './DoorScene'
import FingerprintField from './FingerprintField'
import Bento from './Bento'
import BoardStory from './BoardStory'
import Street from './Street'
import Marquee from './Marquee'
import Mosaic, { type Tile } from './Mosaic'
import Tools from './Tools'
import { reduced } from './motion'
import type { Page } from '../App'

interface Props {
  onStartDemo: () => void // opens "See it work" with the demo running
  go: (page: Page) => void
}

const WORDS = ['One touch', 'No sign-in sheets', 'Nobody signs in for a friend', 'Records you can check', 'Backed by research']

const TILES: Tile[] = [
  { big: '768 B', small: 'of memory on the Uno', tone: 'ink' },
  { big: '1', small: 'touch to come in', tone: 'pink' },
  { big: '16', small: 'people it remembers' },
  { big: '0.01', small: 'linkability across keys', tone: 'leaf' },
  { big: '59.5%', small: 'fewer fields shown to HR' },
  { big: '15 min', small: 'life of an emergency grant', tone: 'lime' },
  { big: '33', small: 'fields in one employee record' },
  { big: '1.32M', small: 'log entries checked per second', tone: 'ink' },
  { big: '400 B', small: 'per protected fingerprint code', tone: 'pink' },
  { big: '25', small: 'sources in the survey' },
  { big: '0.02', small: 'score margin, zero wrong matches', tone: 'leaf' },
  { big: '1978', small: 'the computer the Uno plays' },
]

const EXPLORE: { page: Page; label: string }[] = [
  { page: 'features', label: 'Try a scan' },
  { page: 'people', label: 'See the people' },
  { page: 'research', label: 'Read the research' },
]

/** The round lime badge in the hero: the time in Pune, ticking. */
function Clock() {
  const fmt = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  const [now, setNow] = useState(fmt)
  useEffect(() => {
    const t = setInterval(() => setNow(fmt()), 10_000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="clock" data-parallax="-0.4">
      <span>Pune time</span>
      <b>{now}</b>
    </div>
  )
}

export default function Home({ onStartDemo, go }: Props) {
  const title = useRef<HTMLHeadingElement>(null)

  // The big title's letters rise one by one when the hero first shows.
  useEffect(() => {
    const el = title.current
    if (!el || reduced()) return
    const ctx = gsap.context(() => {
      gsap.from(el.querySelectorAll('.ch'), {
        yPercent: 120, rotateX: -80, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.05,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      })
    })
    return () => ctx.revert() // puts the letters back, so a second run starts clean
  }, [])

  return (
    <>
      <DoorScene />

      {/* ---------------- hero ---------------- */}
      <section className="hero-blue" data-live>
        <FingerprintField />
        <Clock />
        <div className="hero-blue-copy">
          <p className="hero-kicker" data-rise>Touch the pad. Walk in.</p>
          <h1 ref={title} className="hero-title" aria-label="FingerVault">
            <span className="hero-word" aria-hidden="true">
              {'Finger'.split('').map((c, i) => <span key={i} className="ch">{c}</span>)}
            </span>
            <em className="ch" aria-hidden="true">vault</em>
          </h1>
          <p className="hero-sub" data-rise="0.2">
            A fingerprint scanner that remembers everyone. No sign-in sheets, no lost ID cards, and nobody
            signing in for a friend.
          </p>
          <button className="pill big" data-rise="0.35" onClick={onStartDemo}>See it work</button>
        </div>
      </section>

      <Street />
      <Marquee words={WORDS} />

      {/* ---------------- why it's needed ---------------- */}
      <section className="section fit why-band" data-live>
        <div className="wrap">
          <div className="why-head">
            <div>
              <div className="tag" data-rise>Why we made it</div>
              <h2 data-lines>Because mornings are <em>busy</em> enough</h2>
            </div>
            <p className="intro" data-rise="0.1">
              Sign-in sheets get filled in by friends, ID cards get lost, and somebody always ends up counting heads by
              hand. We wanted one touch to settle all of it.
            </p>
          </div>
          <Bento />
        </div>
      </section>

      <BoardStory onStartDemo={onStartDemo} />

      <Mosaic tiles={TILES} title="Small board, careful numbers" />

      {/* ---------------- the research ---------------- */}
      <section className="section fit paper-band">
        <div className="wrap paper-teaser">
          <div className="paper-cover" data-tilt>
            <span className="paper-venue">IEEE conference format · 6 pages</span>
            <b>FingerVault</b>
            <span>Purpose-Scoped and Tamper-Evident Employee Records Keyed by Revocable On-Device Fingerprint Templates</span>
            <i>Dhoka · Thorat · Utekar · Thakur · Diwate</i>
          </div>
          <div>
            <div className="tag" data-rise>The research</div>
            <h2 data-lines>We wrote the <em>paper</em> too</h2>
            <p className="intro" data-rise="0.1">
              The paper asks what a fingerprint terminal should be allowed to show. Your print is matched on the
              device and stored as a code that can be cancelled. HR sees only the fields its task needs, and every
              read and write goes into a log that shows any edit.
            </p>
            <div className="paper-actions" data-rise="0.2">
              <button className="pill big" onClick={() => go('research')}>Read the research</button>
              <a className="pill-link" href="/paper/FingerVault-IEEE.pdf" target="_blank" rel="noreferrer">Open the PDF</a>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- tools ---------------- */}
      <section className="section fit">
        <div className="wrap">
          <div className="tag" data-rise>Tools</div>
          <h2 data-lines>What it is <em>built</em> with</h2>
          <p className="intro" data-rise="0.1">From the chips on the breadboard to the code that drew this page.</p>
          <Tools />
        </div>
      </section>

      <Marquee words={['Gate', 'Board', 'Register', 'Office', 'Paper']} tone="ink" />

      {/* ---------------- where next ---------------- */}
      <section className="section fit offers">
        <div className="wrap offers-inner">
          <h2 data-lines>Where to <em>next</em></h2>
          <div className="offer-pills" data-stagger>
            {EXPLORE.map((e) => (
              <button key={e.page} className="pill big" onClick={() => go(e.page)}>{e.label}</button>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
