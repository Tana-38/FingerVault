import { describe, expect, it, beforeEach } from 'vitest'
import { applyScan, classify, nextFreeSlot, PracticeSensor, PRACTICE_CAPACITY, SYNTHETIC_SLOT_BASE, browserDb, supabaseDb, loadBrowserPeople, sampleIdOf, SAMPLE_PEOPLE, type Person } from './vault'

beforeEach(() => {
  const m = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as Storage
})

describe('classify', () => {
  it('sorts Arduino lines', () => {
    expect(classify('MSG:Place finger\r')).toEqual({ kind: 'msg', text: 'Place finger' })
    expect(classify('READY:127')).toEqual({ kind: 'ready', capacity: 127 })
    expect(classify('PONG')).toEqual({ kind: 'ready', capacity: 0 })
    expect(classify('BTN:2')).toEqual({ kind: 'button', n: 2 })
    expect(classify('MATCH:3:142')).toEqual({ kind: 'reply', text: 'MATCH:3:142' })
    expect(classify('NOMATCH')).toEqual({ kind: 'reply', text: 'NOMATCH' })
    expect(classify('debug noise')).toBeNull()
  })
})

describe('nextFreeSlot', () => {
  it('skips used slots and stops at capacity', () => {
    expect(nextFreeSlot([{ fp_id: 1 }, { fp_id: 2 }], 127)).toBe(3)
    expect(nextFreeSlot([{ fp_id: 1 }, { fp_id: 2 }], 3)).toBeNull()
  })
})

describe('sample company', () => {
  it('has 200-500 people with unique slots and codes, all enrolled on the practice sensor', async () => {
    expect(SAMPLE_PEOPLE.length).toBeGreaterThanOrEqual(200)
    expect(SAMPLE_PEOPLE.length).toBeLessThanOrEqual(500)
    expect(new Set(SAMPLE_PEOPLE.map((p) => p.fp_id)).size).toBe(SAMPLE_PEOPLE.length)
    expect(new Set(SAMPLE_PEOPLE.map((p) => p.emp_code)).size).toBe(SAMPLE_PEOPLE.length)
    expect(SAMPLE_PEOPLE.every((p) => p.fp_id < PRACTICE_CAPACITY && p.department && p.blood_group)).toBe(true)
    const s = new PracticeSensor({ onMsg: () => {}, onTraffic: () => {} }, 0)
    s.touch(SAMPLE_PEOPLE[200].fp_id)
    expect(await s.send('VERIFY')).toMatch(new RegExp(`^MATCH:${SAMPLE_PEOPLE[200].fp_id}:`))
  })
})

describe('practice mode', () => {
  const quiet = { onMsg: () => {}, onTraffic: () => {} }

  it('matches only enrolled fingers', async () => {
    const s = new PracticeSensor(quiet, 0)
    const first = SAMPLE_PEOPLE[0].fp_id
    s.touch(first)
    expect(await s.send('VERIFY')).toMatch(new RegExp(`^MATCH:${first}:[0-9]+:IN$`))
    s.touch(450)
    expect(await s.send('VERIFY')).toBe('NOMATCH')
    expect(await s.send('ENROLL:450')).toBe('OK:ENROLL:450')
    expect(await s.send('ENROLL:450')).toMatch(/^ERR:ENROLL/)
    expect(await s.send('VERIFY')).toMatch(/^MATCH:450:/)
    expect(await s.send('DELETE:450')).toBe('OK:DELETE:450')
    expect(await s.send('VERIFY')).toBe('NOMATCH')
  })

  it('first tap is IN, second is OUT, third is IN again, per person', async () => {
    const s = new PracticeSensor(quiet, 0)
    const dir = async (slot: number) => { s.touch(slot); return (await s.send('VERIFY')).split(':')[3] }
    const [a, b] = [SAMPLE_PEOPLE[0].fp_id, SAMPLE_PEOPLE[1].fp_id]
    expect(await dir(a)).toBe('IN')
    expect(await dir(b)).toBe('IN') // someone else is tracked separately
    expect(await dir(a)).toBe('OUT')
    expect(await dir(a)).toBe('IN')
    await s.send(`DELETE:${a}`)
    await s.send(`ENROLL:${a}`)
    expect(await dir(a)).toBe('IN') // a deleted person starts fresh
  })

  it('keeps people and names the log', async () => {
    const db = browserDb()
    expect(await db.people()).toHaveLength(SAMPLE_PEOPLE.length)
    const first = SAMPLE_PEOPLE[0]
    await db.log({ fp_id: first.fp_id, employee_id: first.id, result: 'MATCH', confidence: 120 })
    expect((await db.logs())[0].name).toBe(first.full_name)
    await db.remove(first.id)
    expect((await db.people()).some((p) => p.id === first.id)).toBe(false)
    expect(await db.people()).toHaveLength(SAMPLE_PEOPLE.length - 1)
  })
})

describe('real Supabase people next to the made-up company', () => {
  const real = (id: number, fp: number, name: string): Person => ({
    id, fp_id: fp, emp_code: `R-${id}`, full_name: name, department: 'Lab', designation: 'Student', phone: '', blood_group: 'B+',
    allergies: '', medical_conditions: '', emergency_contact_name: '', emergency_contact_phone: '',
  })
  const mockFetch = (rows: Person[]) => {
    const calls: { url: string; method: string; body?: string; prefer?: string }[] = []
    globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body as string | undefined, prefer: (init.headers as Record<string, string>)?.Prefer })
      const post = init.method === 'POST'
      return { ok: true, text: async () => JSON.stringify(post ? [{ id: 77 }] : init.method ? null : rows) }
    }) as typeof fetch
    return calls
  }

  it('keeps clear of real sensor slots', () => {
    expect(SAMPLE_PEOPLE.every((p) => p.fp_id > SYNTHETIC_SLOT_BASE && p.fp_id < PRACTICE_CAPACITY)).toBe(true)
    expect(sampleIdOf(SAMPLE_PEOPLE[0])).toBe(1)
    expect(sampleIdOf({ id: 77 })).toBeNull()
  })

  it('copies the real people into this browser when Supabase is read, then shows both without it', async () => {
    mockFetch([real(1, 1, 'Viral'), real(2, 2, 'Tana')])
    const people = await supabaseDb('https://x.supabase.co', 'k').people()
    expect(people).toHaveLength(2) // Supabase mode shows only the real ones
    const both = await browserDb().people() // Arduino-only mode
    expect(both).toHaveLength(SAMPLE_PEOPLE.length + 2)
    expect(both.slice(0, 2).map((p) => [p.full_name, p.origin])).toEqual([['Viral', 'supabase'], ['Tana', 'supabase']])
    expect(loadBrowserPeople()).toHaveLength(SAMPLE_PEOPLE.length + 2)
  })

  it('edits and removes a real person or a made-up one in the browser, independently', async () => {
    mockFetch([real(1, 1, 'Viral')])
    await supabaseDb('https://x.supabase.co', 'k').people()
    const db = browserDb()
    await db.update(1, { phone: '99999 00000' })
    await db.update(SAMPLE_PEOPLE[3].id, { full_name: 'Renamed Person' })
    const after = await db.people()
    expect(after.find((p) => p.id === 1)).toMatchObject({ phone: '99999 00000', origin: 'supabase' })
    expect(after.find((p) => p.id === SAMPLE_PEOPLE[3].id)?.full_name).toBe('Renamed Person')
    await db.remove(1)
    expect((await db.people()).some((p) => p.id === 1)).toBe(false)
    expect(await db.people()).toHaveLength(SAMPLE_PEOPLE.length)
  })

  it('saves basic edits to Supabase, and keeps CV, leave and pay only in this browser', async () => {
    const calls = mockFetch([real(5, 5, 'Viral')])
    const db = supabaseDb('https://x.supabase.co', 'k')
    const profile = SAMPLE_PEOPLE[0].profile!
    await db.update(5, { phone: '12345', profile })
    const patch = calls.find((c) => c.method === 'PATCH')!
    expect(patch.url).toContain('employees?id=eq.5')
    expect(JSON.parse(patch.body!)).toEqual({ phone: '12345' }) // no profile sent: the table has no such column
    expect((await db.people())[0].profile).toEqual(profile) // but it is attached again on the way back
    await db.add({ ...real(0, 9, 'New'), profile })
    expect(calls.find((c) => c.method === 'POST')?.prefer).toBe('return=representation')
    expect((JSON.parse(calls.find((c) => c.method === 'POST')!.body!) as Record<string, unknown>).profile).toBeUndefined()
    expect(JSON.parse(localStorage.getItem('fv_profiles')!)['77']).toEqual(profile) // saved under the id Supabase gave back
  })
})

describe('applyScan', () => {
  it('adds on IN, removes on OUT, never duplicates', () => {
    expect(applyScan([], 4, 'IN')).toEqual([4])
    expect(applyScan([4], 4, 'IN')).toEqual([4])
    expect(applyScan([4, 7], 4, 'OUT')).toEqual([7])
    expect(applyScan([], 9, 'OUT')).toEqual([])
  })
})
