# ArchBio-EMS frontend: link and operations

This is the half of the frontend that connects to the Uno and runs the four
operations screens. Harshu's half (shell, theme, architecture screens) reads
the same store.

## Run it

```
npm install
npm run dev      # then open http://localhost:5173 in Chrome or Edge
npm test         # runs all unit tests once
```

- **Dev replay** plays `src/fixtures/sample-session.txt`, then acts like a tiny
  fake firmware, so every button works with no hardware.
- **Connect Uno** uses Web Serial. Close the Arduino IDE Serial Monitor first,
  because only one program can open the port. Opening the port resets the Uno,
  so the boot POST always replays.

## How data flows

```
Uno --USB--> WebSerialSource --line--> LineParser --AppEvent--> applyEvent --> store --> pages
                 (or DevReplaySource)                                                 |
pages --button--> commands.ts (whitelist + boot gate) --> connection.sendText --> Uno
```

## File guide

| File | What it does | Why it is like this |
|---|---|---|
| `src/types/DataSource.ts` | The interface every line source implements | The UI never cares whether data comes from the Uno, a replay or a WebSocket |
| `src/types/events.ts` | `AppEvent`: one variant per kind of firmware line | TypeScript makes every screen handle each kind correctly |
| `src/types/employee.ts` | `Employee` and `AttendanceRecord` | Browser-only fields (nickname, receive time) are kept apart from firmware fields |
| `src/data/parser.ts` | `LineParser.feed(line)`: one line in, one event out | A table of regexes copied from the firmware's `Serial.print` strings; 3 states (normal, GDT table, V86 dump) because those outputs span several lines |
| `src/data/store.ts` | Zustand store + `applyEvent(state, event)` | All "what does this event change" logic is in one pure function, so it can be tested; only attendance + nicknames are saved to localStorage |
| `src/arch/counter.ts` | Teammate's model: Gray, BCD double-dabble (with steps), T-flip-flop up/down counter, state table | One implementation for the whole app; `codes.test.ts` checks it against literal ports of the firmware functions |
| `src/data/codes.ts` | BIN / GRAY / BCD bits of Q for the dashboard | A thin layer over `src/arch/counter.ts` so the UI matches the LCD |
| `src/data/describe.ts` | Short text for an event | Used by toasts |
| `src/data/connection.ts` | Wires source -> parser -> store | The only place they meet; also runs the 1 s admin countdown |
| `src/data/WebSerialSource.ts` | Real USB serial at 115200 | `LineSplitter` keeps half-received lines until their `\n` arrives |
| `src/data/DevReplaySource.ts` | Fixture replay + fake firmware | For development without hardware (Harshu's MockSource is the demo replay) |
| `src/data/commands.ts` | The only way to send keys | Whitelist `e v d c x p l 1-9`; blocked until PROTECTED MODE; `x` needs "WIPE" |
| `src/pages/Dashboard.tsx` | Mode/ring, admin countdown, Q in BIN/GRAY/BCD, counters, feed | Only reads the store |
| `src/pages/Control.tsx` | Command buttons, Register employee form, 1-9 keypad, raw log | Shows the "ring 3 -> #GP" hint: that fault is the demo |
| `src/pages/Employees.tsx` | Employee table with nicknames | Built from MATCH/ENROLL events and V86 dump rows |
| `src/pages/Attendance.tsx` | Filterable log, CSV export, clear | Times are browser times; the firmware only knows uptime |
| `src/pages/attendanceSummary.ts` | Period filter (today / 7 / 30 days / all) and one employee's summary: days present, check-ins, time inside, last seen | Pure functions with tests; time inside counts finished IN -> OUT visits only |
| `src/pages/csv.ts` | Builds the CSV | BOM + CRLF + quoting so Excel opens it cleanly; `'` prefix stops formula injection |
| `src/pages/components/*` | ConnectionBar, BitBoxes, Toast, ConfirmDialog, RawLog | Small pieces shared by my pages |
| `src/fixtures/sample-session.txt` | A session written from the firmware's print strings | One boot, IN, OUT, ring-3 #GP, admin scan, V86 dump, NO MATCH |
| `src/App.tsx` | Website shell: top bar, Home and "See how it works" pages (URL hash `#/` and `#/demo`) | Keeps `<Toast />`; "See how it works" starts the Dev replay when nothing is connected |
| `src/site/Home.tsx` | Homepage explaining the project | All text is in arrays at the top, taken from the blueprint |
| `src/site/Demo.tsx` | The four live screens with a "demo mode" banner | Used for showing the project without hardware |
| `src/site/Slider.tsx` | Slow automatic slideshow on the homepage | Moves every 5.5 s, pauses on hover, stays still if the system asks for reduced motion |
| `src/site/SerialTicker.tsx` | Hero "serial monitor" that types firmware lines one by one | Lines come from the fixture, so they are the firmware's own messages |
| `src/site/Reveal.tsx` | Fades a section in when it scrolls into view | Shows content at once if the browser can't detect scrolling or reduced motion is on |
| `src/site/LogoMark.tsx`, `public/favicon.svg` | Fingerprint logo and browser-tab icon | Same drawing in both |
| `src/site/ScanDemo.tsx` | "Try a scan": press and hold a fingerprint, see the firmware's LCD text and serial line | Self-contained; formats copied from `accessGranted()` / `accessDenied()` |
| `src/site/CountUp.tsx` | Numbers that count up when they scroll into view | Shows the final number at once with reduced motion |
| `src/site/Duotone.tsx` | Shows a picture in two theme colours with CSS blend modes | Original image files are never changed |
| `src/site/Lcd.tsx` | A look-alike of the Uno's 16x2 LCD (status view) | Built the same way as the firmware's `opLcd()` view 0 |
| `src/theme.css` | "Painted sky" colours: light cream background, navy accents | All colours are variables at the top |

## Facts from the firmware worth knowing in the viva

- Every boot, POST 8 rebuilds the employee table from the sensor with
  everyone outside and entries = 0, and Q = 0. The store does the same on
  `BootStarted` but keeps the attendance log and nicknames.
- Keys sent during the boot POST are not lost: the Uno buffers them (64 bytes)
  and runs them after PROTECTED MODE. That is why commands are disabled until then.
- `v` never prints anything on serial, and a failed enroll only shows on the
  LCD ("ENROLL FAILED"). So the toast says "check the LCD" after a timeout.
- In ring 3, `e`, `c` and `x` try to load the ring-0 data selector 0x10, which
  fails the EPL <= DPL check, giving `[EXC] #GP err=0x10 CPL=3`.
- An admin scan (ID 1) patches the trap frame so IRET returns to ring 0 for 15 s.
  The first enroll in provisioning mode also starts a 15 s session.
- The V86 dump footer gives `cycles` and `instr`, so IPC = instr / cycles
  (about 1.33) even before the proposed `[STAT]` line exists.

## Employee names

The firmware names every enrolled finger `EMPnn` and has no way to receive a
name. Real names are nicknames kept in this browser (localStorage):

- **Register employee** (Control tab): type a name, click Enroll, scan the
  finger twice. `registerEmployee()` keeps the name in `pendingEnrollName`;
  when `[SYS] enrolled template ID N` arrives, `applyEvent` saves it as the
  nickname for N. A #GP, a reboot, a disconnect or no reply forgets it, so it
  can't attach to the wrong person.
- Any name can also be edited later on the Employees tab.

## Proposed firmware additions (for Viral)

The app works without these and uses them when they appear:

```
[STAT] mode=PM cpl=3 occ=5 ipc=133 irq=4 faults=1 admin=12     (every ~500 ms; ipc = IPC x 100)
[EMP] id=1 name=EMP01 in=1 entries=3 last=120 admin=1          (one per employee, printed by key 'l')
```

Today's firmware ignores `l`, so "Refresh employees" falls back to a V86 dump
after 1.5 s.

## Known limits

- The fixture was written from the firmware listing, not recorded from a real
  board (the firmware has not run on hardware yet). Once it has, save a real
  Serial Monitor session over the fixture and run `npm test`.
- Each Dev replay adds its rows to the saved attendance log; use Clear log.
