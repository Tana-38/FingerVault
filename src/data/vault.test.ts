import { describe, expect, it, beforeEach } from 'vitest'
import { classify, nextFreeSlot, PracticeSensor, browserDb, SAMPLE_PEOPLE } from './vault'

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

describe('practice mode', () => {
  const quiet = { onMsg: () => {}, onTraffic: () => {} }

  it('matches only enrolled fingers', async () => {
    const s = new PracticeSensor(quiet, 0)
    s.touch(1)
    expect(await s.send('VERIFY')).toMatch(/^MATCH:1:\d+:IN$/)
    s.touch(9)
    expect(await s.send('VERIFY')).toBe('NOMATCH')
    expect(await s.send('ENROLL:9')).toBe('OK:ENROLL:9')
    expect(await s.send('ENROLL:9')).toMatch(/^ERR:ENROLL/)
    expect(await s.send('VERIFY')).toMatch(/^MATCH:9:/)
    expect(await s.send('DELETE:9')).toBe('OK:DELETE:9')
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
    await db.log({ fp_id: 1, employee_id: 's1', result: 'MATCH', confidence: 120 })
    expect((await db.logs())[0].name).toBe('Asha Kulkarni')
    await db.remove('s1')
    expect((await db.people()).map((p) => p.fp_id)).toEqual([2])
  })
})
