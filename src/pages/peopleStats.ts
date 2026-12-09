// Numbers behind the People dashboard. Pure functions (no React), tested in
// peopleStats.test.ts.
//
// The attendance log is a list of IN / OUT scans. Here it becomes "person-days":
// one row per person per day they came in, with when they first arrived and
// how long they stayed (completed IN -> OUT visits only).
import type { AttendanceRecord } from '../types/employee'

export const DAY_MS = 24 * 60 * 60 * 1000
/** Arriving at or before 9:30 counts as on time. */
export const ON_TIME_BY = 9 * 60 + 30

export interface PersonDay {
  id: number
  date: string     // "2026-12-07", local time
  dow: number      // 0 = Sunday ... 6 = Saturday
  firstIn: number  // minutes after midnight of the first IN that day
  minutes: number  // time inside, completed visits only
}

/** "2026-12-07" for a time in ms (local calendar day). */
export function dateKey(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Midnight (local) of the day that `ms` falls on. */
export function startOfDay(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Add whole calendar days (safe across daylight-saving changes). */
export function addDays(ms: number, days: number): number {
  const d = new Date(ms)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

function minuteOfDay(ms: number): number {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

/** One row per person per day they scanned IN. */
export function personDays(records: AttendanceRecord[]): PersonDay[] {
  const byId = new Map<number, AttendanceRecord[]>()
  for (const r of records) {
    if (r.employeeId === null || (r.type !== 'IN' && r.type !== 'OUT')) continue
    const list = byId.get(r.employeeId) ?? []
    list.push(r)
    byId.set(r.employeeId, list)
  }

  const days = new Map<string, PersonDay>()
  for (const [id, list] of byId) {
    list.sort((a, b) => a.receivedAt - b.receivedAt)
    let open: { at: number; key: string } | null = null
    for (const r of list) {
      if (r.type === 'IN') {
        const date = dateKey(r.receivedAt)
        const key = `${id}|${date}`
        if (!days.has(key)) {
          days.set(key, { id, date, dow: new Date(r.receivedAt).getDay(), firstIn: minuteOfDay(r.receivedAt), minutes: 0 })
        }
        open = { at: r.receivedAt, key }
      } else if (open) {
        days.get(open.key)!.minutes += Math.round((r.receivedAt - open.at) / 60000)
        open = null
      }
    }
  }
  return [...days.values()]
}

// ------------------------------ slicing -----------------------------------

export interface Slice {
  from: string            // first date included
  to: string              // last date included
  weekdays: Set<number>   // which days of the week count
  ids: Set<number> | null // null = everyone
}

export interface CalendarDay { date: string; dow: number; ms: number }

/** Every calendar day from `fromMs` to `toMs` (both midnights), oldest first. */
export function calendarDays(fromMs: number, toMs: number): CalendarDay[] {
  const out: CalendarDay[] = []
  for (let ms = startOfDay(fromMs); ms <= toMs; ms = addDays(ms, 1)) {
    out.push({ date: dateKey(ms), dow: new Date(ms).getDay(), ms })
  }
  return out
}

/** Person-days inside the slice's dates, weekdays and people. */
export function applySlice(all: PersonDay[], s: Slice): PersonDay[] {
  return all.filter(
    (d) => d.date >= s.from && d.date <= s.to && s.weekdays.has(d.dow) && (s.ids === null || s.ids.has(d.id)),
  )
}

/**
 * Days the place was open: anyone at all came in (whoever is selected).
 * Used as "out of how many days", so weekends and holidays don't count
 * against anybody.
 */
export function openDates(all: PersonDay[], s: Slice): string[] {
  const set = new Set<string>()
  for (const d of all) if (d.date >= s.from && d.date <= s.to && s.weekdays.has(d.dow)) set.add(d.date)
  return [...set].sort()
}

// ------------------------------ summaries ---------------------------------

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export interface Totals {
  personDays: number
  avgArrival: number | null  // minutes after midnight
  avgMinutes: number | null  // per day, days with a completed visit only
  onTimeShare: number | null // 0..1
}

export function totals(days: PersonDay[]): Totals {
  const finished = days.filter((d) => d.minutes > 0)
  return {
    personDays: days.length,
    avgArrival: mean(days.map((d) => d.firstIn)),
    avgMinutes: mean(finished.map((d) => d.minutes)),
    onTimeShare: days.length ? days.filter((d) => d.firstIn <= ON_TIME_BY).length / days.length : null,
  }
}

export interface PersonRow extends Totals {
  id: number
  rate: number | null // share of open days they came in
}

/** One row per person, most days first. */
export function perPerson(days: PersonDay[], ids: number[], openDayCount: number): PersonRow[] {
  return ids
    .map((id) => {
      const mine = days.filter((d) => d.id === id)
      return { id, ...totals(mine), rate: openDayCount ? mine.length / openDayCount : null }
    })
    .sort((a, b) => b.personDays - a.personDays || a.id - b.id)
}

/** For each date: how many people came in and their total minutes. */
export function byDate(days: PersonDay[]): Map<string, { people: number; minutes: number }> {
  const m = new Map<string, { people: number; minutes: number }>()
  for (const d of days) {
    const v = m.get(d.date) ?? { people: 0, minutes: 0 }
    v.people++
    v.minutes += d.minutes
    m.set(d.date, v)
  }
  return m
}

/** Arrival times counted into `binMinutes`-wide bins from `start` to `end`. */
export function arrivalBins(days: PersonDay[], start: number, end: number, binMinutes: number) {
  const bins: { from: number; count: number }[] = []
  for (let t = start; t < end; t += binMinutes) bins.push({ from: t, count: 0 })
  for (const d of days) {
    const i = Math.min(bins.length - 1, Math.max(0, Math.floor((d.firstIn - start) / binMinutes)))
    bins[i].count++ // very early / very late arrivals land in the first / last bin
  }
  return bins
}

/** Most open days in a row that this person came in. */
export function longestStreak(days: PersonDay[], id: number, open: string[]): number {
  const mine = new Set(days.filter((d) => d.id === id).map((d) => d.date))
  let best = 0
  let run = 0
  for (const date of open) {
    run = mine.has(date) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

// ------------------------------ wording -----------------------------------

/** 545 -> "9:05 am" */
export function clockTime(minutes: number | null): string {
  if (minutes === null) return '-'
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`
}

/** 490 -> "8 h 10 min" */
export function hoursText(minutes: number | null): string {
  if (minutes === null) return '-'
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  return h ? `${h} h ${m % 60} min` : `${m} min`
}

// ------------------------------ sample month ------------------------------

// A made-up company, so the dashboard has something to show before anyone has
// scanned. Always labelled as sample data on screen. Everything is seeded, so
// the same people and habits appear on every visit.
export const COMPANY = 'Northwind Logistics'

//   department, headcount, show-up chance, usual arrival (min), wobble (min), usual stay (min)
const DEPARTMENTS_DEF: [string, number, number, number, number, number][] = [
  ['Warehouse', 80, 0.9, 7 * 60 + 35, 12, 8 * 60 + 30],
  ['Operations', 75, 0.92, 8 * 60 + 50, 14, 8 * 60 + 20],
  ['Sales', 45, 0.86, 9 * 60 + 15, 22, 8 * 60],
  ['Engineering', 42, 0.9, 9 * 60 + 25, 25, 8 * 60 + 40],
  ['Customer Support', 32, 0.93, 8 * 60 + 55, 10, 8 * 60 + 10],
  ['Maintenance', 18, 0.91, 8 * 60 + 5, 12, 8 * 60 + 30],
  ['Finance', 12, 0.95, 9 * 60, 12, 8 * 60 + 15],
  ['HR', 8, 0.96, 9 * 60 + 5, 10, 8 * 60 + 10],
]
export const DEPARTMENTS = DEPARTMENTS_DEF.map((d) => d[0])

export const FIRST_NAMES = ['Aarav', 'Aditi', 'Aisha', 'Ajay', 'Akash', 'Amit', 'Ananya', 'Anil', 'Anjali', 'Arjun', 'Asha', 'Ayaan', 'Deepak', 'Divya', 'Farah', 'Gaurav', 'Harsh', 'Ishaan', 'Isha', 'Imran', 'Jaya', 'Kabir', 'Kavya', 'Kiran', 'Krishna', 'Lakshmi', 'Manish', 'Meera', 'Mohan', 'Nandini', 'Neha', 'Nikhil', 'Pooja', 'Pranav', 'Priya', 'Rahul', 'Rajesh', 'Rekha', 'Rohan', 'Sana', 'Sanjay', 'Shreya', 'Siddharth', 'Sneha', 'Sunita', 'Suresh', 'Tanvi', 'Uma', 'Varun', 'Vikram', 'Yash', 'Zoya']
const LAST = ['Agarwal', 'Bhat', 'Chavan', 'Desai', 'Deshmukh', 'Fernandes', 'Gupta', 'Iyer', 'Jadhav', 'Joshi', 'Kapoor', 'Khan', 'Kulkarni', 'Mehta', 'Menon', 'Mishra', 'More', 'Nair', 'Naik', 'Patel', 'Pawar', 'Rao', 'Reddy', 'Saxena', 'Shaikh', 'Sharma', 'Shetty', 'Singh', 'Sinha', 'Thakur', 'Verma', 'Yadav']

/** Small seeded random generator, so the sample is the same on every visit. */
export function seeded(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Habit { show: number; arrive: number; spread: number; stay: number }

// Everyone gets their own habits, a little different from their department's.
const people = (() => {
  const rand = seeded(424242)
  const names: Record<number, string> = {}
  const dept: Record<number, string> = {}
  const habits: Habit[] = []
  const showRate: Record<number, number> = {}
  const used = new Set<string>()
  let id = 0
  for (const [name, count, show, arrive, spread, stay] of DEPARTMENTS_DEF) {
    for (let n = 0; n < count; n++) {
      let full: string
      do full = `${FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`
      while (used.has(full))
      used.add(full)
      id++
      names[id] = full
      dept[id] = name
      const myShow = Math.min(0.99, Math.max(0.55, show + (rand() - 0.5) * 0.2))
      showRate[id] = myShow
      habits.push({
        show: myShow,
        arrive: arrive + (rand() - 0.5) * 40,
        spread: spread * (0.6 + rand() * 0.8),
        stay: stay + (rand() - 0.5) * 60,
      })
    }
  }
  return { names, dept, habits, showRate }
})()

export const SAMPLE_PEOPLE: Record<number, string> = people.names
export const SAMPLE_DEPT: Record<number, string> = people.dept
/** How often each person comes in (0..1); the leave figures are built from it. */
export const SAMPLE_SHOW: Record<number, number> = people.showRate

/** Six weeks of IN / OUT scans for the whole company, ending yesterday (weekdays only). */
export function sampleRecords(now: number, weeks = 6): AttendanceRecord[] {
  const rand = seeded(20261207)
  const wobble = (size: number) => (rand() + rand() + rand() - 1.5) * size * 1.4 // soft bell curve
  const out: AttendanceRecord[] = []
  const today = startOfDay(now)
  let seq = 1
  for (let back = weeks * 7; back >= 1; back--) {
    const day = addDays(today, -back)
    const dow = new Date(day).getDay()
    if (dow === 0 || dow === 6) continue // closed at weekends
    people.habits.forEach(({ show, arrive, spread, stay }, i) => {
      if (rand() > show) return // a day off
      const id = i + 1
      const inMin = Math.round(arrive + wobble(spread))
      const stayMin = Math.round(stay + wobble(25))
      const inAt = day + inMin * 60000
      out.push({ seq: seq++, receivedAt: inAt, type: 'IN', employeeId: id, confidence: 120, detail: '' })
      out.push({ seq: seq++, receivedAt: inAt + stayMin * 60000, type: 'OUT', employeeId: id, confidence: 120, detail: '' })
    })
  }
  return out
}
