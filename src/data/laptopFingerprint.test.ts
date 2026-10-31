import { describe, expect, it } from 'vitest'
import { fingerprintErrorText, nextFreeId } from './laptopFingerprint'

describe('nextFreeId', () => {
  it('gives ID 1 (the admin) to the first person', () => {
    expect(nextFreeId({})).toBe(1)
  })

  it('reuses a gap left by a removed person', () => {
    expect(nextFreeId({ 1: 'a', 3: 'c' })).toBe(2)
  })

  it('stops at 9, the last key the firmware accepts', () => {
    const full = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => [id, 'x']))
    expect(nextFreeId(full)).toBeNull()
  })
})

describe('fingerprintErrorText', () => {
  it('explains a cancelled or failed finger in plain words', () => {
    const e = Object.assign(new Error('x'), { name: 'NotAllowedError' })
    expect(fingerprintErrorText(e)).toContain('try again')
  })

  it('points to localhost, because Windows Hello refuses 127.0.0.1', () => {
    const e = Object.assign(new Error('x'), { name: 'SecurityError' })
    expect(fingerprintErrorText(e)).toContain('localhost')
  })
})
