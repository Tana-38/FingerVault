// Code conversions used on the occupancy counter Q (0..31).
// These are the SAME algorithms as the firmware (bin2gray, gray2bin, toBCD16)
// so the UI shows exactly what the LCD shows.

export const CNT_BITS = 5 // the firmware's counter is 5 bits wide

/** Binary -> Gray: each Gray bit is the XOR of two neighbouring binary bits. */
export function bin2gray(b: number): number {
  return b ^ (b >> 1)
}

/** Gray -> binary: XOR together all right-shifts of g. */
export function gray2bin(g: number): number {
  let b = g
  while ((g >>= 1)) b ^= g
  return b
}

/**
 * Binary -> packed BCD by double-dabble (shift and add 3), like toBCD16().
 * Before each shift, any BCD digit that is 5 or more gets 3 added, so that
 * after the shift (x2) it carries correctly into the next decimal digit.
 * Returns 4 BCD digits packed into 16 bits, e.g. 27 -> 0x0027.
 */
export function toBCD(v: number): number {
  if (v > 9999) v = 9999
  let s = v // low 16 bits = binary being shifted out, high 16 bits = BCD result
  for (let i = 0; i < 16; i++) {
    for (let d = 0; d < 4; d++) {
      const shift = 16 + 4 * d
      if (Math.floor(s / 2 ** shift) % 16 >= 5) s += 3 * 2 ** shift
    }
    s *= 2 // shift left (multiply, because JS bit ops are only 32 bits)
  }
  return Math.floor(s / 2 ** 16) % 2 ** 16
}

/** Number -> array of bits, most significant first. toBits(5, 4) = [0,1,0,1] */
export function toBits(v: number, n: number): number[] {
  const bits: number[] = []
  for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1)
  return bits
}

/** Everything the dashboard shows about Q. */
export function occupancyCodes(q: number) {
  const bcd = toBCD(q)
  return {
    bin: toBits(q, CNT_BITS),
    gray: toBits(bin2gray(q), CNT_BITS),
    bcdTens: toBits((bcd >> 4) & 0xf, 4),
    bcdOnes: toBits(bcd & 0xf, 4),
    grayOk: gray2bin(bin2gray(q)) === q, // same integrity check as the firmware
  }
}
