# `src/arch/` handover

Pure TypeScript architecture models. No UI, no React. Runs in Node under Vitest.

> Status: `counter.ts` is done. Other modules get their sections here as they land.

---

## `counter.ts`

5-bit synchronous up/down counter built from T flip-flops (`COUNTER_BITS = 5`, 32 states, Q0 = LSB).

**Important:** the pure functions wrap (31 → 0 going UP, 0 → 31 going DOWN). The real system never does, because ENABLE gating blocks those two clocks. Use `enableBlocked()` or the `upBlocked` / `downBlocked` table columns to show that.

### Constants

| Export | Value | Description |
|---|---|---|
| `COUNTER_BITS` | `5` | Counter width. |
| `COUNTER_STATES` | `32` | Number of states. |
| `COUNTER_MAX` | `31` | Highest state. |
| `BCD_MAX` | `9999` | BCD input ceiling; larger inputs clamp to this. |
| `BCD_INPUT_BITS` | `16` | Shifts in the double-dabble loop (matches the firmware). |

### Gray code and formatting

| Export | Description |
|---|---|
| `bin2gray(b)` | Binary to Gray: `b ^ (b >>> 1)`. Returns `number`. |
| `gray2bin(g)` | Gray to binary (prefix XOR). Returns `number`. |
| `grayRoundTripOk(q)` | `gray2bin(bin2gray(q)) === q`. Returns `boolean`. |
| `toBits(n, width)` | Zero-padded binary string. Returns `string`. |

```ts
bin2gray(5)        // 7
gray2bin(7)        // 5
toBits(5, 5)       // '00101'
```

### BCD and double-dabble

| Export | Description |
|---|---|
| `toBCD16(n)` | Packed 4-digit BCD. **Values above 9999 clamp to 9999 (`0x9999`)**; negative or non-integer input throws `RangeError`. Returns `number`. |
| `bcdDigits(bcd)` | Splits packed BCD into digits. Returns `[thousands, hundreds, tens, ones]`. |
| `doubleDabbleSteps(n)` | Animation steps, **16 shifts** like the firmware loop. Same clamping as `toBCD16`. Returns `DabbleStep[]`. |

```ts
toBCD16(1234)            // 0x1234
toBCD16(12345)           // 0x9999 (clamped)
bcdDigits(0x1234)        // [1, 2, 3, 4]
const steps = doubleDabbleSteps(157)
steps.at(-1)!.bcd        // 0x0157
```

**`DabbleStep` shape**

| Field | Type | Meaning |
|---|---|---|
| `index` | `number` | Position in the list, 0-based. |
| `action` | `'init' \| 'add3' \| 'shift'` | What this step does. |
| `bitIndex` | `number \| undefined` | Input bit being processed, 0..15, MSB first. Undefined on `init`. |
| `digit` | `number \| undefined` | `add3` only: which digit (0 = thousands … 3 = ones) got +3. |
| `bcd` | `number` | Packed BCD register after this step. |
| `digits` | `[number, number, number, number]` | The four digits after this step. |
| `remaining` | `string` | Input bits not yet shifted in (16-bit string, MSB first). |
| `note` | `string` | Plain-English caption. The `init` note says so when input was clamped. |

Step list structure: one `init`, then for each of the 16 bits zero or more `add3` steps followed by one `shift`.

### T equations and clocking

| Export | Description |
|---|---|
| `tEquations(bits?, up?)` | T equations as strings, highest term first. Returns `string[]`. |
| `counterClock(q, up?, bits?)` | One clock edge, UP by default. Pure function, wraps. Returns `CounterClockResult`. |
| `enableBlocked(q, up, bits?)` | `true` when ENABLE gating stops this clock: UP at 31, DOWN at 0. Returns `boolean`. |

Equations:

- UP: `T0 = 1`, `Ti = Q0·Q1·…·Q(i-1)`
- DOWN: `T0 = 1`, `Ti = Q0'·Q1'·…·Q(i-1)'`

```ts
tEquations(5, false)
// ['T0 = 1', "T1 = Q0'", "T2 = Q1'·Q0'", "T3 = Q2'·Q1'·Q0'", "T4 = Q3'·Q2'·Q1'·Q0'"]

counterClock(5)              // up: next 6
counterClock(5, false)       // down: next 4
counterClock(0, false).next  // 31 (pure wrap; ENABLE is ignored here)
enableBlocked(0, false)      // true (the system would not clock this)
```

**`CounterClockResult` shape**

| Field | Type | Meaning |
|---|---|---|
| `q` | `number` | Current state, masked to the counter width. |
| `up` | `boolean` | Direction clocked. |
| `next` | `number` | Next state (pure, may wrap). |
| `t` | `boolean[]` | T inputs, **index 0 = T0 (LSB)**. |
| `qBits` | `boolean[]` | Q bits, **index 0 = Q0 (LSB)**. |
| `equations` | `string[]` | T equations for this direction. |

### State table

| Export | Description |
|---|---|
| `stateTable(bits?)` | The 32-row table with UP columns, DOWN columns and ENABLE-gating marks. Returns `CounterStateRow[]`. |

```ts
const rows = stateTable()
rows[31].upBlocked    // true
rows[31].next         // 0  (pure wrap, shown but never happens in the system)
rows[0].downBlocked   // true
rows[0].nextDown      // 31
rows[31].blockNote    // 'UP blocked by ENABLE gating (pure counter would wrap 31 -> 0)'
```

**`CounterStateRow` shape**

| Field | Type | Meaning |
|---|---|---|
| `q` | `number` | State 0..31. |
| `binary` | `string` | 5-bit binary. |
| `gray` | `string` | 5-bit Gray code. |
| `bcd` | `string` | 16-bit packed BCD. |
| `t` | `string` | UP T inputs, bit string `T4..T0` (leftmost = T4). |
| `next` | `number` | UP next state (pure). |
| `wraps` | `boolean` | UP wraps (true only at 31). |
| `tDown` | `string` | DOWN T inputs, bit string `T4..T0`. |
| `nextDown` | `number` | DOWN next state (pure). |
| `wrapsDown` | `boolean` | DOWN wraps (true only at 0). |
| `upBlocked` | `boolean` | UP blocked by ENABLE gating (true only at 31). |
| `downBlocked` | `boolean` | DOWN blocked by ENABLE gating (true only at 0). |
| `blockNote` | `string \| null` | Explanation on rows 0 and 31, otherwise `null`. |

Note: `t` is a string with the **leftmost character = T4**, while `CounterClockResult.t` is an array with **index 0 = T0**. They describe the same bits in opposite order.
