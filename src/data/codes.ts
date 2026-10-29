// What the dashboard shows about the occupancy counter Q (0..31).
// The conversions themselves (Gray, BCD by double-dabble) live in
// src/arch/counter.ts, so the whole app uses ONE implementation, and it
// matches the firmware's bin2gray / gray2bin / toBCD16.
import { COUNTER_BITS, bcdDigits, bin2gray, grayRoundTripOk, toBCD16 } from '../arch/counter'

/** Number -> array of bits, most significant first. bitArray(5, 4) = [0,1,0,1] */
export function bitArray(v: number, n: number): number[] {
  const bits: number[] = []
  for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1)
  return bits
}

/** BIN / GRAY / BCD bits of Q, plus the firmware's Gray round-trip check. */
export function occupancyCodes(q: number) {
  const [, , tens, ones] = bcdDigits(toBCD16(q))
  return {
    bin: bitArray(q, COUNTER_BITS),
    gray: bitArray(bin2gray(q), COUNTER_BITS),
    bcdTens: bitArray(tens, 4),
    bcdOnes: bitArray(ones, 4),
    grayOk: grayRoundTripOk(q),
  }
}
