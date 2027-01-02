# B3.01.03 What leaves the kernel, where it goes, and whose budget it counts in

> B3.01.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: which code in today's kernel does start-up or set-up work, where does each piece go, and how do the ≈ 1.5 KB of start-up code
reconcile with the ≈ 30 KB of code that runs only at start?
Answer: three owners, three destinations. (1) **Once-only first set-up** (hygiene, pins, time base, clock, DMAC1 start, watchdog arming,
panel reset begin): ≈ 1.5 KB, to the **start stage** (start-up budget). (2) **Re-set-up** (clock regime and dividers, core-B start, audio
clock, storage-host reset, USB start, VOP and panel sequences, I2C recovery, DAC power, pin function changes, planned reboot): ≈ 4 KB, to the
**set-up door** (start-up budget, resident block). (3) The other ≈ 29 KB of the ≈ 30.7 KB that ran only at start in the measured windows is
**firmware start** (library check and scan, interface start, settings load, resume): to the **namix start phase**, in the firmware's budget.
What stays in the kernel: hot-path operations, the panic-path silence, the record check and read-back, the null-store watch, end-reason writes,
card and DAC protocol code. Every figure here is a snapshot: . Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120204-1 | Once-only candidates in the kernel: clock set-up, board pins, DMAC1 start, time base, screen controller and panel start = 1,473 B (12 functions + the panel table); the clock part is 364 B (snapshot: build of 2026-12-31) | [M build map] | AP30-BUILD-MAPS-2026-12 |
| F.120204-2 | Twice today: start stage and kernel both set the clocks and the time base; the firmware's base task repeats DMAC1 start and the internal-flash identification | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:129-133; soc/rknanod/system/system.c:103-106] | MUNIX@8e4d7b4 |
| F.120204-3 | Earlier list of what "stays in the kernel": card and storage identification, I2C recovery, DAC set-up, core-B start, watchdog. Superseded by of these only the card and DAC protocol code and the watchdog kicks stay; the set-up parts move to the door (§ 3 table) | [D] | R1 |
| F.B30103-1 | In the measured use windows of one build, 30,706 B of core-A code ran only at the start (beside 22,064 B run or read in the menu window, 81,120 B in the union of all windows, 90,855 B never) (snapshot: the emulator's lifetime traces) | [E emulator traces] | AP30-EMU-TIMELINE-2026-12 |
| F.B30103-2 | Today's build links boot-only functions first in `.text` so the guard window of the null-store watch starts above them | [V MUNIX@8e4d7b4 soc/rknanod/ld/sections.ld:13-18] | MUNIX@8e4d7b4 |
| F.B30103-3 | Candidate set-up code sizes in one build (bytes): clock set-up 364 + divider change 184 + 58 + register readers 276; audio clock 316 + 72; core-B start ≈ 1,060; storage host 184 + 212 + ≈ 60; USB start 376 + 152; VOP 136 + 76; panel 176 + 165 + sleep/wake 124; I2C init and recovery 312 + 240 + 112; PWM 148 + 36; ADC start 92; DMAC1 start 152; time base 112; watchdog 40; board pins 152 + 44; I2S1 start 116 (snapshot: n36 build) | [M nm of the n36 build] | AP30-BUILD-MAPS-2026-12 |
| F.B30103-4 | The kernel's own split of one build map: kernel + hardware code 42,207 B, firmware (namix) 87,732 B, shared services + interface toolkit 74,679 B (204,618 B). This is an older figure (ledger by owner at munix@f475d31: start-up 1,499 B still in the image, kernel 95,087 B; F2.00.01 F.F20001-8); snapshot: rc2 | [S kernel's build-map split] | AP30-BUILD-MAPS-2026-12 |

## 3. Derivation
**Claim 1: the destination of each piece follows from two questions: does it run again, and is it a decision or a mechanism?** Once-only
set-up goes to start-up. Set-up that runs again is a door operation. A run-time decision about a resource is the
kernel's (clock handler, placing jobs on cores), a hot-path operation is the kernel's. Anything that serves only the firmware's own start
(its library, its interface) is the firmware's [D]:

| Piece (today) | Runs again when | Destination | Budget |
|---|---|---|---|
| entry hygiene (NVIC, SHCSR, DWT, FPB) | never | start stage (B3.01.02) | start-up |
| board pin table, safety levels | never as a whole; single pins change through their owners | start stage; function changes = door op 10 | start-up |
| time base (TIMER1) | never (must survive clock changes) | start stage once; the kernel never reloads it | start-up |
| clock set-up (364 B) | regime change, divider change | first point: start stage via door op 1; later: door ops 1-2, decided by the clock handler | start-up (door) |
| DMAC1 start | never (channels are allocated, not re-initialised) | start stage | start-up |
| watchdog | period re-armed on pclk changes | armed by the start stage; re-arm inside door op 1; kicks and period policy: kernel | start-up + kernel |
| screen controller + panel start | panel re-init after ESD, wake from sleep | reset begin: start stage; VOP set-up: door op 7; panel sequences: door op 8 (as data, an open decision) | start-up (door) |
| storage host start and reset | error recovery | door op 5 (resident) | start-up (door) |
| card identification | card insertion, recovery from an uncertain state | the storage driver (recommended answer to the card-identification decision) | kernel |
| I2C recovery | any bus hang | once in the start stage; door op 9 | start-up (door) |
| DAC set-up | each rate, power-on-reset recovery | power and I2S start: door op 13; rate-dependent register writes: DAC driver | start-up (door) + kernel |
| core-B start | after a core-B crash; per format | door op 4 (start, stop, hold); READY wait and protocol: kernel | start-up (door) + kernel |
| planned reboot | each restart, loader request | door op 15 with the teardown | start-up (door) |
| library check and scan, interface start, settings load, resume | each boot | namix start phase (D4.00.01) | firmware |

**Claim 2: reconciling 1,473 B with 30,706 B.** The 1,473 B (F.120204-1) are kernel functions that do hardware start; the 30,706 B
(F.B30103-1) are every core-A byte that ran only during the start window of the traces, whoever owns it. So 1,473 B ⊂ 30,706 B, and the
remaining ≈ 29.2 KB is code that runs once per boot but starts no hardware: by the traces' symbol owners mostly firmware start (the library's
check and scan, the interface's first screens, settings and resume loading) [D; the exact split per owner is [U] → T.B3.205-H]. That part
is not start-up in the layer sense (it needs a running kernel and serves the firmware), so it belongs to a **namix start phase** in the
firmware's budget (D4.00.01), not to the start stage and not to the kernel [D]. With the re-set-up code of F.B30103-3 (≈ 4.0 KB) the kernel
loses ≈ 5.5 KB to start-up; the door adds ≈ 0.4-0.6 KB of table, header and argument checks (B5.00.08). All .

**Claim 3: what stays in the kernel is what never waits on set-up and what decides.** Fault and panic path (with silence and master stop
inline), null-store watch, end-reason writes into the breadcrumb, the record check and read-back, hot-path drivers (DMA arming, card
commands, I2C transfers, GPIO toggles, watchdog kicks, timer deadlines, PWM duty), card and DAC protocol code, and the resource handlers
that call the door [D]. Breaks if the card-identification decision is answered "identification behind the door" (then ≈ 1.1 KB of identification also leaves the kernel).

**Claim 4: no figure here may be used as "room".** A build's free bytes are a property of that build; the budgets are per owner and come
from the kernel's code ledger (F2.00.01, B0.00.03, C0.00.03, D0.00.03). This document states needs and moves in bytes, never "X B left" [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120204-1 | Move only code that never runs again into the start stage; anything on a recovery or re-configuration path becomes a door operation (not kernel code) | Claim 1 | 0 · code moves, no growth · 0 · 0 | a recovery path missing at run time, or set-up left in the kernel | WORKING |
| R.120204-2 | Core hardware functions (drivers, storage, dispatcher, checker) never leave the permanent images to save space; set-up moving to the door is a change of owner, not a removal | core hardware stays | 0 | a device that cannot recover without a reload | SETTLED (a decision) |
| R.120204-3 | One source for the start code, linked into the start stage and into test images without one | B3.01.01 F.120201-4 | 0 | drift between two copies | WORKING |
| R.B30103-1 | Code that runs once per boot but starts no hardware is the firmware's start phase, in the firmware's budget | Claim 2 | 0 in start-up and kernel | ≈ 29 KB under no owner | WORKING |
| R.B30103-2 | Every code figure in start-up documents is a snapshot until the per-owner ledger exists; fits are stated as needs | Claim 4 | 0 | budget decisions on stale figures | SETTLED |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120204-1 | the panel needs re-init after ESD (no read line to check it) | door op 8 re-runs the panel sequence; the kernel's display service asks for it | T.B3.206-E |
| E.120204-2 | a clock change after boot | the clock handler decides from needs and calls door op 1/2, starting from the record's clock fields | T.B3.206-E |
| E.B30103-1 | a test image without a start stage | links the same start code and the same door | T.B4.001-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120204-1 | Move the once-only groups out of the kernel into the start stage | ≈ 1.1-1.5 KB of kernel code | a second place for the code in test images (same source) | B0.00.03 | WORKING |
| O.B30103-1 | Release the start stage's and the namix start phase's code RAM after boot (the start stage already lives in RAM the kernel reuses) | ≈ 10 KB (start stage) now; up to ≈ 29 KB (start phase) if it is loaded as a module and dropped | a load per boot for the start phase (a service load measured at 641-706 µs, REC:M10a, REC:T26) | D4.00.01, C2.00.03 | WORKING |

## 7. Corruption modes
None of its own: code placement only. A damaged door block is B5.00.04's case.

## 8. Protection and security
None specific. Moving set-up into the door does not isolate it (no MPU): the door is as reachable as the kernel (B5.00.05).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Same behaviour after the move | T.12.021-E | same picture, song, start time | differences | the migration step |
| Which owners hold the ≈ 29 KB of run-once code | T.B3.205-H: attribute every start-only symbol of the traces to kernel / firmware / shared services by the build map | mostly firmware (library, interface, settings) | a large kernel share (then the kernel has run-once code of its own to place) | R.B30103-1 |
| Panel re-init and a clock change through the door in the emulator | T.B3.206-E | both succeed with the door; no set-up code in the kernel image | set-up needed in the kernel | E.120204-1/2 |

## 10. Cross-links
- [B0.00.03 The start-up budget: code, RAM, time and energy that start-up owns](../00-front/03-startup-budget.md) — where the moved code is counted.
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](../00-front/04-who-sets-up-what.md) — the per-resource owner table this document feeds.
- [B5.00.08 What the door costs: per call, in bytes, in audit time, and whose budget pays](../06-setup-door/08-costs.md) — the door's own table and check bytes.
- [B5.01.17 What stays out of the door: hot paths and the panic path](../07-door-operations/17-what-stays-out-of-the-door.md) — the hot-path operations that stay in the kernel.
- D4.00.01 The namix start phase: the firmware's run-once code, its order, its time and its budget — the firmware's run-once code.
- F2.00.01 Budget model and the code ledger: four owners, per bank and per core — the per-owner ledger every figure waits for.
- C0.00.03 The kernel budget — what remains in the kernel.
- D0.00.03 namix's budget: code, memory per bank, CPU per core and energy — where the start phase is counted.
- C2.00.03 Code and data separation on core A (C-4) — the use windows behind the 30,706 B.

## 11. Sources
### Public sources
MUNIX@8e4d7b4 (soc/rknanod/first/first.c, soc/rknanod/system/system.c, soc/rknanod/ld/sections.ld); AP30-BUILD-MAPS-2026-12 (build maps and
symbol sizes of the 2026-12-31, n36 and rc2 builds); AP30-EMU-TIMELINE-2026-12 (use-window traces); R1 rulings SD-45, SD-48.
