// People: an attendance dashboard for everyone, or one person at a time.
//
// Two filters along the top (who, and over what time) drive everything below.
//   Everyone   -> a summary, four key numbers, one row per person (click to
//                 open them), and how many came in each day.
//   One person -> their summary, four key numbers, a calendar of the days
//                 they came in, a few highlights, and their hours each day.
//
// Data: the real attendance log from the store, or a made-up sample month
// (peopleStats.sampleRecords) so there is something to explore before anyone
// has scanned. The sample is always labelled as such.
import { useMemo, useState, type FocusEvent, type FormEvent, type PointerEvent } from 'react'
import { displayName, useStore } from '../data/store'
import { commandsBlockedReason, sendCommand } from '../data/commands'
import {
  COMPANY, ON_TIME_BY, SAMPLE_DEPT, SAMPLE_PEOPLE, addDays, applySlice, byDate, calendarDays, clockTime, dateKey, hoursText,
  longestStreak, openDates, perPerson, personDays, sampleRecords, startOfDay, totals, type Slice,
} from '../pages/peopleStats'
import ProfilePanel from './ProfilePanel'
import EditPerson, { type EditScope } from './EditPerson'
import { PAID_ALLOWANCE, attention, companyLeave, profileFor, rupees, type Profile } from '../data/profiles'
import { browserDb, loadBrowserPeople, sampleIdOf, type NewPerson, type Person } from '../data/vault'
import './people.css'

type Source = 'sample' | 'live'
// Which view of the dashboard. A demo switch, not a login: it shows what each kind of user would see.
type Role = 'hr' | 'manager' | 'employee'
const BLURB: Record<Role, string> = {
  hr: 'Sees everyone, including pay, leave, background checks and who needs attention. Can edit anyone.',
  manager: 'Sees their own team only: attendance, leave days, CVs and certificates. No salary or pay deductions. Read only.',
  employee: 'Sees only their own days, leave, pay and CV. Can update their own contact details, CV and certificates.',
}
// Access codes: HR0107 (HR), MG0001.. (manager of the Nth department, A-Z), EM0001.. (employee with that id).
// shortcut: checked in the browser only, so it keeps the demo views apart but is not real security; move to a server before real data.
const HR_CODE = 'HR0107'
interface Access { role: Role; team?: string; me?: number }
function parseCode(raw: string, departments: string[], ids: number[]): Access | null {
  const c = raw.trim().toUpperCase()
  if (c === HR_CODE) return { role: 'hr' }
  const m = /^(MG|EM)(\d{4})$/.exec(c)
  if (!m) return null
  const n = Number(m[2])
  if (m[1] === 'MG') return departments[n - 1] ? { role: 'manager', team: departments[n - 1] } : null
  return ids.includes(n) ? { role: 'employee', me: n } : null
}
type PeriodKey = '7' | '14' | '30' | 'all'

const PERIODS: { key: PeriodKey; label: string; phrase: string }[] = [
  { key: '7', label: 'Last week', phrase: 'in the last week' },
  { key: '14', label: 'Last 2 weeks', phrase: 'in the last two weeks' },
  { key: '30', label: 'Last month', phrase: 'in the last month' },
  { key: 'all', label: 'Everything', phrase: 'so far' },
]
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ALL_DAYS = new Set([0, 1, 2, 3, 4, 5, 6])
const PAGE = 25 // roster rows shown at a time

interface Tip { x: number; y: number; value: string; label: string }

const msOf = (key: string) => new Date(key + 'T00:00').getTime()
const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const dayOf = (key: string) => `${DAY_SHORT[new Date(msOf(key)).getDay()]} ${shortDate(msOf(key))}`
const pct = (x: number | null) => (x === null ? '-' : `${Math.round(x * 100)}%`)

export default function People() {
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)

  const liveHasScans = attendance.some((r) => r.type === 'IN')
  const [source, setSource] = useState<Source>(liveHasScans ? 'live' : 'sample')
  const [period, setPeriod] = useState<PeriodKey>('30')
  const [person, setPerson] = useState<number | null>(null) // null = everyone
  const [dept, setDept] = useState('') // sample company only; '' = every department
  const [shown, setShown] = useState(PAGE)
  const [tip, setTip] = useState<Tip | null>(null)
  const [code, setCode] = useState(() => sessionStorage.getItem('fv_code') ?? '')
  const [typed, setTyped] = useState('')
  const [codeError, setCodeError] = useState(false)
  const [editing, setEditing] = useState(false)
  const [edits, setEdits] = useState(0)          // bumped after a save, so the sample company is read again

  // ---------- the data ----------
  const [now] = useState(Date.now) // fixed for the visit, so the sample month stays put
  const records = useMemo(() => (source === 'sample' ? sampleRecords(now) : attendance), [source, attendance, now])
  const allDays = useMemo(() => personDays(records), [records])

  // The made-up company as it is in this browser, so edits made here or on the Demo page show up everywhere.
  const company = useMemo(() => {
    const m = new Map<number, Person>()
    for (const p of loadBrowserPeople()) { const id = sampleIdOf(p); if (id !== null) m.set(id, p) }
    return m
  }, [edits]) // eslint-disable-line react-hooks/exhaustive-deps -- `edits` only says "read the browser again"
  const sample = source === 'sample'
  const departments = useMemo(() => [...new Set([...company.values()].map((p) => p.department).filter(Boolean))].sort(), [company])
  const allIds = useMemo(() => [...company.keys()].sort((a, b) => a - b), [company])
  const access = useMemo(() => parseCode(code, departments, allIds), [code, departments, allIds])
  // Real scans are HR only. Pay, CVs and leave exist for the sample company only.
  const locked = !access || (!sample && access.role !== 'hr')
  const role: Role = access?.role ?? 'employee'
  const effRole: Role = sample ? role : 'hr'
  const myTeam = access?.team ?? ''
  const meId = access?.me ?? allIds[0]
  const nameOf = (id: number) => (sample ? company.get(id)?.full_name ?? SAMPLE_PEOPLE[id] ?? `Person ${id}` : displayName(id, employees, nicknames))
  const deptOf = (id: number) => company.get(id)?.department ?? SAMPLE_DEPT[id]
  const profileOf = (id: number): Profile => company.get(id)?.profile ?? profileFor(id)
  const shownDept = effRole === 'manager' ? myTeam : effRole === 'employee' ? '' : dept
  const ids = useMemo(() => {
    if (sample) return allIds.filter((id) => !shownDept || company.get(id)?.department === shownDept)
    const set = new Set(Object.keys(employees).map(Number))
    for (const d of allDays) set.add(d.id)
    return [...set].sort((a, b) => a - b)
  }, [sample, allIds, company, shownDept, employees, allDays])
  const one = effRole === 'employee' ? (meId ?? null) : person !== null && ids.includes(person) ? person : null
  const leaveSum = useMemo(() => (sample ? companyLeave(ids, profileOf) : null), [sample, ids, company]) // eslint-disable-line react-hooks/exhaustive-deps
  const attn = useMemo(() => (sample && effRole === 'hr' ? attention(ids, profileOf) : null), [sample, effRole, ids, company]) // eslint-disable-line react-hooks/exhaustive-deps
  const canEdit: EditScope | null = !sample || one === null ? null : effRole === 'hr' ? 'hr' : effRole === 'employee' ? 'self' : null

  // The sample ends yesterday; live data runs up to today.
  const lastMs = source === 'sample' ? addDays(startOfDay(now), -1) : startOfDay(now)
  const firstMs = period === 'all'
    ? Math.min(lastMs, ...allDays.map((d) => msOf(d.date)))
    : addDays(lastMs, -(Number(period) - 1))
  const slice: Slice = { from: dateKey(firstMs), to: dateKey(lastMs), weekdays: ALL_DAYS, ids: sample ? new Set(ids) : null }

  const everyone = applySlice(allDays, slice)
  const days = one === null ? everyone : everyone.filter((d) => d.id === one)
  const open = openDates(allDays, slice) // days anyone came in: "the doors were open"
  const openSet = new Set(open)
  const sum = totals(days)
  const rows = perPerson(everyone, ids, open.length)
  const mine = one === null ? null : rows.find((r) => r.id === one)!
  const perDay = byDate(days)
  const phrase = PERIODS.find((p) => p.key === period)!.phrase

  // ---------- hover / focus tooltip ----------
  function tipFor(value: string, label: string) {
    const show = (x: number, y: number) => setTip({ x, y, value, label })
    return {
      tabIndex: 0,
      'aria-label': `${label}: ${value}`,
      onPointerMove: (e: PointerEvent) => show(e.clientX, e.clientY),
      onPointerLeave: () => setTip(null),
      onFocus: (e: FocusEvent<HTMLElement>) => {
        const r = e.currentTarget.getBoundingClientRect()
        show(r.left + r.width / 2, r.top)
      },
      onBlur: () => setTip(null),
    }
  }

  // ---------- the story in a sentence or two ----------
  let story: string
  if (!days.length) {
    story = one === null
      ? 'Nobody came in during this time. Try a longer stretch.'
      : `${nameOf(one)} didn't come in during this time. Try a longer stretch.`
  } else if (one !== null && mine) {
    story = `${nameOf(one)} came in on ${mine.personDays} of the ${open.length} days we were open ${phrase}, `
      + `usually arriving around ${clockTime(mine.avgArrival)}`
      + (mine.avgMinutes ? ` and staying for about ${hoursText(mine.avgMinutes)}.` : '.')
  } else {
    const typical = Math.round(days.length / open.length)
    const star = rows[0]
    story = `On a typical day, ${typical} of ${ids.length} people came in, most of them around ${clockTime(sum.avgArrival)}. `
      + (star.personDays === open.length ? `${nameOf(star.id)} didn't miss a single day.`
        : `${nameOf(star.id)} has the best record, in on ${star.personDays} of ${open.length} days.`)
  }

  // ---------- day by day (open days only) ----------
  const dayMax = one !== null ? 10 * 60 : ids.length || 1
  const dayTicks = one !== null ? [0, 4 * 60, 8 * 60] : [0, Math.round(dayMax / 2), dayMax]
  const tickText = (v: number) => (one !== null ? `${v / 60} h` : String(v))

  // ---------- highlights (one person) ----------
  const highlights: { title: string; value: string; note: string }[] = []
  if (one !== null && days.length && mine) {
    const finished = days.filter((d) => d.minutes > 0)
    const longest = finished.length ? finished.reduce((a, b) => (b.minutes > a.minutes ? b : a)) : null
    const earliest = days.reduce((a, b) => (b.firstIn < a.firstIn ? b : a))
    const run = longestStreak(days, one, open)
    const off = open.length - mine.personDays
    highlights.push(
      { title: 'Earliest morning', value: clockTime(earliest.firstIn), note: dayOf(earliest.date) },
      { title: 'Longest day', value: hoursText(longest?.minutes ?? null), note: longest ? dayOf(longest.date) : 'no finished days yet' },
      { title: 'Longest run', value: `${run} ${run === 1 ? 'day' : 'days'}`, note: 'in a row, without missing one' },
      { title: 'Days off', value: String(off), note: off === 0 ? 'never missed a day!' : 'everyone needs a breather' },
    )
  }

  // ---------- calendar (one person): a row per week ----------
  const cal = calendarDays(firstMs, lastMs)
  const showWeekend = cal.some((c) => (c.dow === 0 || c.dow === 6) && openSet.has(c.date))
  const cols = showWeekend ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5]
  const weeks: (typeof cal[number] | null)[][] = []
  for (const c of cal) {
    const col = cols.indexOf(c.dow)
    if (col < 0) continue
    if (!weeks.length || c.dow === 1) weeks.push(new Array(cols.length).fill(null))
    weeks[weeks.length - 1][col] = c
  }
  const myDay = new Map(days.map((d) => [d.date, d]))

  function unlock(e: FormEvent) {
    e.preventDefault()
    const ok = parseCode(typed, departments, allIds)
    setCodeError(!ok)
    if (!ok) return
    const c = typed.trim().toUpperCase()
    sessionStorage.setItem('fv_code', c)
    setCode(c); setTyped(''); setPerson(null); setEditing(false); setShown(PAGE)
  }
  function lock() { sessionStorage.removeItem('fv_code'); setCode(''); setPerson(null); setEditing(false) }

  if (locked) {
    return (
      <div className="people">
        <section className="people-hero">
          <div className="wrap">
            <div className="kicker">People</div>
            <h1 data-lines>Enter your access code</h1>
            <p className="lead">{access ? 'Real scan data is for HR only. Enter an HR code to see it.' : 'What you see depends on your code: HR sees everyone, managers see their team, employees see themselves.'}</p>
          </div>
        </section>
        <div className="wrap">
          <form className="card role-bar" onSubmit={unlock}>
            <div className="filter">
              <span className="filter-name">Code</span>
              <div className="who">
                <input aria-label="Access code" autoFocus autoComplete="off" placeholder="e.g. HR0107" value={typed} onChange={(e) => { setTyped(e.target.value); setCodeError(false) }} />
                <button className="person on" type="submit">Unlock</button>
                {access && <button className="person" type="button" onClick={lock}>Lock</button>}
                {access && !sample && <button className="person" type="button" onClick={() => setSource('sample')}>Use sample company</button>}
              </div>
            </div>
            {codeError && <p className="error" role="alert">That code isn't right.</p>}
            <p className="role-blurb">Demo codes: <b>HR0107</b> (HR), <b>MG0001</b> to <b>MG{String(departments.length).padStart(4, '0')}</b> (manager of each team, A to Z: {departments.join(', ')}), <b>EM0001</b> up to <b>EM{String(allIds.length).padStart(4, '0')}</b> (each employee). <i>Checked in your browser only, so it is not real security.</i></p>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="people">
      <section className="people-hero">
        <div className="wrap">
          <div className="kicker">People</div>
          <h1 data-lines>{effRole === 'employee' ? 'Your days, leave and pay' : effRole === 'manager' ? `${myTeam}: who came in, and when` : 'Who came in, and when'}</h1>
          <p className="lead">{effRole === 'employee'
            ? 'Your attendance, leave balance and records, in one place.'
            : effRole === 'manager' ? 'See how your team\'s days add up, or pick one person to see their month.'
            : 'See how everyone\'s days add up, or pick one person to see their month.'}</p>
        </div>
      </section>

      <div className="wrap">
        {/* ---------------- who is looking ---------------- */}
        <div className="card role-bar">
          <div className="filter">
            <span className="filter-name">Signed in</span>
            <div className="who">
              <b>{role === 'hr' ? 'HR' : role === 'manager' ? `Manager, ${myTeam}` : `${nameOf(meId)} (${deptOf(meId)})`}</b>
              <button className="person" onClick={lock}>Lock</button>
            </div>
          </div>
          <p className="role-blurb">{BLURB[role]}</p>
        </div>

        {/* ---------------- filters ---------------- */}
        <div className="filters card">
          {effRole !== 'employee' && (
            <div className="filter">
              <span className="filter-name">Who</span>
              <div className="who">
                <button className={one === null ? 'person on' : 'person'} onClick={() => setPerson(null)}>Everyone</button>
                {ids.length > 12 ? (
                  <select aria-label="Pick a person" value={one ?? ''} onChange={(e) => setPerson(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Pick one of {ids.length} people…</option>
                    {ids.map((id) => <option key={id} value={id}>{nameOf(id)}{sample ? ` (${deptOf(id)})` : ''}</option>)}
                  </select>
                ) : ids.map((id) => (
                  <button key={id} className={one === id ? 'person on' : 'person'} onClick={() => setPerson(one === id ? null : id)}>
                    {nameOf(id)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {sample && effRole === 'hr' && (
            <div className="filter">
              <span className="filter-name">Team</span>
              <div className="who">
                <select aria-label="Pick a department" value={dept} onChange={(e) => { setDept(e.target.value); setShown(PAGE) }}>
                  <option value="">All departments</option>
                  {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="filter">
            <span className="filter-name">When</span>
            <div className="seg">
              {PERIODS.map((p) => (
                <button key={p.key} className={period === p.key ? 'on' : ''} onClick={() => setPeriod(p.key)}>{p.label}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="people-note">
          {source === 'sample' ? (
            <>
              <span>This is a <b>made-up month</b> for {COMPANY}, an imaginary company of {Object.keys(SAMPLE_PEOPLE).length} people, so you can try the dashboard.</span>
              <button className="linkish" onClick={() => setSource('live')}>Show real scans instead</button>
            </>
          ) : (
            <>
              <span>Showing <b>real scans</b> from the scanner.</span>
              <button className="linkish" onClick={() => setSource('sample')}>Show the sample month</button>
            </>
          )}
        </div>

        {source === 'live' && !liveHasScans ? (
          <div className="card people-empty">
            <h3>No check-ins yet</h3>
            <p>
              Once someone scans in on <a href="#/demo">See how it works</a>, their days will start filling in here.
              Until then, the sample month shows what it will look like.
            </p>
            <button onClick={() => setSource('sample')}>Show the sample month</button>
          </div>
        ) : (
          <>
            {/* ---------------- summary ---------------- */}
            <div className="summary">
              {one !== null && (
                <div className="summary-who">
                  <span className="avatar-lg">{nameOf(one).slice(0, 1)}</span>
                  <div>
                    <h2>{nameOf(one)}</h2>
                    {effRole !== 'employee' && <button className="linkish" onClick={() => { setPerson(null); setEditing(false) }}>← Back to everyone</button>}
                  </div>
                </div>
              )}
              <p className="people-story">{story}</p>
            </div>

            <div className="kpis">
              <Kpi
                label={one !== null ? 'Days in' : 'In on a typical day'}
                value={one !== null ? String(mine?.personDays ?? 0) : open.length ? (days.length / open.length).toFixed(1) : '0'}
                small={one !== null ? `of ${open.length}` : `of ${ids.length}`}
              />
              <Kpi label={one !== null ? 'Usually arrives' : 'Usual arrival'} value={clockTime(sum.avgArrival)} />
              <Kpi label="Average day" value={hoursText(sum.avgMinutes)} />
              <Kpi label={`Mornings in by ${clockTime(ON_TIME_BY)}`} value={pct(sum.onTimeShare)} />
            </div>

            {leaveSum && one === null && (
              <div className="card block">
                <div className="block-head">
                  <h3>Leave and pay</h3>
                  <span className="muted">This year so far. {PAID_ALLOWANCE} paid days each; days past that, or not approved, are unpaid.</span>
                </div>
                <div className="kpis">
                  <Kpi label="Average days off" value={leaveSum.avgTaken.toFixed(1)} small="per person" />
                  <Kpi label="Over the paid allowance" value={String(leaveSum.over)} small={`of ${leaveSum.people}`} />
                  {effRole === 'hr' && <Kpi label="Salary to deduct" value={rupees(leaveSum.total)} />}
                  <Kpi label="Paid days a year" value={String(PAID_ALLOWANCE)} />
                </div>
                <p className="muted">Open anyone to see their CV, certificates, leave{effRole === 'hr' ? ' and whether their pay is cut' : ''}.</p>
              </div>
            )}

            {attn && one === null && (
              <div className="card block">
                <div className="block-head">
                  <h3>Needs HR's attention</h3>
                  <span className="muted">Click a name to open their file.</span>
                </div>
                <div className="attn">
                  <div>
                    <h5>Biggest pay deductions</h5>
                    {attn.deductions.length === 0 ? <p className="muted">None.</p> : (
                      <ol>{attn.deductions.map((d) => (
                        <li key={d.id}><button className="linkish" onClick={() => setPerson(d.id)}>{nameOf(d.id)}</button>
                          <span>{rupees(d.amount)} <small>for {d.days} unpaid {d.days === 1 ? 'day' : 'days'}</small></span></li>
                      ))}</ol>
                    )}
                  </div>
                  <div>
                    <h5>Checks that could not be verified</h5>
                    {attn.flagged.length === 0 ? <p className="muted">None.</p> : (
                      <ol>{attn.flagged.map((d) => (
                        <li key={d.id}><button className="linkish" onClick={() => setPerson(d.id)}>{nameOf(d.id)}</button>
                          <span>{d.count} <small>{d.count === 1 ? 'item' : 'items'}</small></span></li>
                      ))}</ol>
                    )}
                  </div>
                </div>
              </div>
            )}

            {one === null ? (
              /* ---------------- everyone: one row per person ---------------- */
              <div className="card block">
                <div className="block-head">
                  <h3>Everyone's attendance</h3>
                  <span className="muted">Most days first. Click someone to see their month.</span>
                </div>
                <ol className="roster">
                  {rows.slice(0, shown).map((r) => (
                    <li key={r.id}>
                      <button className="roster-row" onClick={() => setPerson(r.id)}>
                        <span className="roster-name">
                          <span className="avatar-sm">{nameOf(r.id).slice(0, 1)}</span>
                          {nameOf(r.id)}
                          {sample && <small className="roster-dept">{deptOf(r.id)}</small>}
                        </span>
                        <span className="roster-days">
                          <span className="track"><span className="fill" style={{ width: `${(r.rate ?? 0) * 100}%` }} /></span>
                          <span className="roster-count"><b>{r.personDays}</b> of {open.length} days</span>
                        </span>
                        <span className="roster-stat"><small>Arrives</small>{clockTime(r.avgArrival)}</span>
                        <span className="roster-stat"><small>Average day</small>{hoursText(r.avgMinutes)}</span>
                        <span className="chev" aria-hidden="true">›</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {rows.length > shown && (
                  <button className="linkish more" onClick={() => setShown(shown + PAGE)}>
                    Show {Math.min(PAGE, rows.length - shown)} more ({rows.length - shown} not shown)
                  </button>
                )}
              </div>
            ) : (
              /* ---------------- one person: calendar and highlights ---------------- */
              <div className="person-grid">
                <div className="card block">
                  <div className="block-head">
                    <h3>{effRole === 'employee' ? 'Your calendar' : `${nameOf(one)}'s calendar`}</h3>
                    <span className="cal-legend">
                      <span><i className="k in" />came in</span>
                      <span><i className="k off" />day off</span>
                      <span><i className="k closed" />closed</span>
                    </span>
                  </div>
                  <div className="cal" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
                    {cols.map((dow) => <span key={dow} className="cal-head">{DAY_SHORT[dow]}</span>)}
                    {weeks.flat().map((c, i) => {
                      if (!c) return <span key={`b${i}`} className="cal-day blank" />
                      const d = myDay.get(c.date)
                      const state = d ? 'in' : openSet.has(c.date) ? 'off' : 'closed'
                      const dateText = new Date(c.ms).getDate() === 1 || i < cols.length ? shortDate(c.ms) : String(new Date(c.ms).getDate())
                      return (
                        <span
                          key={c.date}
                          className={`cal-day ${state}`}
                          {...tipFor(
                            d ? `in at ${clockTime(d.firstIn)}${d.minutes ? `, ${hoursText(d.minutes)}` : ''}` : state === 'off' ? 'day off' : 'closed',
                            dayOf(c.date),
                          )}
                        >
                          <span className="cal-date">{dateText}</span>
                          {d && <span className="cal-time">{clockTime(d.firstIn).replace(' am', '')}</span>}
                          {state === 'off' && <span className="cal-time">off</span>}
                        </span>
                      )
                    })}
                  </div>
                </div>

                <div className="card block">
                  <div className="block-head"><h3>Highlights</h3></div>
                  <ul className="facts">
                    {highlights.map((h) => (
                      <li key={h.title}>
                        <span className="fact-title">{h.title}</span>
                        <span className="fact-value">{h.value}</span>
                        <span className="fact-note">{h.note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {sample && one !== null && (
              <div className="card block">
                <div className="block-head">
                  <h3>{effRole === 'employee' ? 'Your file' : `${nameOf(one)}'s file`}</h3>
                  <span className="muted">{deptOf(one)} · CV, certificates, {effRole === 'manager' ? 'background checks and leave' : 'background checks, leave and pay'}</span>
                  {canEdit && !editing && <button className="secondary small" onClick={() => setEditing(true)}>Edit details</button>}
                </div>
                {editing && canEdit && company.get(one) ? (
                  <EditPerson
                    key={one}
                    person={company.get(one)!}
                    scope={canEdit}
                    onCancel={() => setEditing(false)}
                    onSave={async (patch: Partial<NewPerson>) => {
                      await browserDb().update(company.get(one)!.id, patch)
                      setEditing(false)
                      setEdits((n) => n + 1)
                    }}
                  />
                ) : (
                  <ProfilePanel profile={profileOf(one)} name={nameOf(one)} showPay={effRole !== 'manager'} />
                )}
              </div>
            )}

            {/* ---------------- day by day ---------------- */}
            <div className="card block">
              <div className="block-head">
                <h3>{one !== null ? 'Hours each day' : 'How many came in each day'}</h3>
                <span className="muted">Only days the doors were open. Hover a bar for details.</span>
              </div>
              <div className="col-chart">
                <div className="axis">
                  {dayTicks.map((t) => (
                    <div key={t} className="tick" style={{ bottom: `${(t / dayMax) * 100}%` }}>
                      <span>{tickText(t)}</span>
                    </div>
                  ))}
                </div>
                <div className="cols">
                  {open.map((date) => {
                    const v = perDay.get(date)
                    const value = one !== null ? (v?.minutes ?? 0) : (v?.people ?? 0)
                    const text = one !== null
                      ? (v ? (v.minutes ? hoursText(v.minutes) : 'still inside') : 'day off')
                      : `${value} of ${ids.length} came in`
                    return (
                      <div key={date} className="col-slot" {...tipFor(text, dayOf(date))}>
                        <div className="col" style={{ height: `${Math.min(100, (value / dayMax) * 100)}%` }} />
                      </div>
                    )
                  })}
                </div>
              </div>
              <div className="col-labels">
                {open.map((date, i) => {
                  const newWeek = i === 0 || new Date(msOf(date)).getDay() < new Date(msOf(open[i - 1])).getDay()
                  return <span key={date}>{newWeek ? shortDate(msOf(date)) : ''}</span>
                })}
              </div>
            </div>
          </>
        )}

        {source === 'live' && ids.length > 0 && <Rename ids={ids} />}
      </div>

      {tip && (
        <div className="chart-tip" style={{ left: tip.x, top: tip.y }} role="status">
          <b>{tip.value}</b>
          <span>{tip.label}</span>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, small }: { label: string; value: string; small?: string }) {
  return (
    <div className="kpi">
      <div className="kpi-value">
        {value}
        {small && <small> {small}</small>}
      </div>
      <div className="kpi-label">{label}</div>
    </div>
  )
}

/** Friendly names for the people the scanner knows (saved in this browser only). */
function Rename({ ids }: { ids: number[] }) {
  const employees = useStore((s) => s.employees)
  const nicknames = useStore((s) => s.nicknames)
  useStore((s) => s.protectedSeen) // re-render when the device starts taking commands
  useStore((s) => s.connection)
  const blocked = commandsBlockedReason()

  return (
    <details className="card rename">
      <summary>Give someone a friendlier name</summary>
      <p className="muted">
        The scanner only knows people by number. Names you type here are kept in this browser and used everywhere on
        the site.
      </p>
      <div className="rename-grid">
        {ids.map((id) => (
          <label key={id}>
            <span>#{id} {employees[id]?.admin ? '(in charge)' : ''}</span>
            {/* key: rebuild the box when the saved name changes elsewhere */}
            <NicknameInput key={nicknames[id] ?? ''} id={id} saved={nicknames[id] ?? ''} placeholder={displayName(id, employees, {})} />
          </label>
        ))}
      </div>
      <button className="secondary" disabled={blocked !== null} title={blocked ?? ''} onClick={() => sendCommand('l')}>
        Ask the scanner for its latest list
      </button>
    </details>
  )
}

/** Text box that saves the name when you press Enter or leave the box. */
function NicknameInput({ id, saved, placeholder }: { id: number; saved: string; placeholder: string }) {
  const setNickname = useStore((s) => s.setNickname)
  const [draft, setDraft] = useState(saved)
  return (
    <input
      value={draft}
      placeholder={placeholder}
      maxLength={30}
      onChange={(ev) => setDraft(ev.target.value)}
      onBlur={() => setNickname(id, draft)}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur()
      }}
    />
  )
}
