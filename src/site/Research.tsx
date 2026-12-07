// Research: the IEEE-format paper behind FingerVault, in plain words. Its
// four research gaps, the path one fingerprint takes (a pinned sideways
// scroll where each card swings round in 3D), the main results, the threat
// model, what is still unmeasured, the tools, and how to cite it.
// Every number here comes from the paper (public/paper/FingerVault-IEEE.pdf).
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import Botanical from './Botanical'
import CountUp from './CountUp'
import Marquee from './Marquee'
import Tools from './Tools'
import { reduced } from './motion'

const PDF = '/paper/FingerVault-IEEE.pdf'

const AUTHORS = ['Viral Dhoka', 'Tanaya Thorat', 'Shreenath Utekar', 'Harshali Thakur', 'Rahul Diwate']

const GAPS = [
  { title: 'Finding you and finding your file are studied apart', text: 'Fast fingerprint search exists, and so do attendance systems. None of the 25 sources uses the scan as the key to a record that also holds payroll, credentials and a medical summary.' },
  { title: 'Small devices keep plain fingerprints', text: 'Cancellable templates are tested on desktops and servers, while cheap attendance units store the raw template. Nobody had measured the cost of a compact protected code at kiosk scale.' },
  { title: 'Purpose limits stay on paper', text: 'The law asks that data be used only for a stated purpose, yet biometric systems release data by role alone. Emergency access is usually a bypass with no expiry.' },
  { title: 'Attendance is never treated as evidence', text: 'No reviewed system lets a figure on a payslip be traced back to the scans behind it, with edits visible to someone who does not trust the database admin.' },
]

const PATH = [
  { n: '01', title: 'Touch and liveness', text: 'The ESP32 kiosk scores the capture. A weak read is retried, then sent to a PIN fallback that lands in an exception queue. A fake finger stops here.', math: 'L < λ  →  halt' },
  { n: '02', title: 'A code you can cancel', text: 'Four impressions become one descriptor, then a keyed Index-of-Max code of k bytes. A new key makes a new code, and old copies stop matching.', math: 'tⱼ = argmaxₗ ⟨wⱼ,ₗ , v⟩' },
  { n: '03', title: 'Search with a margin', text: 'The code is compared byte by byte with everyone enrolled. The best match is accepted only if it clears the threshold and beats the runner-up by a margin.', math: 's₁ ≥ T  and  s₁ − s₂ ≥ M' },
  { n: '04', title: 'Only a signed claim leaves', text: 'The kiosk sends who, which device, when, and a nonce, signed with the device key. The message has no field that could carry fingerprint data.', math: 'sign(e, d, τ, n)' },
  { n: '05', title: 'You see what your task needs', text: 'Your role and declared purpose pick the fields the database query reads. A responder gets medical fields only during a live incident, for 15 minutes.', math: 'F = P(r, p)  if guard holds' },
  { n: '06', title: 'Every read is chained', text: 'Each scan, read and write is hashed onto the one before it, and the head is exported daily to a store the admin cannot rewrite.', math: 'hᵢ = SHA256(xᵢ ‖ hᵢ₋₁)' },
]

const RESULTS = [
  { to: 2.0, decimals: 2, suffix: '%', label: 'error rate with a 400-byte code on clean captures (0.59% unprotected)' },
  { to: 0.01, decimals: 2, suffix: '', label: 'linkability across keys, where 0 means a stolen code is useless after a key change' },
  { to: 99.25, decimals: 2, suffix: '%', label: 'right person first, 100 enrolled, clean capture' },
  { to: 59.5, decimals: 1, suffix: '%', label: 'fewer fields reach HR once a purpose is declared' },
  { to: 1.32, decimals: 2, suffix: 'M', label: 'log entries verified per second on one core' },
  { to: 0, decimals: 0, suffix: '', label: 'wrong-person matches once the 0.02 margin is on' },
]

// Table IV: fields released out of 33, per role and purpose.
const FIELDS = [
  { who: 'HR, role only (no purpose)', n: 29 },
  { who: 'Employee, own record', n: 18 },
  { who: 'HR, hiring check', n: 13 },
  { who: 'HR, template upkeep', n: 13 },
  { who: 'HR, payroll', n: 12 },
  { who: 'Responder, live incident', n: 10 },
  { who: 'HR, access admin', n: 9 },
  { who: 'Security, access control', n: 9 },
]

const THREATS = [
  { who: 'A printed or moulded finger at the kiosk', stop: 'Liveness check before matching; fallbacks are logged' },
  { who: 'Someone copies the stored templates', stop: 'Only cancellable codes are kept; a key change voids the copies' },
  { who: 'HR or security reading more than the task needs', stop: 'Fields chosen by role and purpose; emergency grants tied to an incident' },
  { who: 'An admin editing records or log rows', stop: 'Hash chain with a daily anchor kept outside the database' },
  { who: 'Someone watching or replaying traffic', stop: 'Signed claim with a nonce over TLS 1.3, no template field' },
]

const BIBTEX = `@inproceedings{dhoka2026fingervault,
  title  = {FingerVault: Purpose-Scoped and Tamper-Evident Employee Records
            Keyed by Revocable On-Device Fingerprint Templates},
  author = {Dhoka, Viral and Thorat, Tanaya and Utekar, Shreenath
            and Thakur, Harshali and Diwate, Rahul},
  year   = {2026},
  note   = {Vishwakarma Institute of Technology, Pune}
}`

export default function Research() {
  const pathRef = useRef<HTMLElement>(null)
  const barsRef = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (reduced()) return
    const ctx = gsap.context(() => {
      // The path: pin the section and slide the cards sideways while scrolling down.
      const track = pathRef.current!.querySelector<HTMLElement>('.path-track')!
      const distance = () => track.scrollWidth - window.innerWidth + 48
      const slide = gsap.to(track, {
        x: () => -distance(), ease: 'none',
        scrollTrigger: { trigger: pathRef.current, start: 'top top', end: () => '+=' + distance(), pin: true, scrub: 0.7, invalidateOnRefresh: true },
      })
      // Each card swings in from an angle as it enters, and away as it leaves.
      track.querySelectorAll('.path-card').forEach((card) => {
        gsap.fromTo(card, { rotateY: -35, z: -160, opacity: 0.35 }, {
          rotateY: 0, z: 0, opacity: 1, ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: slide, start: 'left right', end: 'center 60%', scrub: true },
        })
      })
      // Bars grow to their length when the chart comes into view.
      gsap.from(barsRef.current!.querySelectorAll('.bar i'), {
        scaleX: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07,
        scrollTrigger: { trigger: barsRef.current, start: 'top 80%' },
      })
    })
    return () => ctx.revert()
  }, [])

  function copyCite() {
    void navigator.clipboard?.writeText(BIBTEX).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <>
      {/* ---------------- hero ---------------- */}
      <section className="page-hero research-hero" data-live>
        <Botanical side="right" className="research-art" />
        <div className="wrap">
          <div className="tag" data-rise>Research · IEEE conference format</div>
          <h1 data-lines>What should a fingerprint be allowed to open?</h1>
          <p className="paper-title" data-rise="0.1">
            FingerVault: Purpose-Scoped and Tamper-Evident Employee Records Keyed by Revocable On-Device Fingerprint
            Templates
          </p>
          <p className="paper-authors" data-rise="0.15">
            {AUTHORS.join(' · ')}
            <span>Department of Computer Engineering, Vishwakarma Institute of Technology, Pune</span>
          </p>
          <div className="paper-actions" data-rise="0.2">
            <a className="pill big" href={PDF} target="_blank" rel="noreferrer">Read the PDF</a>
            <a className="pill-link" href={PDF} download>Download</a>
          </div>
        </div>
      </section>

      {/* ---------------- in plain words ---------------- */}
      <section className="section">
        <div className="wrap plain">
          <h2 data-lines>In plain words</h2>
          <div>
            <p className="plain-lead" data-rise>
              A leaked password can be changed. A leaked fingerprint can't. Most attendance terminals still store
              prints as they are, stop at a monthly report, and show the whole employee file to anyone allowed in.
            </p>
            <p data-rise="0.1">
              FingerVault treats one touch as the key to your record and limits what that key can open. The print is
              matched on the device as a code that can be cancelled. The server shows each person only the fields
              their role and stated purpose allow, and writes every read and write into a chain of hashes, so an
              edit shows.
            </p>
            <p className="plain-note" data-rise="0.15">
              The paper describes the next FingerVault, an ESP32 kiosk with an R307 sensor. The scanner on the rest
              of this site is the first version, an Arduino Uno. The protection results come from simulated
              fingerprints; tests on the real board are still to come.
            </p>
          </div>
        </div>
      </section>

      <Marquee words={['Revocable templates', 'Purpose-scoped records', 'Tamper-evident log', 'DPDP Act 2023']} tone="leaf" />

      {/* ---------------- the four gaps ---------------- */}
      <section className="section steps-band">
        <div className="wrap">
          <div className="tag" data-rise>25 sources read</div>
          <h2 data-lines>Four gaps we found</h2>
          <div className="steps four">
            {GAPS.map((g, i) => (
              <div key={g.title} className="step" data-tilt>
                <span className="step-n">G{i + 1}</span>
                <h3>{g.title}</h3>
                <p>{g.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- one fingerprint's path (pinned, sideways) ---------------- */}
      <div>{/* React-owned wrapper around GSAP's pin spacer */}
      <section className="path" ref={pathRef}>
        <div className="path-head wrap">
          <h2>The path of one touch</h2>
          <p>Keep scrolling. Each step is a part of the system the paper builds.</p>
        </div>
        <div className="path-track">
          {PATH.map((s) => (
            <article key={s.n} className="path-card">
              <span className="path-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <code>{s.math}</code>
            </article>
          ))}
        </div>
      </section>
      </div>

      {/* ---------------- results ---------------- */}
      <section className="section">
        <div className="wrap">
          <div className="tag" data-rise>Results</div>
          <h2 data-lines>What the experiments showed</h2>
          <p className="intro" data-rise="0.1">
            200 simulated people, 8 impressions each, 5,600 genuine and 19,900 impostor comparisons, and 1,000
            attack trials on a 10,000-entry log.
          </p>
          <div className="results" data-stagger>
            {RESULTS.map((r) => (
              <div key={r.label} className="result">
                <b><CountUp to={r.to} decimals={r.decimals} suffix={r.suffix} /></b>
                <span>{r.label}</span>
              </div>
            ))}
          </div>

          <div className="fields" ref={barsRef}>
            <h3>Fields released out of 33, by role and purpose</h3>
            {FIELDS.map((f) => (
              <div key={f.who} className="bar">
                <span>{f.who}</span>
                <i style={{ width: `${(f.n / 33) * 100}%` }} className={f.n === 29 ? 'worst' : ''} />
                <b>{f.n}</b>
              </div>
            ))}
            <p className="fields-note">With a declared purpose, HR sees 9 to 13 fields instead of 29.</p>
          </div>
        </div>
      </section>

      {/* ---------------- threats ---------------- */}
      <section className="section band-green">
        <div className="wrap">
          <h2 data-lines>Who it defends against</h2>
          <div className="threats" data-stagger>
            {THREATS.map((t, i) => (
              <div key={t.who} className="threat">
                <span className="step-n">A{i + 1}</span>
                <b>{t.who}</b>
                <span>{t.stop}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- limits and next ---------------- */}
      <section className="section">
        <div className="wrap two-col">
          <div data-rise>
            <h2>Still to measure</h2>
            <p>
              The fingerprint codes were tested on simulated descriptors, so the numbers show what protection costs,
              not how accurate a real sensor is. Liveness, search time on the ESP32 and the 95% first-try target are
              unmeasured. The device key protects the codes only while it stays secret.
            </p>
          </div>
          <div data-rise="0.1">
            <h2>Next</h2>
            <p>
              About 50 volunteers on the ESP32 and R307 kiosk over several days, measuring accuracy, fallbacks and
              speed against a 500 ms target. Then a learned fingerprint code, the device key in a secure element, and
              a signed receipt at every scan.
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- tools ---------------- */}
      <section className="section band-green">
        <div className="wrap">
          <div className="tag" data-rise>Tools</div>
          <h2 data-lines>What we used</h2>
          <Tools notes />
        </div>
      </section>

      {/* ---------------- cite ---------------- */}
      <section className="section">
        <div className="wrap cite">
          <h2 data-lines>Cite the paper</h2>
          <pre data-rise>{BIBTEX}</pre>
          <div className="paper-actions">
            <button className="pill" onClick={copyCite}>{copied ? 'Copied' : 'Copy BibTeX'}</button>
            <a className="pill-link" href={PDF} target="_blank" rel="noreferrer">Open the PDF</a>
          </div>
        </div>
      </section>
    </>
  )
}
