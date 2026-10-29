/**
 * counter.ts: Gray code, BCD, double-dabble and the T-flip-flop up/down counter model.
 *
 * Verified against ArchBio_EMS.ino (blueprint Appendix B): the attendance
 * counter is a 5-bit synchronous up/down counter built from T flip-flops
 * (CNT_BITS = 5, 32 states, Q0 = LSB). If the firmware width ever changes,
 * change COUNTER_BITS and the table follows automatically.
 *
 * The pure counter functions wrap (31 -> 0 going UP, 0 -> 31 going DOWN).
 * The real system never does, because ENABLE gating blocks those two clocks
 * (firmware opTick clocks only if UP && Q < 31, or DOWN && Q > 0).
 * See enableBlocked(). src/data/codes.test.ts checks all of this against
 * literal ports of the firmware functions.
 */

export const COUNTER_BITS = 5
export const COUNTER_STATES = 1 << COUNTER_BITS // 32
export const COUNTER_MAX = COUNTER_STATES - 1 // 31

/** Binary to Gray code: g = b XOR (b >> 1). */
export function bin2gray(b: number): number {
  return (b ^ (b >>> 1)) >>> 0
}

/** Gray code to binary: prefix XOR of all higher bits. */
export function gray2bin(g: number): number {
  let b = g >>> 0
  for (let shift = 1; shift < 32; shift <<= 1) b ^= b >>> shift
  return b >>> 0
}

/** Format n as a zero-padded binary string of the given width. */
export function toBits(n: number, width: number): string {
  return (n >>> 0).toString(2).padStart(width, '0')
}

export const BCD_MAX = 9999
/** Number of input bits the firmware's double-dabble loop shifts through. */
export const BCD_INPUT_BITS = 16

/** Validate and clamp a double-dabble input: integers >9999 clamp to 9999; negatives and non-integers throw. */
function clampBcdInput(n: number, fn: string): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError(`${fn} expects a non-negative integer, got ${n}`)
  }
  return Math.min(n, BCD_MAX)
}

/**
 * Packed BCD (4 digits, one per nibble): 1234 -> 0x1234.
 * Values above 9999 clamp to 9999 (0x9999), matching the firmware.
 * Negative or non-integer input throws RangeError.
 */
export function toBCD16(n: number): number {
  const steps = doubleDabbleSteps(n)
  return steps[steps.length - 1]!.bcd
}

/** Split a packed BCD value into [thousands, hundreds, tens, ones]. */
export function bcdDigits(bcd: number): [number, number, number, number] {
  return [(bcd >>> 12) & 0xf, (bcd >>> 8) & 0xf, (bcd >>> 4) & 0xf, bcd & 0xf]
}

export type DabbleAction = 'init' | 'add3' | 'shift'

export interface DabbleStep {
  /** 0-based position in the step list. */
  index: number
  action: DabbleAction
  /** Which input bit is being processed (MSB first, 0..15); undefined for init. */
  bitIndex?: number
  /** For add3: which digit (0 = thousands .. 3 = ones) was >= 5. */
  digit?: number
  /** Packed BCD register after this step. */
  bcd: number
  /** Digits [thousands, hundreds, tens, ones] after this step. */
  digits: [number, number, number, number]
  /** Input bits not yet shifted in (binary string, MSB first). */
  remaining: string
  /** Plain-English caption for the animation. */
  note: string
}

/**
 * Step-by-step double-dabble (shift-and-add-3), MSB first, 16 shifts like the firmware loop.
 * Per input bit: add 3 to every BCD digit >= 5, then shift left bringing in the bit.
 * Inputs above 9999 clamp to 9999. The final step's bcd equals toBCD16(n).
 */
export function doubleDabbleSteps(n: number): DabbleStep[] {
  const value = clampBcdInput(n, 'doubleDabbleSteps')
  const input = toBits(value, BCD_INPUT_BITS)
  const steps: DabbleStep[] = []
  let bcd = 0

  const push = (action: DabbleAction, note: string, extra: Partial<DabbleStep>, consumed: number) => {
    steps.push({
      index: steps.length,
      action,
      bcd,
      digits: bcdDigits(bcd),
      remaining: input.slice(consumed),
      note,
      ...extra,
    })
  }

  const clampNote = n > BCD_MAX ? ` (input ${n} clamped to ${BCD_MAX})` : ''
  push('init', `Start with BCD = 0000 0000 0000 0000 and binary ${input}${clampNote}`, {}, 0)

  for (let i = 0; i < BCD_INPUT_BITS; i++) {
    // add-3 pass: any digit >= 5 gets +3 so the shift carries correctly into the next digit
    for (let d = 0; d < 4; d++) {
      const shiftAmt = 12 - 4 * d
      const digit = (bcd >>> shiftAmt) & 0xf
      if (digit >= 5) {
        bcd = (bcd + (3 << shiftAmt)) & 0xffff
        push('add3', `Digit ${d} was ${digit} (>= 5), add 3`, { bitIndex: i, digit: d }, i)
      }
    }
    const bit = Number(input[i])
    bcd = ((bcd << 1) | bit) & 0xffff
    push('shift', `Shift left, bring in bit ${bit}`, { bitIndex: i }, i + 1)
  }
  return steps
}

export interface CounterClockResult {
  /** Current state Q (binary), masked to the counter width. */
  q: number
  /** Direction clocked: true = UP, false = DOWN. */
  up: boolean
  /** Next state after one clock (pure function: wraps 31->0 UP, 0->31 DOWN). */
  next: number
  /** T inputs for each flip-flop, index 0 = T0 (LSB). */
  t: boolean[]
  /** Q bits, index 0 = Q0 (LSB). */
  qBits: boolean[]
  /** Human-readable T equations for this direction. */
  equations: string[]
}

/**
 * T-input equations, highest-order term first.
 * UP:   T0 = 1, Ti = Q0·Q1·...·Q(i-1)
 * DOWN: T0 = 1, Ti = Q0'·Q1'·...·Q(i-1)'
 */
export function tEquations(bits: number = COUNTER_BITS, up: boolean = true): string[] {
  const lit = (j: number) => (up ? `Q${j}` : `Q${j}'`)
  const eq: string[] = []
  for (let k = 0; k < bits; k++) {
    if (k === 0) eq.push('T0 = 1')
    else {
      const terms = Array.from({ length: k }, (_, j) => lit(k - 1 - j))
      eq.push(`T${k} = ${terms.join('·')}`)
    }
  }
  return eq
}

/**
 * One clock edge of the T-flip-flop counter, UP (default) or DOWN.
 * Each flip-flop toggles when its T input is 1: Q(next) = Q XOR T.
 * This is the pure function and does wrap; ENABLE gating is modelled by enableBlocked().
 */
export function counterClock(
  q: number,
  up: boolean = true,
  bits: number = COUNTER_BITS,
): CounterClockResult {
  const mask = (1 << bits) - 1
  const cur = q & mask
  const qBits: boolean[] = []
  const t: boolean[] = []
  let allLower = true // UP: AND of Q0..Q(k-1); DOWN: AND of Q0'..Q(k-1)'
  for (let k = 0; k < bits; k++) {
    const qk = ((cur >>> k) & 1) === 1
    qBits.push(qk)
    t.push(allLower) // T0 = 1 because allLower starts true
    allLower = allLower && (up ? qk : !qk)
  }
  let next = cur
  for (let k = 0; k < bits; k++) if (t[k]) next ^= 1 << k
  return { q: cur, up, next: next & mask, t, qBits, equations: tEquations(bits, up) }
}

/**
 * True when ENABLE gating stops this clock edge in the real system:
 * UP at the top state (31) and DOWN at 0. The pure counterClock would wrap there.
 */
export function enableBlocked(q: number, up: boolean, bits: number = COUNTER_BITS): boolean {
  const max = (1 << bits) - 1
  const cur = q & max
  return up ? cur === max : cur === 0
}

export interface CounterStateRow {
  q: number
  binary: string
  gray: string
  bcd: string
  // UP columns
  /** UP T inputs as a bit string, T(n-1)..T0. */
  t: string
  /** UP next state (pure: 31 -> 0). */
  next: number
  /** True when the pure UP clock wraps 31 -> 0. */
  wraps: boolean
  // DOWN columns
  /** DOWN T inputs as a bit string, T(n-1)..T0. */
  tDown: string
  /** DOWN next state (pure: 0 -> 31). */
  nextDown: number
  /** True when the pure DOWN clock wraps 0 -> 31. */
  wrapsDown: boolean
  // ENABLE gating
  /** UP clock blocked by ENABLE gating at this state (only 31). */
  upBlocked: boolean
  /** DOWN clock blocked by ENABLE gating at this state (only 0). */
  downBlocked: boolean
  /** Explanation when a direction is blocked, otherwise null. */
  blockNote: string | null
}

function tString(t: boolean[]): string {
  return [...t].reverse().map(b => (b ? '1' : '0')).join('')
}

/** The full 32-row state table with UP columns, DOWN columns and ENABLE-gating marks. */
export function stateTable(bits: number = COUNTER_BITS): CounterStateRow[] {
  const rows: CounterStateRow[] = []
  const max = (1 << bits) - 1
  for (let q = 0; q <= max; q++) {
    const u = counterClock(q, true, bits)
    const d = counterClock(q, false, bits)
    const upBlocked = enableBlocked(q, true, bits)
    const downBlocked = enableBlocked(q, false, bits)
    let blockNote: string | null = null
    if (upBlocked) blockNote = `UP blocked by ENABLE gating (pure counter would wrap ${max} -> 0)`
    else if (downBlocked) blockNote = `DOWN blocked by ENABLE gating (pure counter would wrap 0 -> ${max})`
    rows.push({
      q,
      binary: toBits(q, bits),
      gray: toBits(bin2gray(q), bits),
      bcd: toBits(toBCD16(q), 16),
      t: tString(u.t),
      next: u.next,
      wraps: u.next < q,
      tDown: tString(d.t),
      nextDown: d.next,
      wrapsDown: d.next > q,
      upBlocked,
      downBlocked,
      blockNote,
    })
  }
  return rows
}

/** Cheap self-check used by the firmware's gray round-trip: gray2bin(bin2gray(q)) === q. */
export function grayRoundTripOk(q: number): boolean {
  return gray2bin(bin2gray(q)) === q
}
