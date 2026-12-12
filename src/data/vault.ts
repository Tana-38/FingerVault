// The emergency vault behind the "See it work" page.
//
// Two halves, each with a real and a practice version:
//   Sensor: the Arduino + R307S over USB (Web Serial, 9600 baud), or a
//           simulated sensor so the page works with no hardware.
//   Db:     Supabase (its REST API, so no extra library), or this browser's
//           localStorage.
//
// Arduino protocol (one line each way):
//   sends    PING  INFO  VERIFY  ENROLL:<id>  DELETE:<id>  EMPTY
//   replies  OK:...  ERR:...  MATCH:<id>:<score>:<IN|OUT>  NOMATCH  INFO:<cap>:<count>:<level>
//            (first tap of a finger is IN, the next is OUT, then IN again)
//   anytime  MSG:<text>  READY:<cap>  PONG  BTN:<0-3>
import { LineSplitter } from './WebSerialSource'
import { profileFor, type Profile } from './profiles'
import { FIRST_NAMES, SAMPLE_DEPT, SAMPLE_PEOPLE as SAMPLE_COMPANY, seeded } from '../pages/peopleStats'

export interface Person {
  id: string | number
  fp_id: number
  emp_code: string
  full_name: string
  department: string
  designation: string
  phone: string
  blood_group: string
  allergies: string
  medical_conditions: string
  emergency_contact_name: string
  emergency_contact_phone: string
  /** CV, certificates, leave and pay. Kept in this browser only: the Supabase table has no columns for it. */
  profile?: Profile
  /** 'supabase' = copied from the user's real database, as opposed to the made-up company. */
  origin?: 'supabase'
}
export type NewPerson = Omit<Person, 'id'>

export interface AccessLog {
  id: string | number
  created_at: string
  fp_id: number | null
  result: 'MATCH' | 'NOMATCH'
  confidence: number | null
  name: string | null
}

// ------------------------------------------------------------------ sensor

export interface SensorEvents {
  onMsg(text: string): void    // live instruction, e.g. "Place finger"
  onReady(capacity: number): void
  onButton(n: number): void    // a breadboard button was pressed
  onTraffic(line: string): void // every line in and out, for the raw view
  onClose(): void
}

export interface Sensor {
  readonly kind: 'arduino' | 'practice'
  send(cmd: string): Promise<string>
  close(): void
}

const REPLY = /^(OK:|ERR:|MATCH:|NOMATCH|INFO:)/
const TIMEOUT_MS = 60000 // enrolling waits for two finger presses

/** What one line from the Arduino means. Pure, so it can be tested. */
export function classify(line: string):
  | { kind: 'msg'; text: string }
  | { kind: 'ready'; capacity: number }
  | { kind: 'button'; n: number }
  | { kind: 'reply'; text: string }
  | null {
  const l = line.trim()
  if (l.startsWith('MSG:')) return { kind: 'msg', text: l.slice(4) }
  if (l.startsWith('READY:')) return { kind: 'ready', capacity: +l.slice(6) || 0 }
  if (l === 'PONG') return { kind: 'ready', capacity: 0 }
  if (l.startsWith('BTN:')) return { kind: 'button', n: +l.slice(4) }
  if (REPLY.test(l)) return { kind: 'reply', text: l }
  return null
}

export class SerialSensor implements Sensor {
  readonly kind = 'arduino'
  private writer: WritableStreamDefaultWriter<string> | null = null
  private pending: ((reply: string) => void) | null = null
  private ready = false
  private closing = false

  private constructor(private port: SerialPort, private ev: SensorEvents) {}

  /** Asks the user for the port. Must run from a click. Throws on failure. */
  static async open(ev: SensorEvents): Promise<SerialSensor> {
    if (!('serial' in navigator)) throw new Error('Plugging in the Arduino needs Chrome or Edge on a computer.')
    const port = await navigator.serial.requestPort()
    try {
      await port.open({ baudRate: 9600 })
    } catch (e) {
      throw new Error(`Could not open the port (close the Arduino Serial Monitor first). ${(e as Error).message}`, { cause: e })
    }
    const s = new SerialSensor(port, ev)
    const enc = new TextEncoderStream()
    void enc.readable.pipeTo(port.writable!)
    s.writer = enc.writable.getWriter()
    const dec = new TextDecoderStream()
    void port.readable!.pipeTo(dec.writable).catch(() => {})
    void s.read(dec.readable.getReader())
    // Opening the port reboots the Uno; if it never says READY, ask.
    setTimeout(() => { if (!s.ready && s.writer) void s.writer.write('PING\n') }, 3000)
    return s
  }

  private async read(reader: ReadableStreamDefaultReader<string>) {
    const split = new LineSplitter()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        for (const line of split.push(value)) this.handle(line)
      }
    } catch { /* unplugged */ }
    this.writer = null
    if (!this.closing) this.ev.onClose() // only an unplug, not our own close()
  }

  private handle(line: string) {
    if (!line.trim()) return
    this.ev.onTraffic('< ' + line.trim())
    const c = classify(line)
    if (!c) return
    if (c.kind === 'msg') this.ev.onMsg(c.text)
    else if (c.kind === 'button') this.ev.onButton(c.n)
    else if (c.kind === 'ready') {
      if (this.ready && !c.capacity) return
      this.ready = true
      this.ev.onReady(c.capacity)
    } else if (this.pending) {
      const p = this.pending
      this.pending = null
      p(c.text)
    }
  }

  send(cmd: string): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.writer) return reject(new Error('The Arduino is not connected.'))
      if (this.pending) return reject(new Error('The sensor is busy.'))
      this.pending = resolve
      this.ev.onTraffic('> ' + cmd)
      void this.writer.write(cmd + '\n')
      setTimeout(() => {
        if (this.pending === resolve) {
          this.pending = null
          reject(new Error('The sensor did not answer in time.'))
        }
      }, TIMEOUT_MS)
    })
  }

  close() {
    this.closing = true
    this.writer = null
    void this.port.close().catch(() => {})
  }
}

/** Slots on the practice sensor: room for the whole sample company plus new people. */
export const PRACTICE_CAPACITY = 1400
/** The made-up company sits on slots 1001+, so it never clashes with a real sensor's slots (1-999). */
export const SYNTHETIC_SLOT_BASE = 1000
const SLOTS_KEY = 'fv_demo_slots'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A pretend R307S. `finger` is whose finger is "on the glass" for VERIFY. */
export class PracticeSensor implements Sensor {
  readonly kind = 'practice'
  readonly capacity = PRACTICE_CAPACITY
  private finger: number | null = null
  private slots: Set<number>
  private inside = new Set<number>() // like the Uno: everyone starts OUT, so the first tap is IN
  private busy = false

  constructor(private ev: Pick<SensorEvents, 'onMsg' | 'onTraffic'>, private speed = 1) {
    let saved: number[] = SAMPLE_PEOPLE.map((p) => p.fp_id) // the sample company
    try { saved = JSON.parse(localStorage.getItem(SLOTS_KEY) ?? 'null') ?? saved } catch { /* keep sample */ }
    this.slots = new Set(saved)
  }

  /** Practice: know these slots too (people copied in from Supabase have prints the sensor should recognise). */
  adopt(slots: number[]) { for (const x of slots) this.slots.add(x) }

  /** Practice: put this slot's finger on the glass (null = a stranger). */
  touch(slot: number | null) { this.finger = slot }

  private save() { localStorage.setItem(SLOTS_KEY, JSON.stringify([...this.slots])) }
  private async say(text: string, ms: number) {
    this.ev.onMsg(text)
    this.ev.onTraffic('< MSG:' + text)
    await wait(ms * this.speed)
  }

  async send(cmd: string): Promise<string> {
    if (this.busy) throw new Error('The sensor is busy.')
    this.busy = true
    this.ev.onTraffic('> ' + cmd)
    try {
      const reply = await this.run(cmd)
      this.ev.onTraffic('< ' + reply)
      return reply
    } finally { this.busy = false }
  }

  private async run(cmd: string): Promise<string> {
    const [name, arg] = cmd.split(':')
    const id = Number(arg)
    if (name === 'VERIFY') {
      await this.say('Place your finger on the sensor', 1100)
      await this.say('Reading the print...', 700)
      if (this.finger !== null && this.slots.has(this.finger)) {
        const goingIn = !this.inside.delete(this.finger) // delete() is true when they were inside
        if (goingIn) this.inside.add(this.finger)
        return `MATCH:${this.finger}:${80 + Math.floor(Math.random() * 120)}:${goingIn ? 'IN' : 'OUT'}`
      }
      return 'NOMATCH'
    }
    if (name === 'ENROLL') {
      if (this.slots.has(id)) return `ERR:ENROLL:slot ${id} is already used`
      await this.say('Place your finger on the sensor', 1000)
      await this.say('Lift your finger', 800)
      await this.say('Place the same finger again', 1000)
      await this.say('Prints match, saving...', 600)
      this.slots.add(id)
      this.save()
      return `OK:ENROLL:${id}`
    }
    if (name === 'DELETE') { this.slots.delete(id); this.inside.delete(id); this.save(); return `OK:DELETE:${id}` }
    if (name === 'EMPTY') { this.slots.clear(); this.inside.clear(); this.save(); return 'OK:EMPTY' }
    if (name === 'INFO') return `INFO:${this.capacity}:${this.slots.size}:3`
    return 'ERR:UNKNOWN'
  }

  close() {}
}

// ---------------------------------------------------------------- database

export interface Db {
  readonly kind: 'supabase' | 'browser'
  people(): Promise<Person[]>
  add(p: NewPerson): Promise<void>
  remove(id: Person['id']): Promise<void>
  update(id: Person['id'], patch: Partial<NewPerson>): Promise<void>
  logs(): Promise<AccessLog[]>
  log(entry: { fp_id: number | null; employee_id: Person['id'] | null; result: AccessLog['result']; confidence: number | null }): Promise<void>
}

/** Supabase through its REST API. The tables match the prototype's. */
export function supabaseDb(url: string, key: string): Db {
  if (!/^https:\/\/[^/\s]+$/.test(url.trim().replace(/\/$/, ''))) throw new Error('The project URL should look like https://xxxx.supabase.co')
  const base = url.trim().replace(/\/$/, '') + '/rest/v1/'
  async function call(path: string, init: RequestInit = {}) {
    const r = await fetch(base + path, {
      ...init,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) },
    })
    const text = await r.text()
    const body = text ? JSON.parse(text) : null
    if (!r.ok) throw new Error(body?.message ?? `Database error ${r.status}`)
    return body
  }
  const row = (id: Person['id']) => `employees?id=eq.${encodeURIComponent(String(id))}`
  // The table has no columns for CV, leave or pay, so those stay in this browser, keyed by the person's id.
  const profiles = () => load<Record<string, Profile>>(PROFILES_KEY, {})
  const setProfile = (id: Person['id'], p: Profile | undefined) => {
    const all = profiles()
    if (p) all[String(id)] = p
    else delete all[String(id)]
    localStorage.setItem(PROFILES_KEY, JSON.stringify(all))
  }
  return {
    kind: 'supabase',
    people: async () => {
      const rows: Person[] = await call('employees?select=*&order=fp_id')
      const all = profiles()
      const people = rows.map((r) => ({ ...r, profile: all[String(r.id)] }))
      // Keep a copy, so these people can still be shown when only the Arduino is connected.
      localStorage.setItem(REAL_KEY, JSON.stringify(people.map((p) => ({ ...p, origin: 'supabase' }))))
      return people
    },
    add: async ({ profile, ...basic }) => {
      const made = await call('employees', { method: 'POST', body: JSON.stringify(basic), headers: { Prefer: 'return=representation' } })
      if (profile && made?.[0]?.id !== undefined) setProfile(made[0].id, profile)
    },
    update: async (id, { profile, ...basic }) => {
      if (Object.keys(basic).length) await call(row(id), { method: 'PATCH', body: JSON.stringify(basic) })
      if (profile) setProfile(id, profile)
    },
    remove: async (id) => { await call(row(id), { method: 'DELETE' }); setProfile(id, undefined) },
    log: (e) => call('access_logs', { method: 'POST', body: JSON.stringify(e) }),
    logs: async () => {
      const rows: (AccessLog & { employees: { full_name: string } | null })[] =
        await call('access_logs?select=*,employees(full_name)&order=created_at.desc&limit=12')
      return rows.map((r) => ({ ...r, name: r.employees?.full_name ?? null }))
    },
  }
}

const PEOPLE_KEY = 'fv_demo_people'
const REAL_KEY = 'fv_real_people'     // a copy of the people in the user's Supabase, refreshed whenever it is read
const PROFILES_KEY = 'fv_profiles'    // CV, leave and pay for Supabase people
const LOGS_KEY = 'fv_demo_logs'

// The same fictional company as the People dashboard (Northwind Logistics), with
// emergency details made up per person. Everyone sits on slot 1000 + their number
// there. Seeded, so it is identical on every visit.
const TITLES: Record<string, string[]> = {
  Warehouse: ['Picker', 'Packer', 'Forklift operator', 'Inventory clerk', 'Shift supervisor'],
  Operations: ['Coordinator', 'Dispatcher', 'Route planner', 'Analyst', 'Operations manager'],
  Sales: ['Account executive', 'Sales associate', 'Business developer', 'Regional manager'],
  Engineering: ['Software engineer', 'QA engineer', 'DevOps engineer', 'Data engineer', 'Engineering manager'],
  'Customer Support': ['Support agent', 'Senior agent', 'Team lead'],
  Maintenance: ['Technician', 'Electrician', 'Mechanic', 'Facilities lead'],
  Finance: ['Accountant', 'Payroll officer', 'Finance analyst'],
  HR: ['HR generalist', 'Recruiter', 'HR manager'],
}
const BLOOD_MIX = ['O+', 'O+', 'O+', 'B+', 'B+', 'B+', 'A+', 'A+', 'AB+', 'O-', 'B-', 'A-', 'AB-']
const ALLERGIES = ['Penicillin', 'Peanuts', 'Dust', 'Shellfish', 'Latex', 'Sulfa drugs', 'Pollen']
const CONDITIONS = ['Asthma (carries an inhaler)', 'Type 2 diabetes', 'Hypertension', 'Epilepsy', 'Type 1 diabetes', 'Heart condition (on medication)']

function buildCompany(): Person[] {
  const rand = seeded(777)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const phone = () => `9${Math.floor(rand() * 9000 + 1000)}${Math.floor(rand() * 9) + 1} ${String(Math.floor(rand() * 100000)).padStart(5, '0')}`
  return Object.keys(SAMPLE_COMPANY).map(Number).map((id) => {
    const full = SAMPLE_COMPANY[id]
    const dept = SAMPLE_DEPT[id]
    const last = full.split(' ')[1]
    return {
      id: `n${id}`, fp_id: SYNTHETIC_SLOT_BASE + id, emp_code: `NW-${String(id).padStart(4, '0')}`, full_name: full,
      department: dept, designation: pick(TITLES[dept]), phone: phone(), blood_group: pick(BLOOD_MIX),
      allergies: rand() < 0.15 ? pick(ALLERGIES) : '', medical_conditions: rand() < 0.1 ? pick(CONDITIONS) : '',
      emergency_contact_name: `${pick(FIRST_NAMES)} ${last}`, emergency_contact_phone: phone(), profile: profileFor(id),
    }
  })
}
export const SAMPLE_PEOPLE: Person[] = buildCompany()

function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}

/** The sample company's own number (the one the People dashboard uses), or null for anyone else. */
export function sampleIdOf(p: Pick<Person, 'id'>): number | null {
  const m = /^n(\d+)$/.exec(String(p.id))
  return m ? +m[1] : null
}

/** Everyone in this browser: the copy of the real Supabase people, then the made-up company and anyone added by hand. */
export function loadBrowserPeople(): Person[] {
  return [...load<Person[]>(REAL_KEY, []), ...load<Person[]>(PEOPLE_KEY, SAMPLE_PEOPLE)].sort((a, b) => a.fp_id - b.fp_id)
}

/** Practice database kept in this browser: the made-up company plus a copy of the real Supabase people, if any. */
export function browserDb(): Db {
  const own = () => load<Person[]>(PEOPLE_KEY, SAMPLE_PEOPLE)
  const real = () => load<Person[]>(REAL_KEY, [])
  const saveOwn = (p: Person[]) => localStorage.setItem(PEOPLE_KEY, JSON.stringify(p))
  const saveReal = (p: Person[]) => localStorage.setItem(REAL_KEY, JSON.stringify(p))
  // Apply to the real copy if the person is in it, otherwise to the rest.
  function change(id: Person['id'], f: (list: Person[]) => Person[]) {
    if (real().some((p) => p.id === id)) saveReal(f(real()))
    else saveOwn(f(own()))
  }
  return {
    kind: 'browser',
    people: async () => loadBrowserPeople(),
    add: async (p) => saveOwn([...own(), { ...p, id: Date.now() }]),
    remove: async (id) => change(id, (l) => l.filter((p) => p.id !== id)),
    update: async (id, patch) => change(id, (l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p))),
    logs: async () => load<AccessLog[]>(LOGS_KEY, []),
    log: async (e) => {
      const name = loadBrowserPeople().find((p) => p.id === e.employee_id)?.full_name ?? null
      const entry: AccessLog = { id: Date.now(), created_at: new Date().toISOString(), fp_id: e.fp_id, result: e.result, confidence: e.confidence, name }
      localStorage.setItem(LOGS_KEY, JSON.stringify([entry, ...load<AccessLog[]>(LOGS_KEY, [])].slice(0, 12)))
    },
  }
}

/** First sensor slot no one uses, or null when the sensor is full. */
export function nextFreeSlot(people: Pick<Person, 'fp_id'>[], capacity: number): number | null {
  const used = new Set(people.map((p) => p.fp_id))
  for (let i = 1; i < (capacity || 128); i++) if (!used.has(i)) return i
  return null
}

/** Clears the practice sensor and database back to the two sample people. */
export function resetPractice() {
  for (const k of [SLOTS_KEY, PEOPLE_KEY, LOGS_KEY]) localStorage.removeItem(k) // the copy of the real people stays
}

/** The slots inside after one scan. The board says IN or OUT, so this never has to guess. */
export function applyScan(inside: number[], slot: number, dir: 'IN' | 'OUT'): number[] {
  const rest = inside.filter((x) => x !== slot)
  return dir === 'IN' ? [...rest, slot] : rest
}
