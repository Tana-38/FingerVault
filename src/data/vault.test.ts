import { describe, expect, it, beforeEach } from 'vitest'
import { classify, nextFreeSlot, PracticeSensor, PRACTICE_CAPACITY, browserDb, SAMPLE_PEOPLE } from './vault'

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
    s.touch(1)
    expect(await s.send('VERIFY')).toMatch(/^MATCH:1:\d+:IN$/)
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
    expect(await dir(1)).toBe('IN')
    expect(await dir(2)).toBe('IN') // someone else is tracked separately
    expect(await dir(1)).toBe('OUT')
    expect(await dir(1)).toBe('IN')
    await s.send('DELETE:1')
    await s.send('ENROLL:1')
    expect(await dir(1)).toBe('IN') // a deleted person starts fresh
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
