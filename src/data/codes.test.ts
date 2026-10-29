import { describe, expect, it } from 'vitest'
import { bin2gray, gray2bin, occupancyCodes, toBCD, toBits } from './codes'

describe('code conversions', () => {
  it('Gray code changes exactly one bit per step and converts back', () => {
    for (let q = 0; q < 31; q++) {
      const diff = bin2gray(q) ^ bin2gray(q + 1)
      expect(diff & (diff - 1)).toBe(0) // only one bit set
      expect(gray2bin(bin2gray(q))).toBe(q)
    }
  })

  it('BCD matches the decimal digits', () => {
    expect(toBCD(0)).toBe(0x0000)
    expect(toBCD(9)).toBe(0x0009)
    expect(toBCD(27)).toBe(0x0027)
    expect(toBCD(31)).toBe(0x0031)
    expect(toBCD(156)).toBe(0x0156)
    expect(toBCD(9999)).toBe(0x9999)
  })

  it('toBits gives MSB first', () => {
    expect(toBits(5, 5)).toEqual([0, 0, 1, 0, 1])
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
