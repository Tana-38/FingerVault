import { describe, expect, it } from 'vitest'
import { bitArray, occupancyCodes } from './codes'
import { bin2gray, counterClock, enableBlocked, gray2bin, toBCD16 } from '../arch/counter'

// ---- Literal ports of the firmware functions (ArchBio_EMS.ino, Appendix B) ----
// Used only to check that src/arch/counter.ts behaves exactly like the Uno.

function fwToBCD16(v: number): number {
  if (v > 9999) v = 9999
  let s = v // [BCD(16) | BIN(16)]
  for (let i = 0; i < 16; i++) {
    for (let d = 0; d < 4; d++) {
      const sh = 16 + 4 * d
      if (Math.floor(s / 2 ** sh) % 16 >= 5) s += 3 * 2 ** sh
    }
    s *= 2 // s <<= 1
  }
  return Math.floor(s / 2 ** 16) % 2 ** 16
}

function fwCounterClock(cntQ: number, up: boolean): number {
  let T = 1
  let chain = 1
  for (let i = 1; i < 5; i++) {
    const qPrev = (cntQ >> (i - 1)) & 1
    chain &= up ? qPrev : qPrev ? 0 : 1
    T |= chain << i
  }
  return (cntQ ^ T) & 31
}

describe('src/arch/counter.ts matches the firmware', () => {
  it('toBCD16 equals the firmware double-dabble for 0..9999 and clamps above', () => {
    for (let v = 0; v <= 9999; v++) expect(toBCD16(v)).toBe(fwToBCD16(v))
    expect(toBCD16(12345)).toBe(0x9999)
  })

  it('counterClock equals the firmware T-flip-flop equations, UP and DOWN, all 32 states', () => {
    for (let q = 0; q < 32; q++) {
      expect(counterClock(q, true).next).toBe(fwCounterClock(q, true))
      expect(counterClock(q, false).next).toBe(fwCounterClock(q, false))
    }
  })

  it('ENABLE gating blocks exactly the firmware limits (UP at 31, DOWN at 0)', () => {
    for (let q = 0; q < 32; q++) {
      // firmware opTick: clocks only if (up && Q < 31) || (!up && Q > 0)
      expect(enableBlocked(q, true)).toBe(!(q < 31))
      expect(enableBlocked(q, false)).toBe(!(q > 0))
    }
  })

  it('Gray round-trips and changes one bit per step', () => {
    for (let q = 0; q < 31; q++) {
      const diff = bin2gray(q) ^ bin2gray(q + 1)
      expect(diff & (diff - 1)).toBe(0)
      expect(gray2bin(bin2gray(q))).toBe(q)
    }
  })
})

describe('occupancyCodes', () => {
  it('bitArray gives MSB first', () => {
    expect(bitArray(5, 5)).toEqual([0, 0, 1, 0, 1])
  })

  it('occupancyCodes(27) matches the LCD counter view', () => {
    // 27 = 11011, Gray = 10110, BCD = 0010 0111
    expect(occupancyCodes(27)).toEqual({
      bin: [1, 1, 0, 1, 1],
      gray: [1, 0, 1, 1, 0],
      bcdTens: [0, 0, 1, 0],
      bcdOnes: [0, 1, 1, 1],
      grayOk: true,
    })
  })
})
