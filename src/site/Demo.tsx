// "See it work": the emergency vault. Scan a finger to open that person's
// emergency card, enroll new people, and manage who is stored.
// Works with the real Arduino + Supabase, or fully in practice mode (a
// simulated sensor and this browser's storage), which is the default.
// The data side lives in data/vault.ts; this file is only the screen.
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import gsap from 'gsap'
import { reduced } from './motion'
import { useStore } from '../data/store'
import ConfirmDialog from '../pages/components/ConfirmDialog'
import ProfilePanel from './ProfilePanel'
import CvUpload from './CvUpload'
import EditPerson from './EditPerson'
import type { Certificate, Job, Profile } from '../data/profiles'
import {
  browserDb, nextFreeSlot, PracticeSensor, PRACTICE_CAPACITY, sampleIdOf, resetPractice, SerialSensor, supabaseDb,
  applyScan, type AccessLog, type Db, type NewPerson, type Person, type Sensor, type SensorEvents,
} from '../data/vault'
import './vault.css'

type Tab = 'scan' | 'enroll' | 'people'
type Result = { kind: 'granted'; person: Person; score: number; dir?: 'IN' | 'OUT' } | { kind: 'denied' } | { kind: 'orphan'; slot: number }
type PadState = 'idle' | 'busy' | 'granted' | 'denied'

const TABS: { id: Tab; label: string }[] = [
  { id: 'scan', label: 'Scan' },
  { id: 'enroll', label: 'Enroll' },
  { id: 'people', label: 'People' },
]
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const EMPTY: NewPerson = {
  fp_id: 0, emp_code: '', full_name: '', department: '', designation: '', phone: '', blood_group: '',
  allergies: '', medical_conditions: '', emergency_contact_name: '', emergency_contact_phone: '',
}
const STEPS = ['Who they are', 'Medical', 'CV & certificates', 'Fingerprint']
const MAX_FILE_KB = 400 // bigger files keep only their name, so this browser's storage is not filled
const PAGE = 30 // people shown at a time on the People tab

/** Supabase from last time, if the user saved it. */
function savedDb(): Db {
  const url = localStorage.getItem('fv_url'), key = localStorage.getItem('fv_key')
  try { if (url && key) return supabaseDb(url, key) } catch { /* bad saved URL */ }
  return browserDb()
}

/** What a hiring search should also match: skills, education, past employers and certificates. */
const hiringText = (p: Person) => {
  const pf = p.profile
  return pf ? [pf.cv.education, ...pf.cv.skills, ...pf.cv.jobs.map((j) => j.employer), ...pf.certificates.map((c) => c.title)] : []
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export default function Demo() {
  const toast = useStore((s) => s.showToast)
  const [tab, setTab] = useState<Tab>('scan')
  const [msg, setMsg] = useState('')
  const [traffic, setTraffic] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(true)
  const [capacity, setCapacity] = useState(PRACTICE_CAPACITY)
  const [people, setPeople] = useState<Person[]>([])
  const [q, setQ] = useState('') // People tab search
  const [shown, setShown] = useState(PAGE)
  const [view, setView] = useState<'all' | 'mine' | 'sample'>('all') // which people the list shows
  const [editing, setEditing] = useState<Person['id'] | null>(null)
  const [logs, setLogs] = useState<AccessLog[]>([])
  const [result, setResult] = useState<Result | null>(null)
  // Who is inside right now, as fingerprint slots. Worked out here from each MATCH's IN/OUT, so the firmware is unchanged.
  // The Uno starts with everyone OUT whenever it is connected, so this starts empty too.
  const [inside, setInside] = useState<number[]>([])
  // The background flashes green when something works and red when it fails.
  const [flash, setFlash] = useState<{ tone: 'ok' | 'bad'; n: number } | null>(null)
  const pulse = (tone: 'ok' | 'bad') => setFlash({ tone, n: Date.now() })
  const [finger, setFinger] = useState<number | null>(1) // practice: whose finger is on the glass
  const [selected, setSelected] = useState<Person['id'] | null>(null)
  const [askDelete, setAskDelete] = useState<Person['id'] | null>(null)
  const [wipe, setWipe] = useState(false)
  const [info, setInfo] = useState('')
  const [db, setDb] = useState<Db>(savedDb)
  const [showDb, setShowDb] = useState(false)

  // Button presses and unplugs arrive through the sensor, so they need today's handlers.
  const live = useRef({ onButton: (n: number) => void n, onClose: () => {} })
  const [ev] = useState<SensorEvents>(() => ({
    onMsg: setMsg,
    onTraffic: (l) => setTraffic((t) => [...t.slice(-199), l]),
    onReady: (cap) => {
      setFlash({ tone: 'ok', n: Date.now() })
      if (cap) setCapacity(cap)
      setReady(true)
      setMsg('')
    },
    onButton: (n) => live.current.onButton(n),
    onClose: () => live.current.onClose(),
  }))
  const [sensor, setSensor] = useState<Sensor>(() => new PracticeSensor(ev))
  const practice = sensor instanceof PracticeSensor
  // "My data" is everyone who is not part of the made-up company: the real people copied from Supabase, and anyone added here.
  const mineCount = people.filter((p) => sampleIdOf(p) === null).length
  const showChips = mineCount > 0 && mineCount < people.length
  const inView = view === 'all' || !showChips ? people : people.filter((p) => (sampleIdOf(p) === null) === (view === 'mine'))
  const needle = q.trim().toLowerCase()
  const matching = needle ? inView.filter((p) => [p.full_name, p.emp_code, p.department, p.designation, ...hiringText(p)].some((t) => t.toLowerCase().includes(needle))) : inView

  async function refresh() {
    try {
      const [p, l] = await Promise.all([db.people(), db.logs()])
      setPeople(p)
      setLogs(l)
    } catch (e) {
      toast('Could not read the records: ' + errText(e), 'error')
    }
  }
  // People copied in from Supabase have prints the practice sensor should recognise too.
  useEffect(() => { if (sensor instanceof PracticeSensor) sensor.adopt(people.map((p) => p.fp_id)) }, [people, sensor])
  useEffect(() => {
    let current = true
    Promise.all([db.people(), db.logs()])
      .then(([p, l]) => { if (current) { setPeople(p); setLogs(l) } })
      .catch((e) => toast('Could not read the records: ' + errText(e), 'error'))
    return () => { current = false }
  }, [db, toast])

  // ------------------------------------------------------------ actions

  async function verify() {
    if (busy || !ready) return
    setTab('scan')
    setResult(null)
    setBusy(true)
    try {
      if (sensor instanceof PracticeSensor) sensor.touch(finger)
      const res = await sensor.send('VERIFY')
      if (res === 'NOMATCH') {
        setResult({ kind: 'denied' })
        pulse('bad')
        await db.log({ fp_id: null, employee_id: null, result: 'NOMATCH', confidence: null })
      } else if (res.startsWith('MATCH:')) {
        const [, id, score, dir] = res.split(':') // dir is missing on older firmware
        // The board has already flipped this person IN/OUT, so count it before any database call can fail.
        if (dir === 'IN' || dir === 'OUT') setInside((now) => applyScan(now, +id, dir))
        const person = (await db.people()).find((p) => p.fp_id === +id)
        await db.log({ fp_id: +id, employee_id: person?.id ?? null, result: 'MATCH', confidence: +score })
        setResult(person ? { kind: 'granted', person, score: +score, dir: dir === 'IN' || dir === 'OUT' ? dir : undefined } : { kind: 'orphan', slot: +id })
        pulse(person ? 'ok' : 'bad')
      } else {
        toast('The scan failed: ' + res, 'error')
        pulse('bad')
      }
      await refresh()
    } catch (e) {
      toast(errText(e), 'error')
      pulse('bad')
    } finally {
      setBusy(false)
      setMsg('')
    }
  }

  async function enroll(form: NewPerson): Promise<boolean> {
    const slot = form.fp_id
    if (!slot || slot < 1 || slot >= capacity) { toast(`Pick a fingerprint slot from 1 to ${capacity - 1}.`, 'warn'); return false }
    setBusy(true)
    try {
      const now = await db.people()
      if (now.some((p) => p.fp_id === slot)) throw new Error(`Slot ${slot} already belongs to someone.`)
      if (now.some((p) => p.emp_code === form.emp_code)) throw new Error(`Employee code ${form.emp_code} is already enrolled.`)
      const res = await sensor.send('ENROLL:' + slot)
      if (!res.startsWith('OK:ENROLL')) throw new Error('The sensor could not enroll: ' + (res.split(':').slice(2).join(':') || res))
      try {
        await db.add(form)
      } catch (e) {
        await sensor.send('DELETE:' + slot).catch(() => {}) // keep sensor and records in step
        throw new Error('Saving failed, so the fingerprint was removed again. ' + errText(e), { cause: e })
      }
      toast(`${form.full_name} is enrolled on slot ${slot}.`, 'ok')
      pulse('ok')
      await refresh()
      return true
    } catch (e) {
      toast(errText(e), 'error')
      pulse('bad')
      return false
    } finally {
      setBusy(false)
      setMsg('')
    }
  }

  async function remove(p: Person) {
    setAskDelete(null)
    setBusy(true)
    try {
      const res = ready ? await sensor.send('DELETE:' + p.fp_id).catch((e) => 'ERR:' + errText(e)) : 'ERR:sensor not ready'
      if (!res.startsWith('OK:DELETE') && !window.confirm(`The sensor could not delete the print (${res}). Remove the record anyway?`)) return
      await db.remove(p.id)
      if (selected === p.id) setSelected(null)
      setInside((now) => now.filter((x) => x !== p.fp_id))
      toast(`${p.full_name} was removed.`, 'ok')
      await refresh()
    } catch (e) {
      toast('Could not remove: ' + errText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function sensorInfo() {
    try {
      const [tag, cap, count, level] = (await sensor.send('INFO')).split(':')
      setInfo(tag === 'INFO' ? `Holds ${cap} prints · ${count} stored · security level ${level}` : tag)
    } catch (e) { setInfo(errText(e)) }
  }

  async function wipeSensor() {
    setWipe(false)
    try {
      const res = await sensor.send('EMPTY')
      if (res.startsWith('OK')) setInside([])
      toast(res.startsWith('OK') ? 'Every print on the sensor was erased. The records stay.' : res, res.startsWith('OK') ? 'ok' : 'error')
    } catch (e) { toast(errText(e), 'error') }
  }

  async function connectArduino() {
    try {
      const s = await SerialSensor.open(ev)
      setSensor(s)
      setInside([]) // the Uno restarts when the port opens, so everyone is OUT again
      setReady(false)
      setMsg('Waiting for the Arduino to start…')
    } catch (e) {
      if ((e as Error).name === 'NotFoundError') return // the chooser was closed
      toast(errText(e), 'error')
      pulse('bad')
    }
  }

  function backToPractice() {
    pulse('bad')
    sensor.close()
    setSensor(new PracticeSensor(ev))
    setInside([])
    setReady(true)
    setCapacity(127)
    setMsg('')
  }

  function switchToBrowserDb() {
    if (db.kind === 'supabase') pulse('bad')
    localStorage.removeItem('fv_url')
    localStorage.removeItem('fv_key')
    setDb(browserDb())
    setShowDb(false)
  }

  function resetDemo() {
    resetPractice()
    setSensor(new PracticeSensor(ev))
    setInside([])
    setDb(browserDb())
    setResult(null)
    toast('Practice data is back to the sample company.', 'info')
  }

  // Breadboard: 0 scan · 1 enroll tab · 2 remove the selected person · 3 sensor info
  useEffect(() => {
    live.current.onClose = () => {
      backToPractice()
      toast('The Arduino was unplugged. Back to practice mode.', 'warn')
    }
    live.current.onButton = (n) => {
      if (busy) return
      if (n === 0) void verify()
      else if (n === 1) setTab('enroll')
      else if (n === 2) {
        setTab('people')
        if (selected === null) toast('Pick a person first, then press the remove button.', 'info')
        else setAskDelete(selected)
      } else if (n === 3) void sensorInfo()
    }
  })

  // ------------------------------------------------------------ screen

  const tabIndex = TABS.findIndex((t) => t.id === tab)
  const padState: PadState = busy ? 'busy' : result?.kind === 'granted' ? 'granted' : result ? 'denied' : 'idle'

  return (
    <div className="wrap vault">
      <div className="vault-bg" aria-hidden="true" data-live>
        <span /><span /><span />
        {flash && <i key={flash.n} className={`vault-flash ${flash.tone}`} onAnimationEnd={() => setFlash(null)} />}
      </div>
      <header className="vault-head">
        <div className="kicker">See it work</div>
        <h1>One touch opens their <em>emergency card</em></h1>
        <p>
          Scan a finger and FingerVault shows who it is, their blood group, allergies, conditions and who to call.
          {practice && ' Nothing is plugged in yet, so a practice sensor stands in.'}
        </p>
      </header>

      <section className="vault-rig" aria-label="Connections">
        <div className={`plug ${practice ? '' : ready ? 'live' : 'waiting'}`}>
          <span className="plug-dot" />
          <div>
            <small>Sensor</small>
            <b>{practice ? 'Practice sensor' : ready ? 'Arduino connected' : 'Arduino starting…'}</b>
          </div>
          {practice
            ? <button onClick={connectArduino}>Connect Arduino</button>
            : <button className="secondary" onClick={backToPractice}>Disconnect</button>}
        </div>
        <div className={`plug ${db.kind === 'supabase' ? 'live' : ''}`}>
          <span className="plug-dot" />
          <div>
            <small>Records</small>
            <b>{db.kind === 'supabase' ? 'Supabase' : 'Saved in this browser'}</b>
          </div>
          <button className="secondary" onClick={() => setShowDb((v) => !v)} aria-expanded={showDb}>
            {db.kind === 'supabase' ? 'Change' : 'Use Supabase'}
          </button>
        </div>
      </section>

      {showDb && (
        <DbSettings
          onUse={(d) => { setDb(d); setShowDb(false); toast('Connected to Supabase.', 'ok'); pulse('ok') }}
          onFail={() => pulse('bad')}
          onBrowser={switchToBrowserDb}
          onClose={() => setShowDb(false)}
        />
      )}

      <nav className="vault-tabs" role="tablist" style={{ '--i': tabIndex } as React.CSSProperties}>
        <span className="vault-tabs-glider" aria-hidden="true" />
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'people' && <span className="count">{people.length}</span>}
          </button>
        ))}
      </nav>

      <div key={tab} className="vault-panel" role="tabpanel">
        {tab === 'scan' && (
          <div className="vault-scan">
            <div className="vault-scan-left">
              <Pad state={padState} disabled={busy || !ready} onClick={verify} label="Scan a finger" />
              <p className="vault-msg" aria-live="polite">
                {busy ? msg || 'Starting the sensor…' : !ready ? msg : 'Tap the print, then press a finger on the sensor.'}
              </p>
              {practice && (
                <div className="vault-finger">
                  <small>Practice: whose finger is on the sensor?</small>
                  <div className="chips">
                    {people.length > 12 ? (
                      <select aria-label="Whose finger" value={finger !== null && people.some((p) => p.fp_id === finger) ? finger : ''}
                        onChange={(e) => e.target.value && setFinger(Number(e.target.value))}>
                        <option value="">Pick one of {people.length} people…</option>
                        {people.map((p) => <option key={p.id} value={p.fp_id}>{p.full_name} ({p.department})</option>)}
                      </select>
                    ) : people.map((p) => (
                      <button key={p.id} className={finger === p.fp_id ? 'chip on' : 'chip'} onClick={() => setFinger(p.fp_id)}>
                        {p.full_name.split(' ')[0]}
                      </button>
                    ))}
                    <button className={finger === null ? 'chip on' : 'chip'} onClick={() => setFinger(null)}>A stranger</button>
                  </div>
                </div>
              )}
            </div>
            <div className="vault-scan-right">
              <InsideNow people={people.filter((p) => inside.includes(p.fp_id))} />
              <ResultCard result={result} />
              <RecentScans logs={logs} />
            </div>
          </div>
        )}

        {tab === 'enroll' && (
          <Enroll
            busy={busy}
            ready={ready}
            msg={msg}
            suggest={nextFreeSlot(people, capacity)}
            onEnroll={enroll}
            onTry={(slot) => { setFinger(slot); setResult(null); setTab('scan') }}
          />
        )}

        {tab === 'people' && (
          <div className="vault-people">
            {people.length === 0 && <p className="vault-empty">No one is enrolled yet. Start on the Enroll tab.</p>}
            {showChips && (
              <div className="chips vault-views" role="group" aria-label="Which people to show">
                {([['all', `Everyone (${people.length})`], ['mine', `My data (${mineCount})`], ['sample', `Sample company (${people.length - mineCount})`]] as const).map(([k, label]) => (
                  <button key={k} className={view === k ? 'chip on' : 'chip'} onClick={() => { setView(k); setShown(PAGE) }}>{label}</button>
                ))}
              </div>
            )}
            {people.length > PAGE && (
              <input className="vault-search" type="search" placeholder="Search name, code, skill, certificate or past employer…" aria-label="Search people"
                value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE) }} />
            )}
            <ul className="vault-list">
              {matching.slice(0, shown).map((p, i) => (
                <li
                  key={p.id}
                  style={{ '--i': i % PAGE } as React.CSSProperties}
                  className={selected === p.id ? 'sel' : ''}
                  onClick={() => setSelected(selected === p.id ? null : p.id)}
                >
                  <span className="avatar">{initials(p.full_name)}</span>
                  <div className="who">
                    <b>{p.full_name}{p.origin === 'supabase' && <span className="real-tag" title="Copied from your Supabase">Real</span>}</b>
                    <small>{[p.emp_code, p.designation, p.department].filter(Boolean).join(' · ')}</small>
                  </div>
                  <span className="blood" title="Blood group">{p.blood_group || '–'}</span>
                  <span className="slot">slot {p.fp_id}</span>
                  {askDelete === p.id ? (
                    <span className="confirm" onClick={(e) => e.stopPropagation()}>
                      Remove?
                      <button className="danger" disabled={busy} onClick={() => remove(p)}>Yes</button>
                      <button className="secondary" onClick={() => setAskDelete(null)}>No</button>
                    </span>
                  ) : (
                    <button className="secondary small" onClick={(e) => { e.stopPropagation(); setAskDelete(p.id) }}>Remove</button>
                  )}
                  {selected === p.id && (editing === p.id ? (
                    <EditPerson
                      person={p}
                      scope="hr"
                      onCancel={() => setEditing(null)}
                      onSave={async (patch) => {
                        await db.update(p.id, patch)
                        setEditing(null)
                        toast(`${patch.full_name ?? p.full_name} was updated.`, 'ok')
                        await refresh()
                      }}
                    />
                  ) : (
                    <>
                      <div className="pf-actions" onClick={(e) => e.stopPropagation()}>
                        <button className="secondary small" onClick={() => setEditing(p.id)}>Edit details</button>
                      </div>
                      {p.profile
                        ? <ProfilePanel profile={p.profile} name={p.full_name} />
                        : <p className="pf-note">No CV or leave details yet. Press Edit details to add them (kept in this browser; the Supabase table only holds the basic record).</p>}
                    </>
                  ))}
                </li>
              ))}
            </ul>
            {matching.length === 0 && people.length > 0 && <p className="vault-empty">No one matches "{q}".</p>}
            {matching.length > shown && (
              <button className="secondary vault-more" onClick={() => setShown(shown + PAGE)}>
                Show {Math.min(PAGE, matching.length - shown)} more ({matching.length - shown} not shown)
              </button>
            )}
            <div className="vault-tools">
              <button className="secondary" disabled={busy || !ready} onClick={sensorInfo}>Sensor info</button>
              <button className="secondary danger-text" disabled={busy || !ready} onClick={() => setWipe(true)}>Wipe sensor</button>
              {practice && db.kind === 'browser' && <button className="secondary" onClick={resetDemo}>Reset practice data</button>}
              {info && <span className="muted">{info}</span>}
            </div>
          </div>
        )}
      </div>

      <details className="vault-raw">
        <summary>Serial traffic ({traffic.length} lines)</summary>
        <pre>{traffic.join('\n') || 'Nothing yet.'}</pre>
      </details>

      {wipe && (
        <ConfirmDialog
          title="Wipe the sensor?"
          message="This erases every fingerprint stored on the sensor. The records stay, so use it only when the two are out of step."
          word="WIPE"
          onConfirm={wipeSensor}
          onCancel={() => setWipe(false)}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------- parts

function Pad({ state, disabled, onClick, label }: { state: PadState; disabled: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`vault-pad ${state}`} disabled={disabled} onClick={onClick} aria-label={label}>
      <span className="ring" />
      <span className="ring two" />
      <svg viewBox="0 0 100 120" aria-hidden="true">
        <g fill="none" strokeWidth="3" strokeLinecap="round">
          <path d="M20 60c0-18 13-32 30-32s30 14 30 32" />
          <path d="M28 66c0-14 10-26 22-26s22 12 22 26v6" />
          <path d="M36 72c0-10 6-18 14-18s14 8 14 18v10" />
          <path d="M44 78c0-5 3-9 6-9s6 4 6 9v14" />
          <path d="M12 50c5-20 20-34 38-34s33 14 38 34" />
          <path d="M28 90c4 8 9 14 14 18" />
          <path d="M72 86c-2 10-6 18-10 24" />
        </g>
      </svg>
      <span className="sweep" />
    </button>
  )
}

function ResultCard({ result }: { result: Result | null }) {
  const card = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!card.current || !result || reduced()) return
    const tl = gsap.timeline()
    tl.from(card.current, { y: 24, opacity: 0, scale: 0.97, duration: 0.5, ease: 'power3.out' })
    tl.from(card.current.querySelectorAll('[data-pop]'), { y: 14, opacity: 0, stagger: 0.07, duration: 0.4, ease: 'power2.out' }, '-=0.25')
    return () => { tl.kill() }
  }, [result])

  if (!result) {
    return (
      <article className="vault-card empty">
        <p>Their emergency card shows up here.</p>
      </article>
    )
  }
  if (result.kind !== 'granted') {
    return (
      <article ref={card} className="vault-card denied">
        <span className="badge" data-pop>{result.kind === 'denied' ? 'Not recognised' : 'No record'}</span>
        <h2 data-pop>{result.kind === 'denied' ? 'This finger is not enrolled' : `Slot ${result.slot} has no person`}</h2>
        <p data-pop>
          {result.kind === 'denied'
            ? 'Try again with a firmer press, or add this person on the Enroll tab.'
            : 'The sensor knows the print, but the records have no one on that slot. Remove the print or enroll them again.'}
        </p>
      </article>
    )
  }
  const p = result.person
  return (
    <article ref={card} className="vault-card granted">
      <div className="vault-card-top" data-pop>
        <span className="badge">{result.dir ? `Marked ${result.dir}` : 'Identified'}</span>
        <small>match score {result.score}</small>
      </div>
      <h2 data-pop>{p.full_name}</h2>
      <p className="muted" data-pop>{[p.emp_code, p.designation, p.department].filter(Boolean).join(' · ')}</p>
      <div className="vault-facts">
        <div className="fact blood" data-pop><small>Blood group</small><b>{p.blood_group || '–'}</b></div>
        <div className="fact" data-pop><small>Allergies</small><b>{p.allergies || 'None known'}</b></div>
        <div className="fact" data-pop><small>Conditions</small><b>{p.medical_conditions || 'None known'}</b></div>
      </div>
      {p.emergency_contact_phone && (
        <a className="vault-call" href={`tel:${p.emergency_contact_phone.replace(/\s/g, '')}`} data-pop>
          <span>Call {p.emergency_contact_name || 'emergency contact'}</span>
          <b>{p.emergency_contact_phone}</b>
        </a>
      )}
    </article>
  )
}

function InsideNow({ people }: { people: Person[] }) {
  return (
    <div className="vault-inside" aria-live="polite">
      <div className="vault-inside-n"><b>{people.length}</b><small>{people.length === 1 ? 'person' : 'people'} inside right now</small></div>
      {people.length > 0 && (
        <p>
          {people.slice(0, 6).map((p) => p.full_name.split(' ')[0]).join(', ')}
          {people.length > 6 && ` and ${people.length - 6} more`}
        </p>
      )}
    </div>
  )
}

function RecentScans({ logs }: { logs: AccessLog[] }) {
  if (!logs.length) return null
  return (
    <div className="vault-recent">
      <small>Recent scans</small>
      <ul>
        {logs.slice(0, 5).map((l) => (
          <li key={l.id} className={l.result === 'MATCH' ? 'ok' : 'no'}>
            <span className="dot" />
            <b>{l.result === 'MATCH' ? l.name ?? `Slot ${l.fp_id}` : 'Unknown finger'}</b>
            <time>{new Date(l.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Enroll({ busy, ready, msg, suggest, onEnroll, onTry }: {
  busy: boolean
  ready: boolean
  msg: string
  suggest: number | null
  onEnroll: (p: NewPerson) => Promise<boolean>
  onTry: (slot: number) => void
}) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<NewPerson>(EMPTY)
  const [done, setDone] = useState<NewPerson | null>(null)
  const slot = form.fp_id || suggest || 0
  const set = (k: keyof NewPerson) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const canNext = step === 0 ? !!form.emp_code.trim() && !!form.full_name.trim() : true

  async function submit() {
    const person = { ...form, emp_code: form.emp_code.trim(), full_name: form.full_name.trim(), fp_id: slot, profile: buildProfile(draft, form) }
    if (await onEnroll(person)) {
      setDone(person)
      setForm(EMPTY)
      setDraft(EMPTY_DRAFT)
      setStep(0)
    }
  }

  function next(e: FormEvent) {
    e.preventDefault()
    if (canNext) setStep(step + 1)
  }

  if (done) {
    return (
      <div className="vault-done">
        <span className="tick" aria-hidden="true">✓</span>
        <h2><em>{done.full_name.split(' ')[0]}</em> is in the vault</h2>
        <p>Their print is on slot {done.fp_id}. Scan it to see their emergency card.</p>
        <div className="row">
          <button onClick={() => onTry(done.fp_id)}>Scan them now</button>
          <button className="secondary" onClick={() => setDone(null)}>Enroll someone else</button>
        </div>
      </div>
    )
  }

  return (
    <form className="vault-enroll" onSubmit={next}>
      <ol className="vault-steps" style={{ '--step': step } as React.CSSProperties}>
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? 'done' : i === step ? 'on' : ''}><span>{i + 1}</span>{s}</li>
        ))}
      </ol>

      <div key={step} className="vault-step">
        {step === 0 && (
          <div className="vault-fields">
            <label>Employee code *<input autoFocus value={form.emp_code} onChange={set('emp_code')} placeholder="FV-003" /></label>
            <label>Full name *<input value={form.full_name} onChange={set('full_name')} placeholder="Priya Deshmukh" /></label>
            <label>Department<input value={form.department} onChange={set('department')} /></label>
            <label>Designation<input value={form.designation} onChange={set('designation')} /></label>
            <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} /></label>
          </div>
        )}
        {step === 1 && (
          <div className="vault-fields">
            <fieldset className="wide">
              <legend>Blood group</legend>
              <div className="chips">
                {BLOOD.map((b) => (
                  <button type="button" key={b} className={form.blood_group === b ? 'chip on' : 'chip'}
                    onClick={() => setForm({ ...form, blood_group: form.blood_group === b ? '' : b })}>{b}</button>
                ))}
              </div>
            </fieldset>
            <label>Allergies<input value={form.allergies} onChange={set('allergies')} placeholder="e.g. Penicillin" /></label>
            <label>Medical conditions<input value={form.medical_conditions} onChange={set('medical_conditions')} placeholder="e.g. Asthma" /></label>
            <label>Emergency contact<input value={form.emergency_contact_name} onChange={set('emergency_contact_name')} /></label>
            <label>Their phone<input type="tel" value={form.emergency_contact_phone} onChange={set('emergency_contact_phone')} /></label>
          </div>
        )}
        {step === 2 && <CvStep draft={draft} setDraft={setDraft} />}
        {step === 3 && (
          <div className="vault-capture">
            <Pad state={busy ? 'busy' : 'idle'} disabled={busy || !ready || !slot} onClick={submit} label="Scan the finger to enroll" />
            <div>
              <h3>{form.full_name}</h3>
              <p className="muted">{[form.emp_code, form.blood_group && `blood ${form.blood_group}`].filter(Boolean).join(' · ')}</p>
              <label className="slot-field">
                Sensor slot
                <input type="number" min={1} value={slot || ''} disabled={busy}
                  onChange={(e) => setForm({ ...form, fp_id: parseInt(e.target.value, 10) || 0 })} />
              </label>
              <p className="vault-msg" aria-live="polite">
                {busy ? msg || 'Starting the sensor…' : 'Tap the print. The sensor asks for the same finger twice.'}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="vault-nav">
        {step > 0 && <button type="button" className="secondary" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
        {step < 3 && <button type="submit" disabled={!canNext}>Next</button>}
      </div>
    </form>
  )
}

// ------------------------------------------------ CV and certificates (enroll step)

interface Attached { name: string; url?: string }
interface Draft {
  education: string; years: string; skills: string; jobs: string; salary: string
  cvFile?: Attached
  certs: { title: string; issuer: string; year: string; file?: Attached }[]
}
const EMPTY_DRAFT: Draft = { education: '', years: '', skills: '', jobs: '', salary: '', certs: [] }

/** Keep a small file's contents so it can be opened again; bigger ones keep only the name. */
function readFile(file: File): Promise<Attached> {
  if (file.size > MAX_FILE_KB * 1024) return Promise.resolve({ name: file.name })
  return new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve({ name: file.name, url: String(r.result) })
    r.onerror = () => resolve({ name: file.name })
    r.readAsDataURL(file)
  })
}

/** The draft as a Profile. Everything entered by hand starts as "Pending" until someone checks it. */
function buildProfile(d: Draft, form: NewPerson): Profile {
  const jobs: Job[] = d.jobs.split('\n').map((l) => l.split(',').map((x) => x.trim())).filter((x) => x[0]).map(([employer, role = '', span = '']) => {
    const [from, to] = span.split(/[-–]/).map((n) => parseInt(n, 10))
    return { employer, role, from: from || 0, to: to || from || 0, check: 'Pending' }
  })
  const certificates: Certificate[] = d.certs.filter((c) => c.title.trim()).map((c) => ({
    title: c.title.trim(), issuer: c.issuer.trim(), year: parseInt(c.year, 10) || 0, check: 'Pending', file: c.file?.name, fileUrl: c.file?.url,
  }))
  return {
    cv: {
      headline: [form.designation, form.department].filter(Boolean).join(' · ') || 'New hire',
      education: d.education.trim(), years: parseInt(d.years, 10) || 0,
      skills: d.skills.split(',').map((x) => x.trim()).filter(Boolean), jobs,
      file: d.cvFile?.name, fileUrl: d.cvFile?.url,
    },
    certificates,
    leave: { casual: 0, sick: 0, earned: 0, unapproved: 0 },
    salary: parseInt(d.salary, 10) || 0,
    joined: new Date().getFullYear(),
  }
}

function CvStep({ draft, setDraft }: { draft: Draft; setDraft: Dispatch<SetStateAction<Draft>> }) {
  const toast = useStore((s) => s.showToast)
  const text = (k: 'education' | 'years' | 'skills' | 'jobs' | 'salary') => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value })
  const setCert = (i: number, patch: Partial<Draft['certs'][number]>) =>
    setDraft({ ...draft, certs: draft.certs.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
  async function attach(file: File | undefined, done: (a: Attached) => void) {
    if (!file) return
    const a = await readFile(file)
    if (!a.url) toast(`${file.name} is over ${MAX_FILE_KB} KB, so only its name is kept.`, 'warn')
    done(a)
  }
  return (
    <div className="vault-fields">
      <p className="note wide">Optional. Everything added here shows as <b>Pending</b> until someone confirms it with the school, employer or issuer.</p>
      <label>Education<input value={draft.education} onChange={text('education')} placeholder="B.Com, 2018" /></label>
      <label>Years of experience<input type="number" min={0} value={draft.years} onChange={text('years')} /></label>
      <label className="wide">Skills (comma separated)<input value={draft.skills} onChange={text('skills')} placeholder="Excel, Forklift, Tally" /></label>
      <label className="wide">Past jobs, one per line: employer, role, years
        <textarea rows={3} value={draft.jobs} onChange={text('jobs')} placeholder={'Bluewater Freight, Loader, 2019-2022\nKestrel Couriers, Driver, 2022-2024'} />
      </label>
      <CvUpload
        onFile={(a) => setDraft((d) => ({ ...d, cvFile: a }))}
        onParsed={(c) => setDraft((d) => ({
          ...d,
          education: c.education || d.education,
          years: c.years !== undefined ? String(c.years) : d.years,
          skills: c.skills.length ? c.skills.join(', ') : d.skills,
          jobs: c.jobs.length ? c.jobs.map((j) => `${j.employer}, ${j.role}, ${j.from}-${j.to}`).join(String.fromCharCode(10)) : d.jobs,
          certs: c.certificates.length ? c.certificates.map((x) => ({ title: x.title, issuer: x.issuer, year: x.year ? String(x.year) : '' })) : d.certs,
        }))}
      />
      {draft.cvFile && <small className="muted wide">Attached: {draft.cvFile.name}</small>}
      <label>Monthly salary (₹)<input type="number" min={0} step={500} value={draft.salary} onChange={text('salary')} /></label>
      <fieldset className="wide">
        <legend>Certificates</legend>
        {draft.certs.map((c, i) => (
          <div key={i} className="cert-row">
            <input aria-label="Certificate title" placeholder="Title" value={c.title} onChange={(e) => setCert(i, { title: e.target.value })} />
            <input aria-label="Issued by" placeholder="Issued by" value={c.issuer} onChange={(e) => setCert(i, { issuer: e.target.value })} />
            <input aria-label="Year" type="number" placeholder="Year" value={c.year} onChange={(e) => setCert(i, { year: e.target.value })} />
            <input aria-label="Certificate file" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void attach(e.target.files?.[0], (a) => setCert(i, { file: a }))} />
            <button type="button" className="secondary small" onClick={() => setDraft({ ...draft, certs: draft.certs.filter((_, j) => j !== i) })}>Remove</button>
          </div>
        ))}
        <button type="button" className="secondary small" onClick={() => setDraft({ ...draft, certs: [...draft.certs, { title: '', issuer: '', year: '' }] })}>Add a certificate</button>
      </fieldset>
    </div>
  )
}

function DbSettings({ onUse, onFail, onBrowser, onClose }: {
  onUse: (d: Db) => void
  onFail: () => void
  onBrowser: () => void
  onClose: () => void
}) {
  const [url, setUrl] = useState(localStorage.getItem('fv_url') ?? '')
  const [key, setKey] = useState(localStorage.getItem('fv_key') ?? '')
  const [error, setError] = useState('')
  const [testing, setTesting] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    setTesting(true)
    try {
      const d = supabaseDb(url, key.trim())
      await d.people() // proves the URL, key and table all work
      localStorage.setItem('fv_url', url.trim())
      localStorage.setItem('fv_key', key.trim())
      onUse(d)
    } catch (err) {
      setError(errText(err))
      onFail()
    } finally {
      setTesting(false)
    }
  }

  return (
    <form className="vault-db" onSubmit={save}>
      <label>Project URL<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" required /></label>
      <label>Anon public key<input value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJ…" required /></label>
      <p className="note">Prototype only: the tables are open to the anon key, so don't store real medical data.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button type="submit" disabled={testing}>{testing ? 'Checking…' : 'Connect'}</button>
        <button type="button" className="secondary" onClick={onBrowser}>Use this browser instead</button>
        <button type="button" className="secondary" onClick={onClose}>Close</button>
      </div>
    </form>
  )
}
