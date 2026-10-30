// Homepage: explains the project. All facts come from the blueprint
// (docs/ArchBio_EMS_Blueprint.pdf). The text lives in the arrays below,
// so wording can be changed without touching the layout.
import Lcd from './Lcd'

interface Props {
  onStartDemo: () => void // opens "See how it works" with the demo running
}

const FEATURES = [
  { tint: 'tint-lilac', title: 'Fingerprint attendance', text: 'An R307 optical sensor identifies each employee. The first scan is IN, the next is OUT.' },
  { tint: 'tint-gold', title: 'Live occupancy counter', text: 'A 5-bit synchronous up/down counter tracks how many people are inside, shown in binary, Gray code and BCD.' },
  { tint: 'tint-mint', title: 'Real protection faults', text: 'Admin actions from ring 3 raise a genuine #GP fault. An admin finger grants ring 0 for 15 seconds.' },
  { tint: 'tint-blush', title: 'Virtual-8086 log dump', text: 'A "legacy" program reads the logs with real-mode addressing while the CPU stays in protected mode.' },
  { tint: 'tint-sky', title: 'Live web dashboard', text: 'FingerVault talks to the Uno over USB with Web Serial: no server, no app to install.' },
  { tint: 'tint-navy', title: 'Excel-ready reports', text: 'Every IN, OUT, denial and fault is logged with a timestamp and exports to CSV in one click.' },
]

const DLD_CONCEPTS = [
  { name: '74HC138 3:8 decoder', text: 'Drives eight status LEDs (LCD bus, sensor bus, GRANT, DENY, UART, REAL, PROTECTED, #GP). The G1 strobe prevents glitch selects.' },
  { name: '74HC153 dual 4:1 multiplexer', text: 'Reads four buttons through one pin, plus a 4-bit board-ID strap (0xA) checked during the power-on self test.' },
  { name: 'Gray code and BCD', text: 'Occupancy is shown in BIN, GRAY and BCD. BCD uses double-dabble (shift and add 3); a Gray round-trip checks integrity.' },
  { name: '5-bit synchronous up/down counter', text: 'Built from T flip-flop equations: T0 = 1, UP Ti = Q0·…·Q(i-1), DOWN uses the complements. ENABLE gating stops wrap-around.' },
]

const CPU_CONCEPTS = [
  { name: 'Real mode to protected mode', text: 'Boots in real mode (address = segment × 16 + offset), runs the POST, builds the IVT and GDT, then sets CR0.PE = 1 and far-jumps.' },
  { name: 'Segmentation and the GDT', text: 'A 768-byte emulated RAM is split into IVT, GDT, CODE, DATA, STACK and LOG segments. Every access is checked against base, limit and DPL.' },
  { name: 'Privilege rings 0 and 3', text: 'The task runs at ring 3 with a read-only data alias. The admin finger patches the trap frame so IRET returns to ring 0.' },
  { name: 'Hardware interrupts', text: 'The sensor TOUCH pin raises INT0, vectored through 0Ah. FLAGS, CS, IP, DS and ES are pushed, and IRET restores them.' },
  { name: 'Virtual-8086 mode', text: 'Every OUT to COM1 (0x3F8) from the V86 task traps to a ring-0 monitor that performs the write and counts the traps.' },
  { name: 'Pentium U/V dual pipeline', text: 'The main loop is bytecode in CS. Pairs issue together unless there is a structural, RAW or WAW hazard: IPC is about 1.33.' },
]

const SCAN_STEPS = [
  { text: 'A finger touches the R307 sensor. Its TOUCH pin raises the hardware interrupt line INT0.' },
  { text: 'At the next instruction boundary the emulated CPU checks IF, pushes a trap frame and jumps through vector 0Ah.' },
  { text: 'The interrupt service routine matches the fingerprint, toggles IN/OUT and asks the counter to tick.' },
  { text: 'The Uno reports it over USB serial:', line: '[INT 0Ah] MATCH id=2 conf=87 -> IN' },
  { text: 'FingerVault parses the line into an event, and the dashboard, employee table and attendance log update instantly.' },
]

const MEMORY_MAP = [
  ['000h-03Fh', 'IVT (16 vectors x 4 B)', '0000h', '-'],
  ['040h-07Fh', 'GDT (8 descriptors x 8 B)', '0004h', 'GDTR'],
  ['080h-0FFh', 'CODE (micro-program)', '0008h', '08h ring 0 / 33h ring 3'],
  ['100h-1FFh', 'DATA (16 employee records)', '0010h', '10h RW ring 0 / 23h RO ring 3'],
  ['200h-27Fh', 'STACK (trap frames)', '0020h', '18h'],
  ['280h-2FFh', 'LOG (16 events x 8 B)', '0028h', '28h'],
]

const HARDWARE = [
  { name: 'Arduino Uno (ATmega328P)', text: 'The "CPU" that runs the emulated 8086 firmware.' },
  { name: 'R307 fingerprint sensor', text: 'Stores templates on board; TOUCH output is the hardware interrupt.' },
  { name: '74HC138 + 74HC153', text: 'Decoder for status LEDs, multiplexer for buttons and strap.' },
  { name: '16x2 I2C LCD, buzzer, 8 LEDs', text: 'Local feedback: four LCD views, beeps and bus-activity lights.' },
]

const TEAM = [
  { initial: 'V', name: 'Viral', role: 'Hardware and firmware' },
  { initial: 'H', name: 'Harshu', role: 'App shell and architecture screens' },
  { initial: 'T', name: 'Tanaya', role: 'Live link, parser and operations screens' },
]

export default function Home({ onStartDemo }: Props) {
  return (
    <>
      {/* ---------------- hero ---------------- */}
      <section className="hero">
        <div className="wrap">
          <div>
            <div className="kicker">Biometric attendance · 8086 architecture · Digital logic</div>
            <h1>
              FingerVault: <em>a tiny 8086</em> guarding the door
            </h1>
            <p className="lead">
              A fingerprint attendance system built on an Arduino Uno whose firmware emulates an Intel 8086/Pentium:
              real and protected modes, privilege rings, interrupts, a GDT and a dual pipeline, alongside real
              decoder, multiplexer and counter logic.
            </p>
            <div className="actions">
              <button className="big" onClick={onStartDemo}>See how it works</button>
              <button className="big secondary" onClick={() => document.getElementById('architecture')?.scrollIntoView()}>
                Explore the architecture
              </button>
            </div>
          </div>
          <div className="hero-visual">
            <Lcd />
            <div className="caption">The Uno's 16x2 LCD, live from the demo once it is running.</div>
          </div>
        </div>
      </section>

      {/* ---------------- features ---------------- */}
      <section className="section">
        <div className="wrap">
          <div className="kicker">What it does</div>
          <h2>Attendance, with a computer-architecture lesson inside</h2>
          <p className="intro">
            Every scan travels through an emulated interrupt, a protection check and a hardware counter before it
            reaches the dashboard.
          </p>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className={`feature ${f.tint}`}>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- architecture concepts ---------------- */}
      <section className="section" id="architecture">
        <div className="wrap">
          <div className="kicker">Under the hood</div>
          <h2>Every syllabus concept is implemented, not just named</h2>
          <div className="two-col">
            <div className="card">
              <h3>Digital logic</h3>
              <ul className="concept-list">
                {DLD_CONCEPTS.map((c) => (
                  <li key={c.name}><b>{c.name}.</b> {c.text}</li>
                ))}
              </ul>
            </div>
            <div className="card">
              <h3>8086 / Pentium (emulated)</h3>
              <ul className="concept-list">
                {CPU_CONCEPTS.map((c) => (
                  <li key={c.name}><b>{c.name}.</b> {c.text}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- one scan, step by step ---------------- */}
      <section className="section">
        <div className="wrap">
          <div className="kicker">The journey of a scan</div>
          <h2>From fingertip to dashboard</h2>
          <ol className="steps">
            {SCAN_STEPS.map((s, i) => (
              <li key={i}>
                {s.text}
                {s.line && (
                  <div>
                    <code className="serial-line">{s.line}</code>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------- memory map + hardware ---------------- */}
      <section className="section">
        <div className="wrap two-col">
          <div className="card">
            <h3>Emulated memory map</h3>
            <table>
              <thead>
                <tr><th>Linear</th><th>Region</th><th>Real-mode seg</th><th>PM selector</th></tr>
              </thead>
              <tbody>
                {MEMORY_MAP.map((r) => (
                  <tr key={r[0]}>{r.map((cell, i) => <td key={i} className={i === 0 ? 'mono' : ''}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3>Hardware</h3>
            <ul className="concept-list">
              {HARDWARE.map((h) => (
                <li key={h.name}><b>{h.name}.</b> {h.text}</li>
              ))}
            </ul>
            <div className="muted">Total build cost: about Rs 1,700 to 2,300.</div>
          </div>
        </div>
      </section>

      {/* ---------------- team ---------------- */}
      <section className="section">
        <div className="wrap">
          <div className="kicker">The team</div>
          <h2>Who built it</h2>
          <div className="team-grid">
            {TEAM.map((m) => (
              <div key={m.name} className="card member">
                <div className="avatar">{m.initial}</div>
                <h3>{m.name}</h3>
                <div className="muted">{m.role}</div>
              </div>
            ))}
          </div>

          <div className="cta">
            <h2>Watch it run</h2>
            <p className="muted">
              The demo plays a session built from the firmware's own serial messages, so every screen and button
              works without the hardware.
            </p>
            <button className="big" onClick={onStartDemo}>See how it works</button>
          </div>
        </div>
      </section>
    </>
  )
}
