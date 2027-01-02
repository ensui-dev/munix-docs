# B5.01.17 What stays out of the door: hot paths and the panic path

> B5.01.17 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: if every hardware set-up, first and again, sits behind the set-up door, which register writes are *not* set-up and stay
kernel or driver operations, and why? Answer: an action is set-up when it chooses how a block or a board line is configured (power,
clock, reset, pin function, controller init, timing) and runs at most a few times a minute; it is an operation when it moves data, or
toggles or re-arms an already configured block on the hot path. Operations stay out of the door for three reasons: **cost** (a door call
costs ≈ 20-40 cycles, ≈ 0.14-0.28 µs at 144 MHz, which doubles a per-block DMA arm or a per-byte store); **context** (the door runs in
thread mode, is not re-entrant and never waits inside an interrupt handler, so nothing an interrupt handler does can be a door call); and
**the panic path** (silence and the master stop after a fault must not depend on code that may be the damaged thing). The list: DMA
arming, pausing and aborting; card commands; I2C transfers; VOP command and data stores; level toggles of configured lines (amplifier,
mute, POWERHOLD drop; the DAC supply and the Bluetooth power are switched by ops 13 and 14); the watchdog kick; timer deadlines; mailbox rings and acknowledgements; ADC conversions (the converter's gates, reset, clock and power bit are set-up: DOOR-17, B5.01.18);
PWM duty; SysTick reloads and interrupt-line set-up; card identification; the core-B clock notify; and the panic path. Each has a named
owner in the kernel. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50117-1 | A direct door call costs a literal load, a table load, BLX and return (≈ 8-10 cycles) plus argument checks (≈ 5-30 cycles): ≈ 20-40 cycles; an SVC-based door would add ≈ 24 cycles of exception entry/exit and ≈ 20 of dispatch | [D] [V] | CM3-TRM-r2p0-DDI0337 § 3.9.1 (entry/exit 12 + 12 cycles) |
| F.B50117-2 | The DMA service's per-block window check costs ≈ 20 cycles; display rows, card blocks and I2S blocks arm thousands of times per second | [D] | § 3 Claim 1 |
| F.B50117-3 | The door's calling convention: thread mode only, the caller's stack, not re-entrant (BUSY), no upcalls, waits > 100 µs returned as STEP | [D] | § 3 Claim 2 |
| F.B50117-4 | The amplifier must be the last line on and the first off, with ≈ 5 ms settles around the DAC's ramp; GPIO1_4 low is the measured silencer of the wired path | [V] [M] | MUNIX@8e4d7b4; REC:M7b |
| F.B50117-5 | Today the fault path (`soc/rknanod/system/system.c` `end`) switches the amplifier off, notes the cause, then requests the reset; the watchdog's warning interrupt deliberately does not switch the amplifier off | [V] | MUNIX@8e4d7b4 |
| F.B50117-6 | The watchdog is kicked on every idle pass and from the timer path while every critical task is on time | [V] | MUNIX@8e4d7b4 |
| F.B50117-2 | Today the DMA pause used around a divider switch does not wait for the FIFO to drain (**MUNIX, not fixed**) | [V] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the cost line.** An operation whose own work is a few register accesses (one to four APB stores at ≈ 94 ns at pclk 36) and
which runs hundreds to thousands of times per second would spend as much in the call as in the work (F.B50117-1/2). Set-up actions run a
few times a minute, so the call's share is < 1 % except for the one-store operations (pin function, RAM gate), which are rare [D].

**Claim 2: the context line.** The door cannot be called from a handler (F.B50117-3). Timer deadlines, mailbox acknowledgements, the
watchdog kick on the timer path, DMA block handling and the I2C data phase all run in handlers; they are operations by construction [D].

**Claim 3: the panic line.** After a fault the damaged thing may be the door itself. Silence (amplifier low first), I2S transfer off, a DMAC1
reset, a core-B reset, then the reset request: straight-line stores in the kernel's fault path, with no table lookup, no CRC and no call
[D]. The same stores exist in door op 15 for planned reboots; the two are kept consistent by one board table, not by sharing code.

**Claim 4: where the ownership table marks a register as shared.** A few registers are written both by a door operation and by a kernel
operation, each for its own purpose: the watchdog's restart register (the kernel kicks; ops 1/2 write the kick that applies a new period),
the VOP command/data registers (the display driver; op 8 during a panel sequence), the safety lines (their owners; op 15 and the start stage
drive them to safe levels; the panic path), the I2S transfer bit (the audio driver; op 13's precondition and op 15), the DMAC1 channel
enables (the DMA service; op 4's stop and op 15's reset pulse), core B's reset (op 4; the panic path), and the SAR-ADC's CTRL (op 17's power
bit; the ADC driver's conversion fields, one word without a write mask, serialised by the driver's lock). These are the pairs on paths this page
treats; the ownership table (B5.00.03, its "also" column, DOOR-15's restores included) names every register with a second writer and each
writer's purpose, and a second writer it does not name fails the build check (R.B50117-10) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50117-1 | DMA arm, pause, quiesce (with a bounded FIFO-empty wait) and abort are DMA-service operations | Claim 1; F.B50117-2 | 0 · 0 · saves ≈ 20-40 cycles per block · 0 | the hot path doubled | WORKING |
| R.B50117-2 | Card commands (CMDARG/CMD, busy checks, CMD12/13, identification) are the storage driver's | Claim 1; the card-identification decision | 0 · 0 · 0 · 0 | the command engine in the door | an open decision |
| R.B50117-3 | I2C transfers and the parked data phase are the I2C driver's; op 8 returns I2C actions to it | Claims 1, 2 | 0 · 0 · 0 · 0 | transfers inside set-up code | WORKING |
| R.B50117-4 | VOP command/data stores and mode changes are the display driver's, except inside an op-8 panel sequence | Claim 1 | 0 · 0 · 0 · 0 | a call per byte | WORKING |
| R.B50117-5 | Level toggles of configured lines (amplifier, mute, POWERHOLD drop at power-off, the Bluetooth module's own gates) are their owners'; the DAC supply and the Bluetooth power are switched by ops 13 and 14 (ownership table) | Claim 3; F.B50117-4 | 0 · 0 · 0 · 0 | silence depending on the door | WORKING |
| R.B50117-6 | Watchdog kick, timer deadlines, mailbox ring/ack, ADC conversions (not the converter's start and restart, which are DOOR-17), PWM duty, SysTick reloads and interrupt-line enables/priorities are kernel operations | Claims 1, 2 | 0 · 0 · 0 · 0 | door calls from handlers | WORKING |
| R.B50117-7 | The core-B clock notify (control-block word + doorbell) is the kernel's after op 1/2 returns the new clock | Claim 2 | 0 · 0 · 0 · 0 | the door writing a kernel protocol structure | WORKING |
| R.B50117-8 | The fault path does its own inline silence and master stop and never calls the door | Claim 3 | ≈ 40 B of straight-line stores in the kernel · 0 · 0 · 0 | a fault handler depending on a damaged door | WORKING |
| R.B50117-9 | No interrupt handler calls the door; the builder checks it | Claim 2 | 0 · 0 · 0 · 0 | BUSY from a handler, or a re-entered door | WORKING |
| R.B50117-10 | A register with two writers appears as a pair in the ownership table with each writer's purpose; any other second writer fails the build check | Claim 4 | 0 · 0 · 0 · 0 | stray writers undetected | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50117-1 | Fault while the door's CRC has already failed | inline silence and reset; the start stage reloads the door | T.B5.185-E |
| E.B50117-2 | A handler-driven service needs a set-up change (for example, a card error seen in the DMA handler) | the handler wakes a task; the task calls the door | T.B5.184-H |
| E.B50117-3 | Watchdog warning interrupt during playback | amplifier stays on (the firmware may recover); the reset, if it comes, is unprepared and the start stage silences first | C10.04.02 |

## 6. Optimisations
None: this page is a boundary, not a mechanism; its gains are the per-call cycles listed in § 4.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50117-1 | a shared register's state | the two writers interleave (e.g. a kick while ops 1/2 re-arm) | read-back in the door op; the kernel's audit | rewrite | the clock lock and the pair list (R.B50117-10) |

## 8. Protection and security
Keeping hot paths in the kernel keeps the door small, which keeps its CRC audit cheap and its attack surface small; keeping the panic path
inline keeps silence independent of the door. Neither is isolation (no MPU).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| No handler reaches a door entry (call graph from the vector table) | T.B5.184-H | build check passes | a path found | R.B50117-9 |
| Fault with the door block corrupted: silence and reset still happen in the emulator | T.B5.185-E | amplifier low, DMAC1 idle, core B held, reset | a door call or a hang | R.B50117-8 |

## 10. Cross-links
- C1.01.38 Door client: the kernel's only way to the set-up door — how the kernel calls the door.
- C10.00.02 Silence first — the inline fault path.
- [B5.00.02 Decision in C, mechanics in B: the pattern for every hardware resource managed at run time](../06-setup-door/02-decision-in-c-mechanics-in-b.md) — the pattern this page bounds.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../06-setup-door/03-register-ownership-table.md) — the pairs of R.B50117-10.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](15-reset-prepare.md) — the planned-reboot twin of the panic path.
- [B5.01.18 SAR-ADC block start, restart and stop (door operation 17)](18-saradc-block.md) — the converter's set-up, used by the start-up and to restart a silent converter; conversions stay here.

## 11. Sources
### Public sources
CM3-TRM-r2p0-DDI0337 · MUNIX@8e4d7b4 · REC:M7b
